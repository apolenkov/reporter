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

export class SentryTunnelQuota {
  private readonly buckets = new Map<string, ClientQuotaBucket>();

  constructor(private readonly limits: SentryTunnelLimits) {}

  // Window math runs on the monotonic clock: a wall-clock rollback (NTP
  // step, manual change) must never stretch a client's admission window.
  consume(clientKey: string, now = performance.now()): boolean {
    const normalizedKey = clientKey.trim().slice(0, this.limits.maxKeyLength) || "anonymous";
    const current = this.buckets.get(normalizedKey);

    const open = openBucket(current, now, this.limits.windowMs);
    if (open) {
      if (open.requests >= this.limits.maxRequests) return false;
      open.requests += 1;
      return true;
    }

    dropExpiredBuckets(this.buckets, now, this.limits.windowMs);

    if (!current && this.buckets.size >= this.limits.maxClients) return false;
    this.buckets.set(normalizedKey, { windowStartedAt: now, requests: 1 });
    return true;
  }
}
