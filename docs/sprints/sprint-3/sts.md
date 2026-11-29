# Sprint 3 — Software Test Specification (progress)

Version 1.2 (2026-11-29). Levels as in Sprint 2. Implemented in D2: F-16 FR-22.

| Test | AC | Lvl | Precondition / input | Action | Expected result | File |
|---|---|---|---|---|---|---|
| TEST-94 | AC-78 | U | current "Old-Pass-2026!", new of 11/12/128/129 chars, new = current | `checkNewPassword()` | 11, 129, same → field error; 12, 128 ok | server/tests/unit/password-policy.test.ts |
| TEST-95 | AC-76 | A | A signed in with agents 1 and 2 | PUT /api/auth/password from agent 1 | 200; login with new ok, old 401; agent 1 /me 200; agent 2 /me 401 | server/tests/api/password.api.test.ts |
| TEST-96 | AC-77, AC-78 | A | A signed in | wrong current; 11-char new; new = current | 400 with the field; hash unchanged; agent 2 still signed in | password.api.test.ts |
| TEST-97 | AC-79 | A | anonymous; ADMIN signed in, user B | anonymous PUT; ADMIN changes own password | 401; ADMIN's hash changes, B's hash unchanged | password.api.test.ts |
| TEST-98 | AC-80 | C | fetch mocked | type mismatching confirm; submit; server 400 field; success | "Passwords do not match." and button disabled; field error shown; success message | client/tests/ChangePassword.test.tsx |
| TEST-100 | AC-76, AC-80 | E | bob signed in through the UI | Change password page → sign out → old password via API, new password via UI | success message; old 401; new signs in | e2e/sprint3-demo.spec.ts |
| (planned) | AC-81, AC-86–AC-89 | U/A/C/E | see F-16 FR-21, F-17 contracts | — | — | D3 |

### F-15 Monthly reports (Issue #70)

Test design before implementation. RED targets: TEST-113 – TEST-119 must fail on the pre-change code because the report does not exist.

Results (2026-11-29): RED on `bcd2957` plus the new test files, 14 tests failed on assertions (`tdd-f15-red.txt`). GREEN on `e18a35e`, 14 passed (`tdd-f15-green.txt`). Full run on `e18a35e`: server 229, client 31, end-to-end 9 passed, 0 failed, 0 skipped (`tdd-f15-full.txt`). No new end-to-end test; AC-85 is covered by TEST-119.

| Test | AC | Lvl | Precondition / input | Action | Expected result | File |
|---|---|---|---|---|---|---|
| TEST-113 | AC-82, BR-08 | U | 2025 data in January and November; a transfer, a loan repayment, four expense categories with a tie | `monthlyReport()` | 12 months; each month equals `buildSummary()` for its range; transfers and repayments not counted; empty months 0; top three by amount then name; total = sum of months | server/tests/unit/report.test.ts |
| TEST-114 | AC-83, AC-84 | U | transactions on 31 Jan, 1 Feb, 29 Feb 2024, 31 Dec 2023 and 1 Jan 2025; years 1999 – next year, malformed values, Bangkok New Year instant | `monthlyReport()`, `parseReportYear()` | each date counts in its calendar month only, other years excluded; 2000 and this year accepted, all others null; the year turns at 17:00 UTC on 31 Dec | report.test.ts |
| TEST-115 | AC-82, AC-83 | A | A's receipts and payments in 2025, including 31 Jan, 1 Feb and both neighbouring years | GET /api/reports/monthly?year=2025 | 200; every month equals GET /api/summary for that range; total = sum; empty year all 0 | server/tests/api/reports.api.test.ts |
| TEST-116 | AC-82, BR-13 | A | one saved payment in March 2025 | PUT it to April with a new amount, then DELETE it | the report moves the amount to April, then shows 0 | reports.api.test.ts |
| TEST-117 | AC-84 | A | A signed in | missing, empty, 1999, next year, `abc`, `2025.0`, `25`, repeated `year` | 400 `VALIDATION_FAILED` with `fields.year`; 2000 and this year 200 | reports.api.test.ts |
| TEST-118 | AC-84, BR-20, BR-21 | A | anonymous; ADMIN; users A and B with 2025 data | GET the report (also with a bad year and `userId` of B) | 401; 403 before validation; A's figures and categories never include B's | reports.api.test.ts |
| TEST-119 | AC-82, AC-85 | C | fetch mocked | open **Reports**, change the year, press a month name; open as ADMIN; server error | 12 month rows and a total, 0.00 for empty months, negative net marked, bars scaled; History opens with that month's from/to (29 Feb 2024); ADMIN sees "not available"; error shown | client/tests/Reports.test.tsx |


| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-26 | Test design before implementation of FR-22. |
| 1.1 | 2026-11-26 | Added TEST-100 (E2E) after implementation. |
| 1.2 | 2026-11-29 | F-15 test design TEST-113 – TEST-119 (#70), before implementation; after implementation, results added and the planned row limited to the remaining criteria. |
