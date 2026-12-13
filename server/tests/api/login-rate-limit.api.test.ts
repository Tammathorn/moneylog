import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";
import { PASSWORD, makeUser } from "../support/fixtures.js";

// F-17 NFR-12 - AC-86, BR-24, contract docs/sprints/sprint-3/F-17-hardening.md v1.1.
// Only Date is faked (no real waiting); timers, Prisma and Supertest run normally.
const WINDOW = 15 * 60 * 1000;
const LIMITED = { error: { code: "TOO_MANY_ATTEMPTS", message: "Too many sign-in attempts. Please try again later." } };
const login = (email: string, password: string) => request(app).post("/api/auth/login").send({ email, password });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T03:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/auth/login rate limit", () => {
  it("TEST-121 the 11th attempt in 15 minutes is 429 even with the right password; another e-mail is unaffected; after the window it works (AC-86)", async () => {
    const a = await makeUser();
    const b = await makeUser();
    for (let i = 0; i < 10; i++) {
      const email = i % 2 ? a.email.toUpperCase() : ` ${a.email} `; // one key, whatever the case or spaces
      expect((await login(email, "Wrong-Pass-2026")).status, `attempt ${i + 1}`).toBe(401);
      vi.advanceTimersByTime(1000);
    }
    const blocked = await login(a.email, PASSWORD);
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual(LIMITED);
    const retry = Number(blocked.headers["retry-after"]);
    expect(Number.isInteger(retry) && retry >= 1 && retry <= 900).toBe(true);
    expect(blocked.headers["set-cookie"]).toBeUndefined();

    expect((await login(b.email, PASSWORD)).status).toBe(200);

    vi.setSystemTime(new Date(Date.now() + WINDOW));
    expect((await login(a.email, PASSWORD)).status).toBe(200);
  });

  it("TEST-122 successes count, an unknown e-mail is limited the same way, 400s are not counted (AC-86, BR-24)", async () => {
    const c = await makeUser();
    for (let i = 0; i < 10; i++) expect((await login(c.email, PASSWORD)).status).toBe(200);
    const known = await login(c.email, PASSWORD);
    expect(known.status).toBe(429);

    const nobody = `nobody-${c.user.id}@moneylog.test`;
    for (let i = 0; i < 10; i++) expect((await login(nobody, "Any-Pass-2026")).status).toBe(401);
    const unknown = await login(nobody, "Any-Pass-2026");
    expect(unknown.status).toBe(429);
    expect(unknown.body).toEqual(known.body);
    expect(unknown.headers["retry-after"]).toBe(known.headers["retry-after"]);

    const d = await makeUser();
    for (let i = 0; i < 15; i++) expect((await request(app).post("/api/auth/login").send({ email: d.email })).status).toBe(400);
    expect((await login(d.email, PASSWORD)).status).toBe(200);
  });
});
