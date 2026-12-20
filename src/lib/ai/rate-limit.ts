interface Bucket {
  timestamps: number[];
}

const globalForRateLimit = globalThis as unknown as {
  __catalystRateLimits?: Map<string, Bucket>;
};

const buckets = globalForRateLimit.__catalystRateLimits ?? new Map<string, Bucket>();
globalForRateLimit.__catalystRateLimits = buckets;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(key: string, isDemoUser: boolean): RateLimitResult {
  const windowSeconds = Number(process.env.AI_RATE_LIMIT_WINDOW_SECONDS || 300);
  const maxRequests = isDemoUser
    ? Number(process.env.AI_DEMO_RATE_LIMIT_MAX_REQUESTS || 12)
    : Number(process.env.AI_RATE_LIMIT_MAX_REQUESTS || 25);

  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  const bucket = buckets.get(key) ?? { timestamps: [] };

  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    buckets.set(key, bucket);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  bucket.timestamps.push(now);
  buckets.set(key, bucket);

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}
