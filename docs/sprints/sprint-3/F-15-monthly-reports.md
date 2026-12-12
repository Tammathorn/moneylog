# F-15 Monthly reports

Contract version 1.1 (2026-11-29) · Implemented on `final/70-f15`, awaiting review · FR-20, BR-13, BR-21 · Issue #70

## 1. Behaviour

The user opens **Reports**, picks a year (default: this year in Asia/Bangkok) and sees one row
per month: income, expenses, net, and the top three expense categories, plus a year total.
Clicking a month opens History filtered to that month (F-11 `from`/`to`).

## 2. Rules

Month boundaries use the transaction `date` (Asia/Bangkok calendar, BR-11). Income and expense
are the same line sums as the F-07 summary for that month's range, so a month's figure equals
`GET /api/summary?from=YYYY-MM-01&to=<last day>`. Year must be 2000 … current year (400 otherwise).

## 3. API and UI

`GET /api/reports/monthly?year=2026` → `{ year, months: [{ month: "2026-01", incomeSatang, expenseSatang, netSatang, topCategories: [{ id, name, amountSatang }] }], total: { … } }`.
User only (Admin 403). Page `client/src/pages/Reports.tsx` with a table and a simple bar per month.
No migration.

## 4. Acceptance criteria

Implemented in `e18a35e` and tested by TEST-113 – TEST-119.

| AC | Given / When / Then |
|---|---|
| AC-82 | For a year with transactions in Jan and Nov, each month's income/expense equals the summary for that month; empty months show 0.00; the year total equals the sum of months. |
| AC-83 | A transaction dated 31 Jan counts in January, 1 Feb in February (calendar dates, no time-zone shift). |
| AC-84 | `year=1999`, `year=abc`, a future year → 400; Admin → 403; another user's data never counted. |
| AC-85 | Clicking a month opens History with that month's from/to filter. |

Tested in `e18a35e`: unit `monthlyReport()` and year rules (TEST-113, TEST-114); API report vs summary per month, corrections,
validation and access (TEST-115 – TEST-118); UI table and History link (TEST-119).
Test design: `sts.md`, F-15 section (TEST-113 – TEST-119).

## 5. Clarifications (version 1.1, before implementation)

These fix details that version 1.0 left open. No acceptance criterion changes.

| # | Topic | Clarification |
|---|---|---|
| C-1 | `months` | Always 12 entries, January to December in order. Months without transactions, including months after today in the current year, have 0 amounts and an empty `topCategories`. |
| C-2 | `total` | `{ incomeSatang, expenseSatang, netSatang }`, each the sum over the 12 months. |
| C-3 | `topCategories` | At most three Expense accounts with an amount above 0 in that month, largest first, equal amounts by name (the F-07 order). |
| C-4 | `year` | The API requires exactly four digits. A missing, repeated or differently written value is refused like an out-of-range year: 400 `VALIDATION_FAILED`, `fields.year`. "This year" is the page's default; the page always sends `year`. Sign-in and role are checked first (401, 403). |
| C-5 | Page | A **Year** list from this year down to 2000; one bar per month showing that month's expenses relative to the largest monthly expense of the year (no bar for 0); the month name is the link to History (`/transactions?from=YYYY-MM-01&to=<last day>`); the **Reports** navigation link is shown to users only. |

## Version history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-26 | Contract before implementation. |
| 1.1 | 2026-11-29 | Clarifications C-1 – C-5 and test IDs, before implementation (#70). |
| 1.2 | 2026-11-29 | Status note: implemented in `e18a35e`; TEST-113 – TEST-119 pass (`tdd-f15-green.txt`). “Planned” labels removed; rules and criteria unchanged. |
