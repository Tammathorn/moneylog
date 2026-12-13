# F-17 Product hardening

Contract version 1.7 (2026-12-12; staging integration of NFR-12 #71, NFR-10 #72 and NFR-11 #73) · Planned for Deliverable 3 · NFR-10, NFR-11, NFR-12
Status: **NFR-12 implemented and tested (Final, Issue #71, branch `final/71-nfr12`)**: AC-86 by TEST-120 – TEST-122 and TEST-130 (sign-in page message), evidence `tdd-nfr12-red.txt`, `tdd-nfr12-green.txt`. NFR-10: measured locally, Cloud Run run pending (Final, Issue #72, branch `final/72-nfr10`; see "NFR-10 status"). NFR-11: met on all pages, including the Final screens (PR #82; TEST-131–133; see final status below).

| Requirement | Design | Acceptance criterion (planned) | Verification |
|---|---|---|---|
| NFR-12 sign-in rate limit | In-memory sliding window keyed by lower-cased e-mail in `POST /api/auth/login`: 10 attempts per 15 minutes, then 429 `TOO_MANY_ATTEMPTS` with `Retry-After`; a successful sign-in does not reset the window (so it cannot be used to probe). Cloud Run max instances 2 → documented limit per instance. | AC-86: the 11th attempt within 15 min → 429 even with the right password; after the window, sign-in works; another e-mail is unaffected. | API test with a fake clock |
| NFR-10 performance | Seed script with 2,000 transactions for one user; `deploy/perf_smoke.py` sends 50 requests each to `/api/summary` and `/api/transactions` and reports p95. Index (userId, date) exists. | AC-87: p95 < 500 ms on the reference laptop and recorded for Cloud Run. | Script output in test results |
| NFR-11 responsive and accessible | Playwright screenshots of every page at 390, 834 and 1280 px; axe-core check for contrast and labels; keyboard-only run of the journey. | AC-88: no horizontal scroll at 390 px, no axe "serious" violations, journey completes by keyboard. | E2E + checklist |
| Regression | All Sprint 1–3 tests in CI on every PR and release. | AC-89: release commit green. | CI |

### NFR-10 status (Issue #72)

Local reference-laptop measurement (2026-11-29): 50 requests each; `/api/summary` p95 62.33 ms and `/api/transactions` p95 38.60 ms, both below the 500 ms target. Full machine and PostgreSQL versions are in `docs/sprints/sprint-3/nfr10-local.txt`. The scripts are `server/scripts/seed-perf.ts` (local/test data only) and `scripts/perf_smoke.py`.

After the final Cloud Run deployment, run the smoke script against the approved synthetic account with 2,000 test transactions (set `PERF_BASE_URL` to the Cloud Run URL and set `PERF_EMAIL` and `PERF_PASSWORD` in the shell first; never run the generator remotely):

```powershell
$env:PERF_BASE_URL = "https://<Cloud Run service>.run.app"
python scripts/perf_smoke.py --allow-cloud-run
```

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

**NFR-11 status after Final follow-up (2026-12-12): met for all pages.** TEST-131 covers Reports; TEST-132 covers the Admin new-user form, temporary-password panel and forced-change notice; TEST-133 covers account Delete confirmation. The follow-up checks cover responsive widths and axe findings; evidence is `tdd-nfr11-followup-green.txt` and `tdd-nfr11-followup-full.txt` (PR #82, CI green, merged to staging `e504098`).

## NFR-12 rules (clarified in v1.1, Issue #71)

Order in `POST /api/auth/login`:

1. Shape check (400 `VALIDATION_FAILED`, unchanged). A 400 is **not** counted: it never checks a password.
2. **Limit check** on the key = the trimmed, lower-cased e-mail. If the key already has 10 attempts
   in the last 15 minutes → 429 `TOO_MANY_ATTEMPTS` "Too many sign-in attempts. Please try again later.",
   header `Retry-After` = whole seconds until the oldest of those attempts leaves the window (1–900).
   No password is verified, no session is created. The refused attempt is **not** recorded, so the
   limit is exactly 10 per sliding 15 minutes and sign-in works again once the window has moved on.
3. The attempt is recorded, then the existing sign-in runs unchanged (BR-23, BR-24, constant-work
   `verifyPassword`). Successful attempts count too and do not reset the window.

- **Key: e-mail only, no client IP.** This is what NFR-12 and the contract say ("10 per e-mail"). It
  stops password guessing against one account from any number of addresses, and needs no
  `trust proxy` setting (`app.ts` unchanged). On Cloud Run the client IP would come from
  `X-Forwarded-For`, which needs careful proxy configuration to be trusted.
- **No account enumeration (BR-24, UAT-07):** the key does not depend on whether the account exists.
  An unknown e-mail is limited the same way and gets the same 429 body.
- **Store:** in memory, one `Map` per server process. Expired keys are removed when the map passes
  1,000 keys. The count resets when an instance restarts.
- **Known limits (accepted):** with Cloud Run max instances 2 the real limit is up to 10 per instance
  (≤ 20 per 15 minutes). Someone who knows a user's e-mail can block that user's sign-in for up to
  15 minutes (the cost of a per-e-mail limit). Spraying one password over many e-mails is not limited
  per IP. A shared store (for example a database table) would remove the per-instance gap; it is
  outside this contract.
- **Sign-in page (v1.3):** for a 429 the page shows the server's message "Too many sign-in attempts.
  Please try again later." in the error alert, exactly as it does for 401. The text is the same for
  every e-mail, so it reveals nothing about the account (BR-24). Verified by TEST-130.

## Version history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-26 | First contract (planned for D3). |
| 1.1 (#71) | 2026-11-29 | NFR-12 clarified before implementation (Issue #71): order of checks, key = e-mail only (why), 400 and refused attempts not counted, message text, `Retry-After` value, memory store and known limits. |
| 1.2 (#71) | 2026-11-29 | NFR-12 implemented (Issue #71); status line added. No rule changed. |
| 1.3 (#71) | 2026-11-29 | PM decision: the sign-in page shows the server's 429 message instead of the generic error (was "page unchanged" in v1.1). TEST-130 added. |
| 1.4 (#72) | 2026-11-29 | NFR-10 status added (Issue #72): the local reference-laptop measurement and how to run the smoke script against Cloud Run. No rule changed. |
| 1.4 (#73) | 2026-11-29 | The selected-state criterion (N-5) and its TEST-128 extension were added in commit `33cfbc8` together with the RED record; the test design for this extension was not committed separately, and the RED run was made before that commit. The failing run is preserved in `tdd-nfr11-red-star-selected.txt`. |
| 1.5 | 2026-12-12 | Staging integration of the parallel Final branches; each branch's own version rows are kept and labelled with its Issue. |
| 1.6 | 2026-12-12 | NFR-11 follow-up: Final screens checked, PR #82. |
| 1.7 | 2026-12-12 | NFR-11 status confirmed met for all pages after PR #82 merged to staging `e504098`; earlier status entries preserved as history. |
