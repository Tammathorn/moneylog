import { describe, expect, it } from "vitest";
import { createRateLimiter } from "../../src/lib/rate-limit.js";

// TEST-120 - F-17 NFR-12 sliding window (AC-86, contract F-17-hardening.md v1.1). Injected clock.
const WINDOW = 15 * 60 * 1000;

describe("TEST-120 sliding-window rate limiter (AC-86)", () => {
  it("allows 10 hits per 15 minutes; the 11th is refused until the oldest hit leaves", () => {
    let t = 0;
    const lim = createRateLimiter({ max: 10, windowMs: WINDOW, now: () => t });
    for (let i = 0; i < 10; i++) {
      t = i * 1000;
      expect(lim.hit("a@x.test"), `hit ${i + 1}`).toEqual({ allowed: true });
    }
    t = 10_000;
    expect(lim.hit("a@x.test")).toEqual({ allowed: false, retryAfterSeconds: 890 });
    t = WINDOW - 1;
    expect(lim.hit("a@x.test").allowed).toBe(false);
    // The oldest hit (t = 0) leaves exactly at 15 min; the refused hits were not recorded.
    t = WINDOW;
    expect(lim.hit("a@x.test")).toEqual({ allowed: true });
    expect(lim.hit("a@x.test")).toEqual({ allowed: false, retryAfterSeconds: 1 });
  });

  it("reports the full window when all hits are at the same moment", () => {
    const lim = createRateLimiter({ max: 10, windowMs: WINDOW, now: () => 5_000 });
    for (let i = 0; i < 10; i++) lim.hit("k");
    expect(lim.hit("k")).toEqual({ allowed: false, retryAfterSeconds: 900 });
  });

  it("keeps every key independent", () => {
    const lim = createRateLimiter({ max: 10, windowMs: WINDOW, now: () => 0 });
    for (let i = 0; i < 10; i++) lim.hit("a");
    expect(lim.hit("a").allowed).toBe(false);
    expect(lim.hit("b")).toEqual({ allowed: true });
  });

  it("removes expired keys once the store passes its size limit", () => {
    let t = 0;
    const lim = createRateLimiter({ max: 10, windowMs: WINDOW, now: () => t, sweepAbove: 3 });
    for (const k of ["a", "b", "c", "d"]) lim.hit(k);
    expect(lim.size()).toBe(4);
    t = WINDOW + 1;
    lim.hit("e");
    expect(lim.size()).toBe(1);
  });
});
