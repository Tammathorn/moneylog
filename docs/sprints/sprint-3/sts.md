# Sprint 3 — Software Test Specification (progress)

Version 1.5 (2026-11-29). Levels as in Sprint 2. Implemented in D2: F-16 FR-22.

| Test | AC | Lvl | Precondition / input | Action | Expected result | File |
|---|---|---|---|---|---|---|
| TEST-94 | AC-78 | U | current "Old-Pass-2026!", new of 11/12/128/129 chars, new = current | `checkNewPassword()` | 11, 129, same → field error; 12, 128 ok | server/tests/unit/password-policy.test.ts |
| TEST-95 | AC-76 | A | A signed in with agents 1 and 2 | PUT /api/auth/password from agent 1 | 200; login with new ok, old 401; agent 1 /me 200; agent 2 /me 401 | server/tests/api/password.api.test.ts |
| TEST-96 | AC-77, AC-78 | A | A signed in | wrong current; 11-char new; new = current | 400 with the field; hash unchanged; agent 2 still signed in | password.api.test.ts |
| TEST-97 | AC-79 | A | anonymous; ADMIN signed in, user B | anonymous PUT; ADMIN changes own password | 401; ADMIN's hash changes, B's hash unchanged | password.api.test.ts |
| TEST-98 | AC-80 | C | fetch mocked | type mismatching confirm; submit; server 400 field; success | "Passwords do not match." and button disabled; field error shown; success message | client/tests/ChangePassword.test.tsx |
| TEST-100 | AC-76, AC-80 | E | bob signed in through the UI | Change password page → sign out → old password via API, new password via UI | success message; old 401; new signs in | e2e/sprint3-demo.spec.ts |
| (planned) | AC-81–AC-89 | U/A/C/E | see F-15, F-16 FR-21, F-17 contracts | — | — | D3 |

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


| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-26 | Test design before implementation of FR-22. |
| 1.1 | 2026-11-26 | Added TEST-100 (E2E) after implementation. |
| 1.2 | 2026-11-29 | NFR-11 test design TEST-127 – TEST-129 (#73), before the checks. |
| 1.3 | 2026-11-29 | TEST-128 extended with the favourite-star contrast check (N-5), before the style fixes. |
| 1.4 | 2026-11-29 | TEST-128 star-contrast check extended to the selected state (N-5), before the colour fix. |
| 1.5 | 2026-11-29 | Note on 1.4: The selected-state criterion (N-5) and its TEST-128 extension were added in commit `33cfbc8` together with the RED record; the test design for this extension was not committed separately, and the RED run was made before that commit. The failing run is preserved in `tdd-nfr11-red-star-selected.txt`. |
