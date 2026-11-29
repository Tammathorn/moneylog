# F-16 Account credentials administration

Contract version 1.2 (2026-11-29) · Issue #44 (FR-22), Issue #69 (FR-21) · Branches `feature/44-sprint-3`, `final/69-fr21`
Status: **FR-22 change own password implemented in Sprint 3 progress (D2)**; **FR-21 create user implemented and tested (Final, Issue #69)** — evidence `tdd-fr21-red.txt`, `tdd-fr21-green.txt`.

## 1. Purpose and linked requirements

Users must be able to change their own password, and an administrator must be able to add
a user with a temporary password that has to be changed at first sign-in.
FR-21, FR-22, NFR-02 (scrypt), BR-23 (disabled users), BR-24 (no account enumeration).

## 2. Behaviour and workflow

**FR-22 Change own password (implemented).** Any signed-in user (User or Administrator)
opens **Change password** from the top bar, enters the current password, a new password and
the new password again, and presses **Change password**. On success the page says "Your
password was changed. Other devices were signed out."; this session stays signed in, every
other session of the same user is ended.

**FR-21 Create user (Final, Issue #69).** On **Users** the administrator presses **New user**,
enters e-mail and display name (the role is always User — see §2a); the system generates a
16-character temporary password, shows it **once**, and sets `mustChangePassword`. At the next
sign-in that user can only open Change password until the password is changed.

## 2a. Rules (FR-21, clarified in v1.1)

| Step | Check | Failure |
|---|---|---|
| 1 | Signed in | 401 `AUTH_REQUIRED` |
| 2 | Caller is an Administrator | 403 `FORBIDDEN_ROLE` |
| 3 | `email` is a string; trimmed and lower-cased it has the shape `x@y.z`, max 254 characters | 400 `VALIDATION_FAILED`, `fields.email` "Enter a valid e-mail address." |
| 3 | `displayName` is a string of 1–100 characters after trimming | 400, `fields.displayName` "Enter a name of 1 to 100 characters." |
| 3 | `role` is absent or `"USER"` | 400, `fields.role` "New accounts are created with the User role." |
| 4 | No user has the same e-mail (compared lower-cased; e-mails are always stored lower-cased) | 409 `EMAIL_TAKEN` "A user with this e-mail already exists." |
| 5 | Generate the temporary password, store only `hashPassword(temp)` with `mustChangePassword = true`, `isActive = true` | — |

All field checks of step 3 are reported together; they are the pure function `checkNewUser()`
in `server/src/domain/new-user.ts`.

- **Temporary password:** 16 characters drawn with `crypto.randomInt` (uniform) from 56
  unambiguous characters (A–Z, a–z, 2–9 without `I O l o 0 1`), about 93 bits; it satisfies
  `checkNewPassword()`. It is returned **only** in the 201 response (sent with
  `Cache-Control: no-store`), never stored in clear, never logged, never in the user list.
- **Role:** only User accounts are created here. Administrators come from the seed; a forced
  change for an Administrator is therefore not needed (smallest secure option).
- **Forced change:** while `mustChangePassword` is true, every financial route and every admin
  route answers 403 `PASSWORD_CHANGE_REQUIRED` "Change your temporary password to continue."
  (checked after the role check, so an Administrator on a financial route still gets
  `FORBIDDEN_ROLE`). Only `GET /api/auth/me`, `POST /api/auth/logout` and
  `PUT /api/auth/password` work. A successful `PUT /api/auth/password` (FR-22 rules, the
  temporary password is the current one) clears the flag in the same database transaction.
- **Flag in the identity:** `GET /api/auth/me` and `POST /api/auth/login` return
  `user.mustChangePassword: true` only while the change is required; the key is absent
  otherwise, so the identity of every other user is unchanged (AC-03 shape).
- The new user starts with no accounts ("No accounts yet."), like any real user.
- The admin user list (AC-38) keeps exactly its 6 identity keys.

## 3. Rules (FR-22, order of checks)

| Step | Check | Failure |
|---|---|---|
| 1 | Signed in | 401 `AUTH_REQUIRED` |
| 2 | `currentPassword`, `newPassword` are strings; new password 12–128 characters | 400 `VALIDATION_FAILED`, `fields.newPassword` "Use 12 to 128 characters." |
| 3 | New password differs from the current one | 400, `fields.newPassword` "Choose a password different from the current one." |
| 4 | `currentPassword` matches the stored hash (verified with scrypt, constant work) | 400, `fields.currentPassword` "The current password is not correct." — nothing changes |
| 5 | Store `hashPassword(newPassword)`; delete all the user's **other** sessions | — |

The length/difference rule is the pure function `checkNewPassword()` in
`server/src/domain/password-policy.ts`.

## 4. Permissions

Only for the signed-in user's own account; there is no user id in the request, so nobody can
change another user's password through this route. Both roles may use it.

## 5. API

| Method and path | Body | Success | Errors |
|---|---|---|---|
| `PUT /api/auth/password` | `{ "currentPassword": "…", "newPassword": "…" }` | 200 `{ "ok": true }` | 400, 401 |
| `POST /api/admin/users` | `{ email, displayName, role? }` (role `"USER"` only) | 201 `{ user, temporaryPassword }` (`user` = the 6 admin-list keys) | 400, 401, 403, 409 `EMAIL_TAKEN` |
| any financial or admin route while `mustChangePassword` | — | — | 403 `PASSWORD_CHANGE_REQUIRED` |

## 6. UI

`/account/password` page with three password inputs (autocomplete `current-password` /
`new-password`), live "Passwords do not match." check, server field errors under each input,
success message. Link **Change password** in the top bar for both roles.

FR-21: **Users** page button **New user** opens a form (E-mail, Display name, Create, Cancel;
server field errors under each input). After 201 the page shows the e-mail and the temporary
password in a box with "Copy this password now. It will not be shown again." and a **Done**
button; Done removes it from the page for good, and the new row is in the table. A signed-in
user whose identity has `mustChangePassword` is sent to `/account/password` from every page,
which shows "You must change your temporary password before you continue."; after a
successful change the user can use the app normally.

## 7. Data

FR-22: no migration (updates `User.passwordHash`, deletes `Session` rows).
FR-21: migration adds `User.mustChangePassword BOOLEAN NOT NULL DEFAULT false` (existing rows
get false, so nothing changes for them).

## 8. Acceptance criteria

| AC | Given / When / Then | Status |
|---|---|---|
| AC-76 | Given A is signed in on two browsers, when A changes the password with the right current password, then 200; A can sign in with the new password and not with the old one; the current session still works; the other browser's session gets 401. | Implemented |
| AC-77 | A wrong current password → 400 `fields.currentPassword`, the stored hash is unchanged and no session is ended. | Implemented |
| AC-78 | A new password of 11 or 129 characters, or equal to the current one → 400 `fields.newPassword`; 12 and 128 characters are accepted. | Implemented |
| AC-79 | Anonymous → 401; the route changes only the caller's own password (an Administrator changing their password does not affect any user). | Implemented |
| AC-80 | The page checks that both new-password fields match before sending, shows server field errors, and shows the success message. | Implemented |
| AC-81 | (FR-21) An administrator creates a user; the temporary password is shown once; the new user must change it before any other page works. | Implemented (TEST-107 – TEST-112) |

## 9. Test considerations

TEST-94 (unit `password-policy.test.ts`), TEST-95 – TEST-97 (API `password.api.test.ts`),
TEST-98 (UI `ChangePassword.test.tsx`). FR-21: TEST-107 (unit `new-user.test.ts`),
TEST-108 – TEST-111 (API `admin-create-user.api.test.ts`), TEST-112 (UI `AdminUsers.test.tsx`,
`ForcedPasswordChange.test.tsx`). See `docs/sprints/sprint-3/sts.md`.

## Version history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-26 | First contract; FR-22 implemented, FR-21 planned. |
| 1.1 | 2026-11-29 | FR-21 clarified before implementation (Issue #69): §2a rules and order, role User only, temporary-password generation, `PASSWORD_CHANGE_REQUIRED` gate and allowed routes, flag in the identity only while required, UI detail. |
| 1.2 | 2026-11-29 | FR-21 implemented (Issue #69); AC-81 Implemented; status line updated. No rule changed. |
