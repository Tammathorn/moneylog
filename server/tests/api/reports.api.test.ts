import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";
import { todayInBangkok } from "../../src/domain/dates.js";
import { makeSignedInUser } from "../support/fixtures.js";

type U = Awaited<ReturnType<typeof makeSignedInUser>>;
type Month = { month: string; incomeSatang: number; expenseSatang: number; netSatang: number; topCategories: { id: number; name: string; amountSatang: number }[] };
let a: U;
let b: U;
const thisYear = Number(todayInBangkok().slice(0, 4));
const line = (accountId: number, amountSatang: number) => ({ accountId, amountSatang });
const pay = (u: U, date: string, amount: number, category = "Dining") => u.agent.post("/api/transactions")
  .send({ kind: "PAYMENT", accountId: u.acc["KBank Savings"], date, totalSatang: amount, lines: [line(u.acc[category], amount)] }).expect(201);
const receive = (u: U, date: string, amount: number) => u.agent.post("/api/transactions")
  .send({ kind: "RECEIPT", accountId: u.acc["KBank Savings"], date, totalSatang: amount, lines: [line(u.acc.Salary, amount)] }).expect(201);
const report = async (u: U, year: number) => {
  const res = await u.agent.get(`/api/reports/monthly?year=${year}`);
  expect(res.status).toBe(200);
  return res.body as { year: number; months: Month[]; total: { incomeSatang: number; expenseSatang: number; netSatang: number } };
};

beforeAll(async () => {
  a = await makeSignedInUser();
  b = await makeSignedInUser();
  await a.agent.put(`/api/accounts/${a.acc["KBank Savings"]}/opening-balance`).send({ openingBalanceSatang: 1_000_000, openingDate: "2024-01-01" }).expect(200);
  await receive(a, "2025-01-05", 2_500_000);
  await pay(a, "2025-01-31", 65_000);
  await pay(a, "2025-02-01", 120_000, "Groceries");
  await pay(a, "2025-11-15", 30_000, "Electricity");
  await pay(a, "2024-12-31", 111);
  await pay(a, "2026-01-01", 222);
});

describe("GET /api/reports/monthly figures", () => {
  it("TEST-115 every month equals the summary for that range and the total is their sum (AC-82, AC-83)", async () => {
    const r = await report(a, 2025);
    expect(r.year).toBe(2025);
    expect(r.months).toHaveLength(12);
    for (const [i, m] of r.months.entries()) {
      expect(m.month).toBe(`2025-${String(i + 1).padStart(2, "0")}`);
      const last = new Date(Date.UTC(2025, i + 1, 0)).getUTCDate();
      const s = (await a.agent.get(`/api/summary?from=${m.month}-01&to=${m.month}-${last}`).expect(200)).body;
      expect(m, m.month).toMatchObject({ incomeSatang: s.incomeSatang, expenseSatang: s.expenseSatang, netSatang: s.netSatang });
      expect(m.topCategories).toEqual(s.categorySpending.slice(0, 3));
    }
    expect(r.months[0]).toMatchObject({ incomeSatang: 2_500_000, expenseSatang: 65_000 });
    expect(r.months[1]).toMatchObject({ incomeSatang: 0, expenseSatang: 120_000, netSatang: -120_000 });
    expect(r.months[1].topCategories).toEqual([{ id: a.acc.Groceries, name: "Groceries", amountSatang: 120_000 }]);
    expect(r.total).toEqual({ incomeSatang: 2_500_000, expenseSatang: 215_000, netSatang: 2_285_000 });

    const empty = await report(a, 2000);
    expect(empty.months.every((m) => m.incomeSatang === 0 && m.expenseSatang === 0 && m.netSatang === 0 && m.topCategories.length === 0)).toBe(true);
    expect(empty.total).toEqual({ incomeSatang: 0, expenseSatang: 0, netSatang: 0 });
  });

  it("TEST-116 follows a corrected and then deleted transaction (AC-82, BR-13)", async () => {
    const u = await makeSignedInUser();
    const saved = (await pay(u, "2025-03-31", 4_000)).body.transaction;
    expect((await report(u, 2025)).months[2].expenseSatang).toBe(4_000);

    await u.agent.put(`/api/transactions/${saved.id}`)
      .send({ kind: "PAYMENT", accountId: u.acc["KBank Savings"], date: "2025-04-01", totalSatang: 5_500, lines: [line(u.acc.Dining, 5_500)] }).expect(200);
    const moved = await report(u, 2025);
    expect(moved.months[2].expenseSatang).toBe(0);
    expect(moved.months[3].expenseSatang).toBe(5_500);
    expect(moved.total.expenseSatang).toBe(5_500);

    await u.agent.delete(`/api/transactions/${saved.id}`).expect(204);
    expect((await report(u, 2025)).total).toEqual({ incomeSatang: 0, expenseSatang: 0, netSatang: 0 });
  });
});

describe("GET /api/reports/monthly validation and access", () => {
  it("TEST-117 refuses every year outside 2000 to this year (AC-84)", async () => {
    const bad = ["", "?year=", "?year=1999", `?year=${thisYear + 1}`, "?year=abc", "?year=2025.0", "?year=25", "?year=2025&year=2024"];
    for (const q of bad) {
      const res = await a.agent.get(`/api/reports/monthly${q}`);
      expect(res.status, q).toBe(400);
      expect(res.body.error.code, q).toBe("VALIDATION_FAILED");
      expect(res.body.error.fields, q).toHaveProperty("year");
    }
    for (const year of [2000, thisYear]) expect((await a.agent.get(`/api/reports/monthly?year=${year}`)).status, String(year)).toBe(200);
  });

  it("TEST-118 needs a signed-in user and only ever counts the caller's own data (AC-84, BR-20, BR-21)", async () => {
    const anonymous = await request(app).get("/api/reports/monthly?year=2025");
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBe("AUTH_REQUIRED");

    const admin = await makeSignedInUser("ADMIN");
    for (const q of ["?year=2025", "?year=abc"]) {
      const res = await admin.agent.get(`/api/reports/monthly${q}`);
      expect(res.status, q).toBe(403);
      expect(res.body.error.code).toBe("FORBIDDEN_ROLE");
    }

    const before = await report(a, 2025);
    await pay(b, "2025-01-10", 999_999, "Telecom");
    await receive(b, "2025-02-10", 888_888);
    expect(await report(a, 2025)).toEqual(before);
    expect((await a.agent.get(`/api/reports/monthly?year=2025&userId=${b.user.id}`).expect(200)).body).toEqual(before);

    const other = await report(b, 2025);
    expect(other.total).toEqual({ incomeSatang: 888_888, expenseSatang: 999_999, netSatang: -111_111 });
    expect(other.months[0].topCategories).toEqual([{ id: b.acc.Telecom, name: "Telecom", amountSatang: 999_999 }]);
  });
});
