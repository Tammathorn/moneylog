// F-17 NFR-12 sliding-window limiter (contract docs/sprints/sprint-3/F-17-hardening.md v1.1).
// In memory, one store per server process: with Cloud Run max instances 2 the limit holds per instance.
export type Hit = { allowed: true } | { allowed: false; retryAfterSeconds: number };
export interface RateLimiter { hit(key: string): Hit; size(): number }
export interface RateLimitOptions { max: number; windowMs: number; now?: () => number; sweepAbove?: number }

export function createRateLimiter({ max, windowMs, now = () => Date.now(), sweepAbove = 1000 }: RateLimitOptions): RateLimiter {
  const hits = new Map<string, number[]>(); // key -> times inside the window, oldest first

  const live = (key: string, t: number) => {
    const list = (hits.get(key) ?? []).filter((at) => at > t - windowMs);
    if (list.length) hits.set(key, list);
    else hits.delete(key);
    return list;
  };

  return {
    // A refused hit is not recorded, so the limit is exactly `max` per sliding window.
    hit(key) {
      const t = now();
      const list = live(key, t);
      if (list.length >= max) return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((list[0] + windowMs - t) / 1000)) };
      hits.set(key, [...list, t]);
      if (hits.size > sweepAbove) for (const k of [...hits.keys()]) live(k, t);
      return { allowed: true };
    },
    size: () => hits.size,
  };
}
