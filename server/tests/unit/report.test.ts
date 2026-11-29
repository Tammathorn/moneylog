import { describe, expect, it } from "vitest";
import { buildSummary, type SummaryAccount, type SummaryTransaction } from "../../src/domain/summary.js";

// Loaded inside each test so that a missing module is an assertion failure, not a broken suite.
async function load() {
  const mod = await import("../../src/domain/report.js").catch(() => null);
  expect(mod, "src/domain/report.ts (monthlyReport) is not implemented").not.toBeNull();
  return mod!;
}

const accounts: SummaryAccount[] = [
  { id: 1, name: "KBank Savings", type: "CASH", subtype: "BANK", openingBalanceSatang: 1_000_000 },
  { id: 2, name: "Wallet", type: "CASH", subtype: "WALLET", openingBalanceSatang: 0 },
  { id: 4, name: "Loan to Beam", type: "LOAN_GIVEN", subtype: "PERSONAL", openingBalanceSatang: 5_000 },
  { id: 5, name: "Salary", type: "INCOME", subtype: null, openingBalanceSatang: 0 },
  { id: 7, name: "Dining", type: "EXPENSE", subtype: null, openingBalanceSatang: 0 },
  { id: 8, name: "Groceries", type: "EXPENSE", subtype: null, openingBalanceSatang: 0 },
  { id: 9, name: "Electricity", type: "EXPENSE", subtype: null, openingBalanceSatang: 0 },
  { id: 10, name: "Telecom", type: "EXPENSE", subtype: null, openingBalanceSatang: 0 },
];
const pay = (date: string, ...lines: [number, number][]): SummaryTransaction => ({
  kind: "PAYMENT", accountId: 1, date, totalSatang: lines.reduce((s, [, n]) => s + n, 0),
  lines: lines.map(([accountId, amountSatang]) => ({ accountId, amountSatang })),
});
const receive = (date: string, accountId: number, amountSatang: number): SummaryTransaction => ({
  kind: "RECEIPT", accountId: 1, date, totalSatang: amountSatang, lines: [{ accountId, amountSatang }],
});
const zero = { incomeSatang: 0, expenseSatang: 0, netSatang: 0 };

describe("TEST-113 monthlyReport figures (AC-82, BR-08)", () => {
  const transactions = [
    receive("2025-01-10", 5, 2_500_000),
    pay("2025-01-12", [7, 300], [8, 900], [9, 300], [10, 100]),
    pay("2025-01-20", [2, 50_000]), // transfer to Wallet: not an expense
    receive("2025-01-25", 4, 1_000), // loan repaid: not income
    receive("2025-11-01", 5, 100),
    pay("2025-11-30", [7, 450]),
  ];

  it("has 12 months in order, each equal to the F-07 summary of its range", async () => {
    const { monthlyReport } = await load();
    const r = monthlyReport(accounts, transactions, 2025);
    expect(r.year).toBe(2025);
    expect(r.months.map((m) => m.month)).toEqual(Array.from({ length: 12 }, (_, i) => `2025-${String(i + 1).padStart(2, "0")}`));
    for (const m of r.months) {
      const last = new Date(Date.UTC(2025, Number(m.month.slice(5)), 0)).getUTCDate();
      const s = buildSummary(accounts, transactions, { from: `${m.month}-01`, to: `${m.month}-${last}` });
      expect(m, m.month).toMatchObject({ incomeSatang: s.incomeSatang, expenseSatang: s.expenseSatang, netSatang: s.netSatang });
    }
    expect(r.months[0]).toMatchObject({ incomeSatang: 2_500_000, expenseSatang: 1_600, netSatang: 2_498_400 });
    expect(r.months[10]).toMatchObject({ incomeSatang: 100, expenseSatang: 450, netSatang: -350 });
  });

  it("shows empty months as zero and totals the sum of the months", async () => {
    const { monthlyReport } = await load();
    const r = monthlyReport(accounts, transactions, 2025);
    for (const i of [1, 2, 3, 4, 5, 6, 7, 8, 9, 11]) expect(r.months[i], r.months[i].month).toMatchObject({ ...zero, topCategories: [] });
    expect(r.total).toEqual({ incomeSatang: 2_500_100, expenseSatang: 2_050, netSatang: 2_498_050 });
  });

  it("lists at most three expense categories, largest first, equal amounts by name", async () => {
    const { monthlyReport } = await load();
    expect(monthlyReport(accounts, transactions, 2025).months[0].topCategories).toEqual([
      { id: 8, name: "Groceries", amountSatang: 900 },
      { id: 7, name: "Dining", amountSatang: 300 },
      { id: 9, name: "Electricity", amountSatang: 300 },
    ]);
  });
});

describe("TEST-114 month and year boundaries (AC-83, AC-84)", () => {
  it("counts each date in its calendar month and ignores the neighbouring years", async () => {
    const { monthlyReport } = await load();
    const r = monthlyReport(accounts, [
      pay("2023-12-31", [7, 1]), pay("2024-01-31", [7, 10]), pay("2024-02-01", [7, 200]), pay("2024-02-29", [7, 3_000]),
      pay("2024-03-01", [7, 40_000]), pay("2024-12-31", [7, 500_000]), pay("2025-01-01", [7, 7_000_000]),
    ], 2024);
    expect(r.months.map((m) => m.expenseSatang)).toEqual([10, 3_200, 40_000, 0, 0, 0, 0, 0, 0, 0, 0, 500_000]);
    expect(r.total.expenseSatang).toBe(543_210);
  });

  it("accepts 2000 up to this year in Asia/Bangkok and nothing else", async () => {
    const { parseReportYear } = await load();
    const now = new Date("2026-11-29T05:00:00Z");
    expect(parseReportYear("2000", now)).toBe(2000);
    expect(parseReportYear("2026", now)).toBe(2026);
    for (const bad of [undefined, "", "1999", "2027", "abc", "2025.0", "25", " 2025", "02025", "-2025", ["2025", "2024"], 2025]) {
      expect(parseReportYear(bad, now), String(bad)).toBeNull();
    }
  });

  it("starts the new year at midnight in Bangkok (17:00 UTC)", async () => {
    const { parseReportYear } = await load();
    expect(parseReportYear("2027", new Date("2026-12-31T16:59:59Z"))).toBeNull();
    expect(parseReportYear("2027", new Date("2026-12-31T17:00:00Z"))).toBe(2027);
  });
});
