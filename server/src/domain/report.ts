import { buildSummary, type SummaryAccount, type SummaryTransaction } from "./summary.js";
import { MIN_DATE, todayInBangkok } from "./dates.js";

// F-15 - FR-20, BR-13, BR-21. Pure functions over the caller's own data.
const MIN_YEAR = Number(MIN_DATE.slice(0, 4));
export const currentYear = (now = new Date()) => Number(todayInBangkok(now).slice(0, 4));

// AC-84, C-4: exactly four digits, 2000 up to this year in Asia/Bangkok; anything else is null.
export function parseReportYear(value: unknown, now = new Date()): number | null {
  if (typeof value !== "string" || !/^\d{4}$/.test(value)) return null;
  const year = Number(value);
  return year >= MIN_YEAR && year <= currentYear(now) ? year : null;
}

export function monthlyReport(accounts: SummaryAccount[], transactions: SummaryTransaction[], year: number) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, "0")}`;
    // Calendar dates compared as text, so no time-zone shift (AC-83). The sums are F-07's (BR-08).
    const s = buildSummary(accounts, transactions.filter((t) => t.date.startsWith(`${month}-`)), {});
    return {
      month, incomeSatang: s.incomeSatang, expenseSatang: s.expenseSatang, netSatang: s.netSatang,
      topCategories: s.categorySpending.slice(0, 3),
    };
  });
  const sum = (key: "incomeSatang" | "expenseSatang" | "netSatang") => months.reduce((t, m) => t + m[key], 0);
  return { year, months, total: { incomeSatang: sum("incomeSatang"), expenseSatang: sum("expenseSatang"), netSatang: sum("netSatang") } };
}
