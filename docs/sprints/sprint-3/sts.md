# Sprint 3 — Software Test Specification (progress)

Version 1.6 (2026-12-12). Levels as in Sprint 2. Implemented in D2: F-16 FR-22. Final: DEF-02 (#63), F-16 FR-21 (#69).

| Test | AC | Lvl | Precondition / input | Action | Expected result | File |
|---|---|---|---|---|---|---|
| TEST-94 | AC-78 | U | current "Old-Pass-2026!", new of 11/12/128/129 chars, new = current | `checkNewPassword()` | 11, 129, same → field error; 12, 128 ok | server/tests/unit/password-policy.test.ts |
| TEST-95 | AC-76 | A | A signed in with agents 1 and 2 | PUT /api/auth/password from agent 1 | 200; login with new ok, old 401; agent 1 /me 200; agent 2 /me 401 | server/tests/api/password.api.test.ts |
| TEST-96 | AC-77, AC-78 | A | A signed in | wrong current; 11-char new; new = current | 400 with the field; hash unchanged; agent 2 still signed in | password.api.test.ts |
| TEST-97 | AC-79 | A | anonymous; ADMIN signed in, user B | anonymous PUT; ADMIN changes own password | 401; ADMIN's hash changes, B's hash unchanged | password.api.test.ts |
| TEST-98 | AC-80 | C | fetch mocked | type mismatching confirm; submit; server 400 field; success | "Passwords do not match." and button disabled; field error shown; success message | client/tests/ChangePassword.test.tsx |
| TEST-100 | AC-76, AC-80 | E | bob signed in through the UI | Change password page → sign out → old password via API, new password via UI | success message; old 401; new signs in | e2e/sprint3-demo.spec.ts |
| (planned) | AC-81-AC-89 | U/A/C/E | see F-15, F-16 FR-21, F-17 contracts | - | - | D3 |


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

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-26 | Test design before implementation of FR-22. |
| 1.1 | 2026-11-26 | Added TEST-100 (E2E) after implementation. |
| 1.2 (#63) | 2026-11-29 | Added DEF-02 TEST-123 and TEST-124 component test design. |
| 1.2 (#69) | 2026-11-29 | Added TEST-107 – TEST-112 (F-16 FR-21, Issue #69) before implementation. |
| 1.6 | 2026-12-12 | Staging integration of the parallel Final branches; each branch's own version rows are kept and labelled with its Issue. |
