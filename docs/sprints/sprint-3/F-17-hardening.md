# F-17 Product hardening

Contract version 1.4 (2026-11-29; NFR-11 measurement added) · Planned for Deliverable 3 · NFR-10, NFR-11, NFR-12

| Requirement | Design | Acceptance criterion (planned) | Verification |
|---|---|---|---|
| NFR-12 sign-in rate limit | In-memory sliding window keyed by lower-cased e-mail in `POST /api/auth/login`: 10 attempts per 15 minutes, then 429 `TOO_MANY_ATTEMPTS` with `Retry-After`; a successful sign-in does not reset the window (so it cannot be used to probe). Cloud Run max instances 2 → documented limit per instance. | AC-86: the 11th attempt within 15 min → 429 even with the right password; after the window, sign-in works; another e-mail is unaffected. | API test with a fake clock |
| NFR-10 performance | Seed script with 2,000 transactions for one user; `deploy/perf_smoke.py` sends 50 requests each to `/api/summary` and `/api/transactions` and reports p95. Index (userId, date) exists. | AC-87: p95 < 500 ms on the reference laptop and recorded for Cloud Run. | Script output in test results |
| NFR-11 responsive and accessible | Playwright screenshots of every page at 390, 834 and 1280 px; axe-core check for contrast and labels; keyboard-only run of the journey. | AC-88: no horizontal scroll at 390 px, no axe "serious" violations, journey completes by keyboard. | E2E + checklist |
| Regression | All Sprint 1–3 tests in CI on every PR and release. | AC-89: release commit green. | CI |

## NFR-11 measurement (version 1.1, 2026-11-29, before the checks were written, Issue #73)

These fix how AC-88 and the SRS target of NFR-11 are measured. The criteria are unchanged.

| # | Topic | Measurement |
|---|---|---|
| N-1 | Pages | Sign in, Overview, Accounts (also with the new-account and opening-balance forms open), New transaction (two lines), Transaction saved, History, Transaction detail (also with delete confirmation), Edit transaction, Loans, Change password, Users (Administrator). Pages that reach `staging` later are added before the fixes are verified. |
| N-2 | Widths | 390, 834 and 1280 px (SRS NFR-11). The page itself must not scroll sideways at any of them (AC-88 names 390 px). A wide data table may scroll inside its own card (Issue #60). Each key control of the page must be visible inside the screen width after scrolling to it. |
| N-3 | axe | axe-core rules tagged WCAG 2.0 and 2.1, levels A and AA (includes text contrast 4.5:1). A finding of impact **serious** or **critical** fails; lower impacts are listed in the output. |
| N-4 | Keyboard | Every visible, enabled control of each page receives focus with the Tab key, and the main journey (sign in, create an account, set its opening balance, record a split payment, view it, delete it, sign out) completes with the keyboard only, at 390 and 1280 px. |
| N-5 | Non-text contrast (version 1.2; selected state added in 1.3) | Found by manual inspection after the first run, not by axe: the favourite star is a control icon and needs 3:1 against its background, unselected (1.2) and selected (1.3), at rest, hovered and focused, (WCAG 2.1, 1.4.11). Checked by computing the colour ratio in the browser. |

**NFR-11 status (2026-11-29):** checks written (`e2e/nfr11.spec.ts`), not yet met. First run on the unchanged user interface (`68c240d`, `tdd-nfr11-red.txt`): 38 passed, 3 failed — sideways page scroll at 390 px on Accounts with the forms open, Loans and Users. No serious or critical axe finding and no keyboard finding on the pages of N-1. New development dependency, tests only: `@axe-core/playwright` 4.12.1 (root `package.json`).

**NFR-11 status after the style fix (`a123373`, 2026-11-29):** the checks pass on the pages of N-1 (42 passed, `tdd-nfr11-green.txt`). At 390 px the tables on Accounts, Loans and Users scroll inside their cards (N-2); the unselected favourite star is 3.6:1. Not yet verified: Reports, the new Administrator user form and the account delete confirmation (after they reach `staging`). NFR-11 is not closed until then.

**Selected favourite star (2026-11-29):** `#d29b00` (2.49:1) changed to `#a87b00` (3.82:1 on white, also hovered and focused); the unselected star stays 3.66:1. Client 27 and end-to-end 51 passed (`tdd-nfr11-green-star.txt`). The open pages listed above are still to be verified.

## Version history

| Version | Date | Change |
|---|---|---|
| 1.4 | 2026-11-29 | The selected-state criterion (N-5) and its TEST-128 extension were added in commit `33cfbc8` together with the RED record; the test design for this extension was not committed separately, and the RED run was made before that commit. The failing run is preserved in `tdd-nfr11-red-star-selected.txt`. |
