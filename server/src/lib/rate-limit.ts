// RED stub - F-17 NFR-12 (contract v1.1). Replaced by the implementation.
export type Hit = { allowed: true } | { allowed: false; retryAfterSeconds: number };
export interface RateLimiter { hit(key: string): Hit; size(): number }
export interface RateLimitOptions { max: number; windowMs: number; now?: () => number; sweepAbove?: number }

export function createRateLimiter(_options: RateLimitOptions): RateLimiter {
  return { hit: () => ({ allowed: true }), size: () => 0 };
}
