# Sprint 3 — Software Test Specification (progress)

Version 1.7 (2026-12-12). Levels as in Sprint 2. Implemented in D2: F-16 FR-22. Final: DEF-02 (#63), F-16 FR-21 (#69), F-17 NFR-12 (#71), F-15 (#70), NFR-10 (#72), NFR-11 (#73), NFR-11 follow-up (#73).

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


### DEF-02 (Issue #63)

| Test | AC | Lvl | Precondition / input | Action | Expected result | File |
|---|---|---|---|---|---|---|
| TEST-123 | DEF-02 | C | unused account named Temp | Inspect Delete label; click Delete; cancel confirmation | Visible label; accessible name `Delete Temp`; confirmation names Temp; no DELETE request after Cancel | client/tests/Accounts.test.tsx |
| TEST-124 | DEF-02 | C | unused account named Temp; confirmation open | Confirm Delete | DELETE request sent; Temp disappears from Accounts | client/tests/Accounts.test.tsx |

### F-16 FR-21 Create user with a temporary password (Issue #69)

Contract `F-16-credentials.md` v1.1, AC-81. Test design written before the implementation.

| Test | AC | Lvl | Precondition / input | Action | Expected result | File |
|---|---|---|---|---|---|---|
| TEST-107 | AC-81 | U | 200 generated passwords; inputs with bad e-mail, blank/101-char name, role ADMIN, mixed-case e-mail | `generateTemporaryPassword()`, `checkNewUser()` | each password 16 chars from the unambiguous alphabet, accepted by `checkNewPassword()`, all 200 different; each bad input → its field error; e-mail trimmed and lower-cased, role USER | server/tests/unit/new-user.test.ts |
| TEST-108 | AC-81 | A | signed-in ADMIN | POST /api/admin/users `{ email, displayName, role: "USER" }`; GET /api/admin/users; sign in with the returned password | 201 `{ user (6 identity keys), temporaryPassword (16 chars) }`, `Cache-Control: no-store`; DB row has a scrypt hash that is not the password and verifies it, `mustChangePassword` true; the list never contains the password; sign-in 200 | server/tests/api/admin-create-user.api.test.ts |
| TEST-109 | AC-81 | A | signed-in ADMIN; an existing user's e-mail in upper case | POST with bad e-mail, blank name, role ADMIN, empty body; POST with the taken e-mail | 400 `VALIDATION_FAILED` with `fields.email` / `displayName` / `role`; 409 `EMAIL_TAKEN`; user count unchanged | admin-create-user.api.test.ts |
| TEST-110 | AC-81, BR-20 | A | anonymous; signed-in USER | POST /api/admin/users | 401 `AUTH_REQUIRED`; 403 `FORBIDDEN_ROLE`; no user created | admin-create-user.api.test.ts |
| TEST-111 | AC-81 | A | user created by the admin, signed in with the temporary password; a normal user | /me; GET accounts, transactions, summary, loans; POST transaction; PUT /api/auth/password; repeat | before: /me 200 with `user.mustChangePassword: true`, every financial route 403 `PASSWORD_CHANGE_REQUIRED`; change 200; after: flag false in DB, absent in /me, routes 200; normal user's /me has no flag | admin-create-user.api.test.ts |
| TEST-112 | AC-81 | C | fetch mocked | admin: New user → fill form → Create → Done; flagged user opens `/` | POST body `{ email, displayName, role: "USER" }`; password shown once with a warning, row added; after Done it is gone. Flagged user is sent to Change password with a notice; after a successful change the notice goes and Overview opens | client/tests/AdminUsers.test.tsx, client/tests/ForcedPasswordChange.test.tsx |

### F-17 NFR-12 Sign-in rate limit (Issue #71)

Contract `F-17-hardening.md` v1.1, AC-86. Test design written before the implementation. Time is
controlled by an injected clock (unit) or a faked `Date` (API); no real waiting.

| Test | AC | Lvl | Precondition / input | Action | Expected result | File |
|---|---|---|---|---|---|---|
| TEST-120 | AC-86 | U | limiter 10 per 15 min, injected clock | 11 `hit()` on one key; advance the clock; other key; many expired keys | hits 1–10 allowed, 11th refused with `retryAfterSeconds` 900 (or the time until the oldest hit leaves the window); a refused hit is not recorded; the oldest hit leaves after 15 min and one more is allowed; another key is independent; expired keys are removed | server/tests/unit/rate-limit.test.ts |
| TEST-121 | AC-86 | A | a fresh user; faked `Date` | 10 wrong-password logins (e-mail in mixed case); 11th with the right password; another user; clock + 15 min | 10 × 401; 11th 429 `TOO_MANY_ATTEMPTS` with the contract message, `Retry-After` 1–900 s and no session cookie; the other user signs in (200); after the window the right password signs in (200) | server/tests/api/login-rate-limit.api.test.ts |
| TEST-122 | AC-86, BR-24 | A | a fresh user; an unknown e-mail; faked `Date` | 10 successful logins then an 11th; 10 logins to the unknown e-mail then an 11th; 15 bodies without a password then a valid login | successes count: 11th → 429; the unknown e-mail gets the same 429 body as the known one (no account enumeration); 400 shape errors are not counted (valid login → 200) | login-rate-limit.api.test.ts |
| TEST-130 | AC-86, BR-24 | C | fetch mocked: login answers 429 `TOO_MANY_ATTEMPTS` | sign in as a known e-mail, then as an unknown e-mail | the alert shows the server's text "Too many sign-in attempts. Please try again later." (not the generic error), the same for both e-mails, without the e-mail or any hint that the account exists; the form stays | client/tests/LoginRateLimit.test.tsx |

### NFR-10 (Issue #72)

| Test | AC | Lvl | Precondition / input | Action | Expected result | File |
|---|---|---|---|---|---|---|
| TEST-125 | AC-87 | M | isolated local/test database; synthetic `@moneylog.test` user from environment | Run performance-data generator | Exactly 2,000 synthetic transactions for one user; prints database version; remote/non-test targets refused | server/scripts/seed-perf.ts |
| TEST-126 | AC-87 | M | local API with TEST-125 data; synthetic login values in environment | Sign in; issue 50 `GET /api/summary` and 50 `GET /api/transactions` requests | Prints count, p50, p95 and max per endpoint; PASS only when each p95 is < 500 ms; measurement, not TDD | scripts/perf_smoke.py |

### NFR-11 (Issue #73)

Test design before any user-interface change. Measurement rules N-1 – N-4 are in `F-17-hardening.md`. The checks are written to fail on every page that does not meet NFR-11.

RED (2026-11-29, `68c240d`, `tdd-nfr11-red.txt`): 38 passed, 3 failed (TEST-127 on three pages at 390 px). TEST-128 and TEST-129 passed on the unchanged user interface. The star-contrast check added to TEST-128 failed at 2.50:1 (`tdd-nfr11-red-star.txt`).
GREEN (2026-11-29, `a123373`): 42 passed (`tdd-nfr11-green.txt`). Full run: server 219, client 27, end-to-end 51 passed, 0 failed, 0 skipped (`tdd-nfr11-full.txt`).
Selected star (2026-11-29): RED on `33cfbc8`'s check, 2.49:1 (`tdd-nfr11-red-star-selected.txt`); GREEN with the colour fix, selected 3.82:1 and unselected 3.66:1; client 27 and end-to-end 51 passed, 0 failed, 0 skipped (`tdd-nfr11-green-star.txt`).
Still to add: Reports, the new Administrator user form and the account delete confirmation, once they are on `staging`.

| Test | AC | Lvl | Precondition / input | Action | Expected result | File |
|---|---|---|---|---|---|---|
| TEST-127 | AC-88, NFR-11 | E | seeded users; bob with income, a split card purchase, a loan and a borrowing (removed afterwards) | open every page of N-1 at 390, 834 and 1280 px | no sideways page scroll (a wide table may scroll inside its own card, N-2); every key control visible inside the width | e2e/nfr11.spec.ts |
| TEST-128 | AC-88, NFR-11 | E | as TEST-127 | run axe (WCAG 2.0/2.1 A, AA) on every page at the three widths | no serious or critical finding. Added after the first run (N-5, manual finding): the favourite star on History has at least 3:1 contrast, unselected and (version 1.4) selected, at rest, hovered and focused | e2e/nfr11.spec.ts |
| TEST-129 | AC-88, NFR-11 | E | as TEST-127; a temporary account for the journey (removed afterwards) | Tab through every page; do the main journey with the keyboard only at 390 and 1280 px | every control receives focus; the journey completes | e2e/nfr11.spec.ts |


### NFR-11 follow-up (Issue #73)

Test design before any run. #79 closed NFR-11 for the pages that existed when it was written. The Final branches added more screens; the checks below cover them with the same rules (N-1 � N-4 in `F-17-hardening.md`: widths 390, 834 and 1280 px; axe with WCAG 2.0/2.1 A and AA; serious and critical findings fail). The screens are added to `e2e/nfr11.spec.ts` next to the existing ones; no existing check changes. NFR-11 is not claimed for these screens until these checks pass (see Results).

Results (2026-12-12): the 10 new checks (five screens, two checks each) passed on the unchanged user interface on the first complete run (`tdd-nfr11-followup-run.txt`; the first attempt of all had failed on one wrong locator in the new Delete-confirmation check itself, kept as `tdd-nfr11-followup-run1-locator.txt`). CI then failed TEST-132 (temporary-password panel) at 390 px: with the Linux font the new user's e-mail made the page 2 px too wide. The check was tightened to use a long but valid e-mail address, which fails everywhere (RED: page 667 px wide in 390 px, `tdd-nfr11-followup-red.txt`); one style rule (`.success { overflow-wrap: anywhere }` in `client/src/styles.css`) fixed it (GREEN: 10 passed, `tdd-nfr11-followup-green.txt`). Full run on the final commit: server 252, client 38, end-to-end 61 passed, 0 failed, 0 skipped (`tdd-nfr11-followup-full.txt`). At 390 px the monthly report table scrolls inside its card (N-2 allows this). No serious or critical axe finding on any of the five screens at the three widths.

| Test | AC | Lvl | Precondition / input | Action | Expected result | File |
|---|---|---|---|---|---|---|
| TEST-131 | AC-88, NFR-11 | E | bob with the data of TEST-127 (income, split card purchase, loan) | open Reports (F-15) at 390, 834 and 1280 px; run axe on each | no sideways page scroll (the monthly table may scroll inside its card, N-2); the Year selector, the main navigation and the first month link inside the width; no serious or critical axe finding | e2e/nfr11.spec.ts |
| TEST-132 | AC-88, NFR-11 | E | the Administrator; a newly created user with a long but valid e-mail address and a temporary password (F-16 FR-21, AC-81) | open three screens at the three widths and run axe on each: the "New user" form on Users; the one-time temporary-password panel shown after Create; the notice "You must change your temporary password before you continue." on the change-password page, signed in as the new user | as TEST-131 for each screen: no sideways page scroll; every field and button (E-mail, Display name, Create, Cancel; the password and Done; the three password fields and Change password) inside the width; no serious or critical axe finding | e2e/nfr11.spec.ts |
| TEST-133 | AC-88, NFR-11 | E | bob with one account that is not used by any transaction (removed afterwards) | on Accounts press Delete for that account (DEF-02) at the three widths; run axe on the open confirmation | as TEST-131: no sideways page scroll; the confirmation's Delete and Cancel buttons inside the width; no serious or critical axe finding | e2e/nfr11.spec.ts |

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-26 | Test design before implementation of FR-22. |
| 1.1 | 2026-11-26 | Added TEST-100 (E2E) after implementation. |
| 1.2 (#63) | 2026-11-29 | Added DEF-02 TEST-123 and TEST-124 component test design. |
| 1.2 (#69) | 2026-11-29 | Added TEST-107 – TEST-112 (F-16 FR-21, Issue #69) before implementation. |
| 1.2 (#70) | 2026-11-29 | F-15 test design TEST-113 – TEST-119 (#70), before implementation. |
| 1.2 (#72) | 2026-11-29 | Added NFR-10 TEST-125 and TEST-126 measurement design. |
| 1.2 (#73) | 2026-11-29 | NFR-11 test design TEST-127 – TEST-129 (#73), before the checks. |
| 1.3 (#71) | 2026-11-29 | Added TEST-120 – TEST-122 (F-17 NFR-12, Issue #71) before implementation. |
| 1.3 (#73) | 2026-11-29 | TEST-128 extended with the favourite-star contrast check (N-5), before the style fixes. |
| 1.4 (#71) | 2026-11-29 | Added TEST-130 (sign-in page shows the 429 message, NFR-12, Issue #71) before implementation. |
| 1.4 (#73) | 2026-11-29 | TEST-128 star-contrast check extended to the selected state (N-5), before the colour fix. |
| 1.5 (#73) | 2026-11-29 | Note on 1.4: The selected-state criterion (N-5) and its TEST-128 extension were added in commit `33cfbc8` together with the RED record; the test design for this extension was not committed separately, and the RED run was made before that commit. The failing run is preserved in `tdd-nfr11-red-star-selected.txt`. |
| 1.6 | 2026-12-12 | Staging integration of the parallel Final branches; each branch's own version rows are kept and labelled with its Issue. |
| 1.7 | 2026-12-12 | NFR-11 follow-up test design TEST-131 � TEST-133 (#73): Reports, Administrator new-user form and temporary-password panel, forced change-password notice, account delete confirmation. |
