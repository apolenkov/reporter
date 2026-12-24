interface ClientQuotaBucket {
  windowStartedAt: number;
  requests: number;
}

function openBucket(
  bucket: ClientQuotaBucket | undefined,
  now: number,
  windowMs: number,
): ClientQuotaBucket | undefined {
  return bucket !== undefined && now - bucket.windowStartedAt < windowMs ? bucket : undefined;
}

function dropExpiredBuckets(
  buckets: Map<string, ClientQuotaBucket>,
  now: number,
  windowMs: number,
): void {
  for (const [key, bucket] of buckets) {
    if (now - bucket.windowStartedAt >= windowMs) {
      buckets.delete(key);
    }
  }
}

interface SentryTunnelLimits {
  readonly windowMs: number;
  readonly maxRequests: number;
  readonly maxClients: number;
  readonly maxKeyLength: number;
}

interface SentryTunnelQuota {
  consume(clientKey: string, now?: number): boolean;
}

export function createSentryTunnelQuota(limits: SentryTunnelLimits): SentryTunnelQuota {
  const buckets = new Map<string, ClientQuotaBucket>();

  // Window math runs on the monotonic clock: a wall-clock rollback (NTP
  // step, manual change) must never stretch a client's admission window.
  const consume = (clientKey: string, now = performance.now()): boolean => {
    const normalizedKey = clientKey.trim().slice(0, limits.maxKeyLength) || "anonymous";
    const current = buckets.get(normalizedKey);

    const open = openBucket(current, now, limits.windowMs);
    if (open) {
      if (open.requests >= limits.maxRequests) return false;
      open.requests += 1;
      return true;
    }

    dropExpiredBuckets(buckets, now, limits.windowMs);

    if (!current && buckets.size >= limits.maxClients) return false;
    buckets.set(normalizedKey, { windowStartedAt: now, requests: 1 });
    return true;
  };
  return { consume };
}
