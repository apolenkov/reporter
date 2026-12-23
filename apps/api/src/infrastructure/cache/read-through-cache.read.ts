import type { Logger } from "@nestjs/common";
import type { Redis } from "ioredis";

import { describeError, reportDegraded } from "./read-through-cache.degradation.js";
import { parseJson } from "./read-through-cache.serialization.js";

const CACHE_READ_PHASE = "cache.read";

type CacheReadState =
  | { readonly ok: false; readonly error: unknown }
  | {
      readonly ok: true;
      readonly cached: string | null;
      readonly generation: string;
    };

const READ_STATE_SCRIPT = `
local cached, generation = redis.call('GET', KEYS[1]), redis.call('GET', KEYS[2])
return {cached, (generation or '0')}`;

export async function readCacheState(
  redis: Redis,
  namespaced: string,
  generationKey: string,
): Promise<CacheReadState> {
  try {
    const raw: unknown = await redis.eval(READ_STATE_SCRIPT, 2, namespaced, generationKey);
    if (!Array.isArray(raw) || raw.length !== 2)
      return { ok: false, error: new Error("cache state script shape") };
    const [cachedRaw, generationRaw] = raw as [unknown, unknown];
    const cached = typeof cachedRaw === "string" ? cachedRaw : null;
    const generation = typeof generationRaw === "string" ? generationRaw : "0";
    return { ok: true, cached, generation };
  } catch (error) {
    return { ok: false, error };
  }
}

interface CachedValue {
  readonly key: string;
  readonly value: unknown;
}

function validateCachedValue(
  logger: Logger,
  { key, value }: CachedValue,
  validate: (value: unknown) => boolean,
): unknown {
  try {
    if (validate(value)) {
      return value;
    }
  } catch (error) {
    reportDegraded(logger, {
      operation: "validation",
      message: "cache value validator threw; recomputing",
      context: { phase: CACHE_READ_PHASE, key, error: describeError(error) },
    });
    return undefined;
  }
  reportDegraded(logger, {
    operation: "validation",
    message: "cache value failed validation; recomputing",
    context: { phase: CACHE_READ_PHASE, key },
  });
  return undefined;
}

interface CachedText {
  readonly key: string;
  readonly cached: string;
}

function parseCachedValue(
  logger: Logger,
  { key, cached }: CachedText,
  validate: ((value: unknown) => boolean) | undefined,
): unknown {
  const outcome = parseJson(cached);
  if (!outcome.ok) {
    reportDegraded(logger, {
      operation: "parse",
      message: "cache value parse failed; recomputing",
      context: { phase: CACHE_READ_PHASE, key },
    });
    return undefined;
  }
  if (validate === undefined) {
    return outcome.value;
  }
  return validateCachedValue(logger, { key, value: outcome.value }, validate);
}

interface CacheLookup {
  readonly key: string;
  readonly state: CacheReadState;
}

// Returns undefined on a miss, including an unreadable or rejected entry.
export function readCachedHit(
  logger: Logger,
  { key, state }: CacheLookup,
  validate: ((value: unknown) => boolean) | undefined,
): unknown {
  if (!state.ok) {
    reportDegraded(logger, {
      operation: "read",
      message: "cache read failed; falling through to compute",
      context: { phase: CACHE_READ_PHASE, key, error: describeError(state.error) },
    });
    return undefined;
  }
  if (state.cached === null) return undefined;
  const parsed = parseCachedValue(logger, { key, cached: state.cached }, validate);
  if (parsed !== undefined) {
    logger.debug(`cache hit key=${key}`);
  }
  return parsed;
}
