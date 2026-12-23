import { Logger } from "@nestjs/common";
import { Redis } from "ioredis";

import type { EnvConfig } from "../config/env.schema";
import { buildFailOpenRedisConnectionOptions } from "../config/redis-connection";
import { describeError, reportDegraded } from "./read-through-cache.degradation.js";
import { readCachedHit, readCacheState } from "./read-through-cache.read.js";
import { serializeForCache } from "./read-through-cache.serialization.js";

const SCAN_BATCH_SIZE = 100;
const CACHE_INVALIDATE_PHASE = "cache.invalidate";
// One epoch per cache instance: invalidateByPrefix bumps it before its scan, and
// a compute that started earlier refuses to cache its pre-invalidation value.
// The Redis epoch fences across connections; an in-process counter also fences this
// process's computes when the epoch bump itself fails.
const GENERATION_KEY = "__invalidation_generation";

// Redis outage never breaks the read path: reads fall through to compute;
// writes are best-effort. Every degraded operation is logged AND counted so
// the cache cannot silently stop serving while callers see "fresh" data.
export interface RedisReadThroughCache {
  readonly getOrCompute: <T>(
    key: string,
    fn: () => Promise<T>,
    validate?: (value: unknown) => value is T,
  ) => Promise<T>;
  readonly invalidateByPrefix: (prefix: string) => Promise<void>;
  readonly close: () => Promise<void>;
}

export interface ReadThroughCacheOptions {
  readonly connection: Pick<EnvConfig, "REDIS_DB" | "REDIS_HOST" | "REDIS_PORT">;
  readonly loggerName: string;
  readonly ttlSeconds: number;
  readonly keyPrefix: string;
}

// The epoch comparison and the write happen in ONE Redis round trip, so an
// invalidation cannot land between them and be overwritten by a compute that
// already captured its pre-invalidation epoch. Returns 1 when the value was
// written, 0 when the epoch moved on.
const WRITE_IF_GENERATION_MATCHES = `
local current = redis.call('GET', KEYS[1])
if current == false then current = '0' end
if current ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[2], ARGV[2], 'EX', ARGV[3])
return 1
`;

interface CacheRuntime {
  readonly redis: Redis;
  readonly logger: Logger;
  readonly ttlSeconds: number;
  readonly generationKey: string;
  readonly localInvalidations: () => number;
  readonly noteInvalidation: () => void;
}

interface GenerationWrite {
  readonly namespaced: string;
  readonly expectedGeneration: string;
  readonly serialized: string;
}

async function writeIfGenerationMatches(
  runtime: CacheRuntime,
  { namespaced, expectedGeneration, serialized }: GenerationWrite,
): Promise<boolean> {
  const { redis, generationKey, ttlSeconds } = runtime;
  const result: unknown = await redis.eval(
    WRITE_IF_GENERATION_MATCHES,
    2,
    generationKey,
    namespaced,
    expectedGeneration,
    serialized,
    String(ttlSeconds),
  );
  return result === 1;
}

interface CacheEntry {
  readonly key: string;
  readonly namespaced: string;
}

interface CacheLoader<T> {
  readonly fn: () => Promise<T>;
  readonly validate: ((value: unknown) => boolean) | undefined;
}

async function persistValue(
  runtime: CacheRuntime,
  key: string,
  write: GenerationWrite,
): Promise<void> {
  const { logger } = runtime;
  try {
    const written = await writeIfGenerationMatches(runtime, write);
    if (!written) {
      // An invalidation committed while this compute was running, so its input
      // may predate that commit; caching it would resurrect stale data.
      logger.debug(`cache write skipped after invalidation key=${key}`);
    }
  } catch (error) {
    reportDegraded(logger, {
      operation: "write",
      message: "cache write failed",
      context: { phase: "cache.write", key, error: describeError(error) },
    });
  }
}

// Freshness baseline captured before the compute started.
interface ComputeBaseline {
  readonly generationBefore: string | null;
  readonly invalidationsBefore: number;
}

async function cacheFreshValue(
  runtime: CacheRuntime,
  { key, namespaced }: CacheEntry,
  computed: ComputeBaseline & { readonly fresh: unknown },
): Promise<void> {
  const { logger } = runtime;
  const { fresh, generationBefore, invalidationsBefore } = computed;
  const serialized = serializeForCache(fresh);
  if (!serialized.ok || generationBefore === null) {
    // Either the value has no cacheable JSON form, or the epoch could not be read
    // before the compute so freshness cannot be proven; the caller still gets its
    // value and the cache simply stays unwritten.
    logger.debug(`cache write skipped key=${key}`);
    return;
  }
  if (runtime.localInvalidations() !== invalidationsBefore) {
    logger.debug(`cache write skipped after in-process invalidation key=${key}`);
    return;
  }
  await persistValue(runtime, key, {
    namespaced,
    expectedGeneration: generationBefore,
    serialized: serialized.value,
  });
}

async function getOrComputeImpl<T>(
  runtime: CacheRuntime,
  entry: CacheEntry,
  { fn, validate }: CacheLoader<T>,
): Promise<T> {
  const { redis, logger, generationKey } = runtime;
  const { key, namespaced } = entry;
  const invalidationsBefore = runtime.localInvalidations();
  const state = await readCacheState(redis, namespaced, generationKey);
  const hit = readCachedHit(logger, { key, state }, validate);
  if (hit !== undefined) {
    return hit as T;
  }
  // Captured before the compute: an invalidation that commits while fn() runs
  // must stop this value from being cached.
  const generationBefore = state.ok ? state.generation : null;
  logger.debug(`cache miss key=${key}`);
  const fresh = await fn();
  await cacheFreshValue(runtime, entry, { fresh, generationBefore, invalidationsBefore });
  return fresh;
}

// A failed batch delete is attributed to the delete command, not to the SCAN
// stream, so the metric names the operation that actually degraded. Remaining
// batches still run: a partial invalidation beats an aborted one.
async function deleteBatch(redis: Redis, logger: Logger, batch: readonly string[]): Promise<void> {
  if (batch.length === 0) {
    return;
  }
  try {
    await redis.del(...batch);
  } catch (error) {
    reportDegraded(logger, {
      operation: "delete",
      message: "cache invalidation delete failed",
      context: { phase: CACHE_INVALIDATE_PHASE, error: describeError(error) },
    });
  }
}

async function scanAndDelete(runtime: CacheRuntime, match: string): Promise<void> {
  const { redis, logger, generationKey } = runtime;
  // ioredis owns the SCAN cursor protocol; the stream just hands us batches.
  const batches: AsyncIterable<readonly string[]> = redis.scanStream({
    match,
    count: SCAN_BATCH_SIZE,
  });
  for await (const batch of batches) {
    const dataKeys = batch.filter((key) => key !== generationKey);
    await deleteBatch(redis, logger, dataKeys);
  }
}

function connectCacheRedis(
  connection: ReadThroughCacheOptions["connection"],
  logger: Logger,
): Redis {
  const redis = new Redis({
    ...buildFailOpenRedisConnectionOptions(connection),
  });
  // A Redis blip must not crash the process, but it also must not pass
  // unseen: log AND count every connection-level error event.
  redis.on("error", (error: unknown) => {
    reportDegraded(logger, {
      operation: "connection",
      message: "redis connection error",
      context: { phase: "cache.redis", error: describeError(error) },
    });
  });
  return redis;
}

async function bumpGeneration(runtime: CacheRuntime, prefix: string): Promise<void> {
  const { redis, logger, generationKey } = runtime;
  try {
    await redis.incr(generationKey);
  } catch (error) {
    reportDegraded(logger, {
      operation: "write",
      message: "cache invalidation epoch bump failed",
      context: { phase: CACHE_INVALIDATE_PHASE, prefix, error: describeError(error) },
    });
  }
}

async function purgePrefix(
  runtime: CacheRuntime,
  keyPrefix: string,
  prefix: string,
): Promise<void> {
  try {
    await scanAndDelete(runtime, `${keyPrefix}${prefix}*`);
  } catch (error) {
    reportDegraded(runtime.logger, {
      operation: "scan",
      message: "cache invalidation failed",
      context: { phase: CACHE_INVALIDATE_PHASE, prefix, error: describeError(error) },
    });
  }
}

async function quitRedis(redis: Redis, logger: Logger): Promise<void> {
  await redis.quit().catch((error: unknown) => {
    reportDegraded(logger, {
      operation: "connection",
      message: "redis quit failed",
      context: { phase: "cache.redis", error: describeError(error) },
    });
  });
}

function createCacheRuntime(options: ReadThroughCacheOptions): CacheRuntime {
  const { connection, loggerName, ttlSeconds, keyPrefix } = options;
  const logger = new Logger(loggerName);
  const invalidations = { count: 0 };
  return {
    redis: connectCacheRedis(connection, logger),
    logger,
    ttlSeconds,
    generationKey: `${keyPrefix}${GENERATION_KEY}`,
    localInvalidations: () => invalidations.count,
    noteInvalidation: () => {
      invalidations.count += 1;
    },
  };
}

export function createRedisReadThroughCache(
  options: ReadThroughCacheOptions,
): RedisReadThroughCache {
  const { keyPrefix } = options;
  const runtime = createCacheRuntime(options);
  const { redis, logger } = runtime;

  return {
    getOrCompute: <T>(
      key: string,
      fn: () => Promise<T>,
      validate?: (value: unknown) => value is T,
    ): Promise<T> =>
      getOrComputeImpl(runtime, { key, namespaced: `${keyPrefix}${key}` }, { fn, validate }),

    invalidateByPrefix: async (prefix: string): Promise<void> => {
      // The epoch bump precedes the scan: a compute that is already running when
      // the invalidation commits must not cache its pre-commit value afterwards.
      // Advanced before any Redis call so this process fences its in-flight computes
      // even when the epoch INCR fails.
      runtime.noteInvalidation();
      await bumpGeneration(runtime, prefix);
      await purgePrefix(runtime, keyPrefix, prefix);
    },

    close: (): Promise<void> => quitRedis(redis, logger),
  };
}
