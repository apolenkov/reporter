// Asserts keyPrefix composition (Redis key) vs the caller-supplied key —
// the behavior analytics/telemetry wrappers rely on but never cover themselves.
import { Readable } from "node:stream";

import { Logger } from "@nestjs/common";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { redisCacheErrorsTotal } from "../metrics/metrics.registry.js";
import { CONNECTION } from "./read-through-cache.fixtures.js";
import { createRedisReadThroughCache } from "./read-through-cache.js";

interface FakeRedisInstance {
  store: Map<string, string>;
  ttls: Map<string, number>;
  failGet: boolean;
  failDel: boolean;
  failScanStream: boolean;
  failQuit: boolean;
  emptyFirstBatch: boolean;
  injectInvalidationOnEval: boolean;
  injectMalformedEvalResult: boolean;
  get(key: string): Promise<string | null>;
  setex(key: string, ttl: number, value: string): Promise<string>;
  incr(key: string): Promise<number>;
  eval(script: string, numKeys: number, ...args: string[]): Promise<unknown>;
  on(event: string, handler: (error: unknown) => void): void;
  errorHandlers: ((error: unknown) => void)[];
}

const { instances } = vi.hoisted(() => ({
  instances: [] as FakeRedisInstance[],
}));

vi.mock("ioredis", () => {
  class FakeRedis {
    readonly store = new Map<string, string>();
    // The TTL is recorded so a case can prove ttlSeconds reaches Redis.
    readonly ttls = new Map<string, number>();
    readonly errorHandlers: ((error: unknown) => void)[] = [];
    // Degraded paths are injectable: a fake that cannot fail never reaches the
    // catch blocks the module is responsible for.
    failGet = false;
    failDel = false;
    failScanStream = false;
    failQuit = false;
    emptyFirstBatch = false;
    // Set by a case that wants the state-read script to return a non-pair.
    injectMalformedEvalResult = false;
    // Set by a case that wants the invalidation to land inside the write window.
    injectInvalidationOnEval = false;
    constructor() {
      instances.push(this);
    }
    // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
    on(_event: string, handler: (error: unknown) => void): this {
      this.errorHandlers.push(handler);
      return this;
    }
    get(key: string): Promise<string | null> {
      if (this.failGet) {
        return Promise.reject(new Error("redis get failed"));
      }
      return Promise.resolve(this.store.get(key) ?? null);
    }
    setex(key: string, ttl: number, value: string): Promise<string> {
      this.store.set(key, value);
      this.ttls.set(key, ttl);
      return Promise.resolve("OK");
    }
    scanStream(options: { match: string }): Readable {
      if (this.failScanStream) {
        const failing = new Readable({
          objectMode: true,
          // Nothing is pushed; the destroy below is the only event.
          read: () => undefined,
        });
        queueMicrotask(() => failing.destroy(new Error("scan stream failed")));
        return failing;
      }
      const prefix = options.match.replace(/\*$/, "");
      const keys = [...this.store.keys()].filter((k) => k.startsWith(prefix));
      // SCAN may yield an empty batch before a non-empty one.
      const batches = this.emptyFirstBatch ? [[], keys] : [keys];
      return Readable.from(batches, { objectMode: true });
    }
    incr(key: string): Promise<number> {
      const next = Number(this.store.get(key) ?? "0") + 1;
      this.store.set(key, String(next));
      return Promise.resolve(next);
    }
    // Mirrors WRITE_IF_GENERATION_MATCHES: compare the epoch, then SET with EX.
    // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
    eval(_script: string, numKeys: number, ...args: string[]): Promise<unknown> {
      const keys = args.slice(0, numKeys);
      const argv = args.slice(numKeys);
      if (argv.length === 0) {
        // READ_STATE_SCRIPT: entry + epoch in one round trip. The fake
        // executes synchronously, so no invalidation can land between them —
        // that atomicity is exactly what the test below pins.
        if (this.injectMalformedEvalResult) {
          return Promise.resolve("not-a-pair");
        }
        const [entryKey, generationKey] = keys as [string, string];
        return Promise.resolve([
          this.store.get(entryKey) ?? null,
          this.store.get(generationKey) ?? "0",
        ]);
      }
      const [generationKey, entryKey] = keys as [string, string];
      const [expected, value, ttl] = argv as [string, string, string];
      if (this.injectInvalidationOnEval) {
        // An invalidation lands exactly in the window between the epoch read and
        // the write; the atomic script must still refuse to store the value.
        const next = Number(this.store.get(generationKey) ?? "0") + 1;
        this.store.set(generationKey, String(next));
      }
      const current = this.store.get(generationKey) ?? "0";
      if (current !== expected) {
        return Promise.resolve(0);
      }
      this.store.set(entryKey, value);
      this.ttls.set(entryKey, Number(ttl));
      return Promise.resolve(1);
    }
    del(...keys: string[]): Promise<number> {
      if (this.failDel) {
        return Promise.reject(new Error("redis del failed"));
      }
      keys.forEach((k) => this.store.delete(k));
      return Promise.resolve(keys.length);
    }
    quit(): Promise<string> {
      if (this.failQuit) {
        return Promise.reject(new Error("redis quit failed"));
      }
      return Promise.resolve("OK");
    }
  }
  return { Redis: FakeRedis };
});

function storeOf(): Map<string, string> {
  const [instance] = instances;
  if (!instance) throw new Error("FakeRedis was never instantiated");
  return instance.store;
}

function redisOf() {
  const [instance] = instances;
  if (!instance) throw new Error("FakeRedis was never instantiated");
  return instance;
}

describe("createRedisReadThroughCache", () => {
  beforeEach(() => {
    instances.length = 0;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not cache a value from a compute that an invalidation overtook", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 60,
      keyPrefix: "p:",
    });
    const release = Promise.withResolvers<undefined>();
    const compute = vi.fn(async () => {
      await release.promise;
      return "pre-publish";
    });

    const pending = cache.getOrCompute("k", compute);
    // The compute has started, so its epoch read already happened.
    await vi.waitFor(() => {
      expect(compute).toHaveBeenCalledOnce();
    });
    // The publish commits while the compute is still running.
    await cache.invalidateByPrefix("k");
    release.resolve(undefined);
    await expect(pending).resolves.toBe("pre-publish");

    // The stale value must not be readable, and the next call recomputes.
    expect(storeOf().has("p:k")).toBe(false);
    await expect(cache.getOrCompute("k", () => Promise.resolve("post"))).resolves.toBe("post");
    expect(storeOf().get("p:k")).toBe(JSON.stringify("post"));
  });

  it("does not cache an overtaken compute when the invalidation epoch bump fails", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 60,
      keyPrefix: "p:",
    });
    storeOf().set("p:k:old", JSON.stringify("old"));
    const incSpy = vi.spyOn(redisCacheErrorsTotal, "inc");
    const warnSpy = vi.spyOn(Logger.prototype, "warn");
    vi.spyOn(redisOf(), "incr").mockRejectedValueOnce(new Error("incr failed"));
    const release = Promise.withResolvers<undefined>();
    const compute = vi.fn(async () => {
      await release.promise;
      return "pre-publish";
    });

    const pending = cache.getOrCompute("k", compute);
    await vi.waitFor(() => {
      expect(compute).toHaveBeenCalledOnce();
    });
    await expect(cache.invalidateByPrefix("k")).resolves.toBeUndefined();
    release.resolve(undefined);
    await expect(pending).resolves.toBe("pre-publish");

    // The stale write is fenced even though the shared epoch never advanced.
    expect(storeOf().get("p:__invalidation_generation")).toBeUndefined();
    expect(storeOf().has("p:k")).toBe(false);
    // The delete, the log and the count still happen after the failed bump.
    expect(storeOf().has("p:k:old")).toBe(false);
    expect(incSpy).toHaveBeenCalledWith({ operation: "write" });
    expect(warnSpy).toHaveBeenCalledWith(
      "cache invalidation epoch bump failed",
      expect.objectContaining({
        phase: "cache.invalidate",
        prefix: "k",
        error: "incr failed",
      }),
    );
    // The fence does not stick: the next read caches normally.
    await expect(cache.getOrCompute("k", () => Promise.resolve("post"))).resolves.toBe("post");
    expect(storeOf().get("p:k")).toBe(JSON.stringify("post"));
  });

  it("skips the write for a non-serializable result instead of caching an empty string", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 30,
      keyPrefix: "p:",
    });
    const incSpy = vi.spyOn(redisCacheErrorsTotal, "inc");

    await expect(
      cache.getOrCompute<string | undefined>("k", () => Promise.resolve(undefined)),
    ).resolves.toBeUndefined();

    expect(storeOf().has("p:k")).toBe(false);
    expect(incSpy).not.toHaveBeenCalled();
    // A second call recomputes cleanly: no empty-string parse failure.
    await expect(
      cache.getOrCompute<string | undefined>("k", () => Promise.resolve(undefined)),
    ).resolves.toBeUndefined();
    expect(incSpy).not.toHaveBeenCalled();
  });

  it("records the TTL that reaches Redis", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 45,
      keyPrefix: "p:",
    });

    await cache.getOrCompute("k", () => Promise.resolve("v"));

    expect(redisOf().ttls.get("p:k")).toBe(45);
  });

  it("counts a throwing validator as a validation failure, not a parse failure", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 60,
      keyPrefix: "p:",
    });
    storeOf().set("p:k", JSON.stringify("cached"));
    const incSpy = vi.spyOn(redisCacheErrorsTotal, "inc");
    const warnSpy = vi.spyOn(Logger.prototype, "warn");
    const validate = (value: unknown): value is string => {
      throw new Error("validator exploded", { cause: value });
    };

    await expect(cache.getOrCompute("k", () => Promise.resolve("fresh"), validate)).resolves.toBe(
      "fresh",
    );

    expect(incSpy).toHaveBeenCalledWith({ operation: "validation" });
    expect(incSpy).not.toHaveBeenCalledWith({ operation: "parse" });
    expect(warnSpy).toHaveBeenCalledWith(
      "cache value validator threw; recomputing",
      expect.objectContaining({ error: "validator exploded" }),
    );
  });

  it("attributes a failed batch delete to delete, not to scan", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 60,
      keyPrefix: "p:",
    });
    storeOf().set("p:k", JSON.stringify("v"));
    const redis = redisOf();
    redis.failDel = true;
    const incSpy = vi.spyOn(redisCacheErrorsTotal, "inc");
    const warnSpy = vi.spyOn(Logger.prototype, "warn");

    await expect(cache.invalidateByPrefix("k")).resolves.toBeUndefined();

    expect(incSpy).toHaveBeenCalledWith({ operation: "delete" });
    expect(incSpy).not.toHaveBeenCalledWith({ operation: "scan" });
    expect(warnSpy).toHaveBeenCalledWith(
      "cache invalidation delete failed",
      expect.objectContaining({ phase: "cache.invalidate" }),
    );
  });

  it("logs and counts a failing scan stream without throwing", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 60,
      keyPrefix: "p:",
    });
    redisOf().failScanStream = true;
    const incSpy = vi.spyOn(redisCacheErrorsTotal, "inc");

    await expect(cache.invalidateByPrefix("k")).resolves.toBeUndefined();

    expect(incSpy).toHaveBeenCalledWith({ operation: "scan" });
  });

  it("resolves close even when quit rejects, and counts the connection failure", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 60,
      keyPrefix: "p:",
    });
    redisOf().failQuit = true;
    const incSpy = vi.spyOn(redisCacheErrorsTotal, "inc");

    await expect(cache.close()).resolves.toBeUndefined();

    expect(incSpy).toHaveBeenCalledWith({ operation: "connection" });
  });

  it("skips an empty scan batch and still deletes the next one", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 60,
      keyPrefix: "p:",
    });
    storeOf().set("p:k", JSON.stringify("v"));
    redisOf().emptyFirstBatch = true;

    await cache.invalidateByPrefix("k");

    expect(storeOf().has("p:k")).toBe(false);
  });

  it("prepends keyPrefix before the key reaches Redis", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 60,
      keyPrefix: "weeklyreport:telemetry:",
    });

    await cache.getOrCompute("summary:v1", () => Promise.resolve({ n: 1 }));

    const store = storeOf();
    expect(store.has("weeklyreport:telemetry:summary:v1")).toBe(true);
    expect(store.has("summary:v1")).toBe(false);
  });

  it("passes the key through unchanged when keyPrefix is empty", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 3600,
      keyPrefix: "",
    });

    await cache.getOrCompute("weeklyreport:analytics:k", () => Promise.resolve(1));

    expect(storeOf().has("weeklyreport:analytics:k")).toBe(true);
  });

  it("short-circuits the compute function on a cache hit", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 60,
      keyPrefix: "p:",
    });
    const fn = vi.fn(() => Promise.resolve(42));

    await cache.getOrCompute("k", fn);
    await cache.getOrCompute("k", fn);

    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("falls through to compute when the state script rejects", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 60,
      keyPrefix: "p:",
    });
    vi.spyOn(redisOf(), "eval").mockRejectedValueOnce(new Error("Redis unavailable"));
    const compute = vi.fn().mockResolvedValue({ fresh: true });

    await expect(cache.getOrCompute("k", compute)).resolves.toEqual({
      fresh: true,
    });
    expect(compute).toHaveBeenCalledOnce();
  });

  it("returns a BigInt result instead of rejecting inside JSON.stringify", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 60,
      keyPrefix: "p:",
    });

    await expect(cache.getOrCompute("k", () => Promise.resolve(10n))).resolves.toBe(10n);
    expect(storeOf().has("p:k")).toBe(false);
  });

  it("returns a circular result instead of rejecting inside JSON.stringify", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 60,
      keyPrefix: "p:",
    });
    const circular: { self?: unknown; name: string } = { name: "loop" };
    circular.self = circular;

    await expect(cache.getOrCompute("k", () => Promise.resolve(circular))).resolves.toBe(circular);
    expect(storeOf().has("p:k")).toBe(false);
  });

  it("does not store a value when an invalidation lands between the epoch read and the write", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 60,
      keyPrefix: "p:",
    });
    // The epoch is read before the compute; the fake then bumps it immediately
    // before the atomic write runs, which is the window the script closes.
    redisOf().injectInvalidationOnEval = true;

    await expect(cache.getOrCompute("k", () => Promise.resolve("stale"))).resolves.toBe("stale");
    expect(storeOf().has("p:k")).toBe(false);

    // With the window closed the next compute stores normally.
    redisOf().injectInvalidationOnEval = false;
    await expect(cache.getOrCompute("k", () => Promise.resolve("fresh"))).resolves.toBe("fresh");
    expect(storeOf().get("p:k")).toBe(JSON.stringify("fresh"));
  });

  it("reads entry and epoch in one round trip: no separate GETs on the read path", async () => {
    const cache = createRedisReadThroughCache({
      connection: CONNECTION,
      loggerName: "Test",
      ttlSeconds: 60,
      keyPrefix: "p:",
    });
    storeOf().set("p:k", JSON.stringify("cached"));
    const getSpy = vi.spyOn(redisOf(), "get");

    await expect(cache.getOrCompute("k", () => Promise.resolve("recomputed"))).resolves.toBe(
      "cached",
    );
    // The hit came from the atomic state script, not from pairwise GETs:
    // an invalidation has no window between the entry and epoch reads.
    expect(getSpy).not.toHaveBeenCalled();
  });
});
