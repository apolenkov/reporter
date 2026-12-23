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

export class SentryTunnelQuota {
  private readonly buckets = new Map<string, ClientQuotaBucket>();

  constructor(
    private readonly windowMs: number,
    private readonly maxRequests: number,
    private readonly maxClients: number,
    private readonly maxKeyLength: number,
  ) {}

  // Window math runs on the monotonic clock: a wall-clock rollback (NTP
  // step, manual change) must never stretch a client's admission window.
  consume(clientKey: string, now = performance.now()): boolean {
    const normalizedKey = clientKey.trim().slice(0, this.maxKeyLength) || "anonymous";
    const current = this.buckets.get(normalizedKey);

    const open = openBucket(current, now, this.windowMs);
    if (open) {
      if (open.requests >= this.maxRequests) return false;
      open.requests += 1;
      return true;
    }

    dropExpiredBuckets(this.buckets, now, this.windowMs);

    if (!current && this.buckets.size >= this.maxClients) return false;
    this.buckets.set(normalizedKey, { windowStartedAt: now, requests: 1 });
    return true;
  }
}
