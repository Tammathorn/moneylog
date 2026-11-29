import { Router } from "express";
import type { User } from "@prisma/client";
import { getPrisma } from "../prisma.js";
import { handle, sendError, sendValidation } from "../lib/http-error.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import { checkNewPassword } from "../domain/password-policy.js";
import { clearedSessionCookie, createSession, sessionCookie } from "../lib/session.js";
import { authOf, requireAuth } from "../middleware/auth.js";
import { userIdentity } from "../lib/dto.js";
import { createRateLimiter } from "../lib/rate-limit.js";

export const authRouter = Router();

// F-17 NFR-12: 10 sign-in attempts per e-mail per sliding 15 minutes, per server instance.
const loginLimiter = createRateLimiter({ max: 10, windowMs: 15 * 60 * 1000 });

// F-16 FR-21: the flag is in the identity only while a change is required (contract v1.1 §2a).
const identity = (u: User) => (u.mustChangePassword ? { ...userIdentity(u), mustChangePassword: true } : userIdentity(u));

// F-01 - AC-01..AC-03, BR-23, BR-24.
authRouter.post("/login", handle(async (req, res) => {
  const { email, password } = req.body ?? {};
  const fields: Record<string, string> = {};
  if (typeof email !== "string" || !email.trim()) fields.email = "Enter your e-mail.";
  if (typeof password !== "string" || !password) fields.password = "Enter your password.";
  if (Object.keys(fields).length) return sendValidation(res, fields);

  // F-17 NFR-12 (AC-86): checked before the password; the key does not depend on the account existing (BR-24).
  const key = email.trim().toLowerCase();
  const limit = loginLimiter.hit(key);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSeconds));
    return sendError(res, 429, "TOO_MANY_ATTEMPTS", "Too many sign-in attempts. Please try again later.");
  }

  const prisma = getPrisma();
  const user = await prisma.user.findUnique({ where: { email: key } });
  // verifyPassword always runs, so every failure costs the same time.
  const ok = verifyPassword(user?.passwordHash ?? null, password);
  if (!user || !ok || !user.isActive) {
    return sendError(res, 401, "INVALID_CREDENTIALS", "E-mail or password is incorrect.");
  }
  const token = await createSession(prisma, user.id);
  res.setHeader("Set-Cookie", sessionCookie(token));
  res.status(200).json({ user: identity(user) });
}));

authRouter.post("/logout", requireAuth, handle(async (_req, res) => {
  await getPrisma().session.deleteMany({ where: { id: authOf(res).sessionId } });
  res.setHeader("Set-Cookie", clearedSessionCookie());
  res.status(204).end();
}));

authRouter.get("/me", requireAuth, (_req, res) => {
  res.json({ user: identity(authOf(res).user) });
});

// F-16 FR-22 - AC-76..AC-79: own password only (no user id in the request); other sessions are ended.
// FR-21 (AC-81): the same update clears mustChangePassword.
authRouter.put("/password", requireAuth, handle(async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  const checked = checkNewPassword(currentPassword, newPassword);
  if (!checked.ok) return sendValidation(res, checked.fields);
  const { user, sessionId } = authOf(res);
  const prisma = getPrisma();
  const fresh = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!verifyPassword(fresh.passwordHash, currentPassword)) {
    return sendValidation(res, { currentPassword: "The current password is not correct." });
  }
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash: hashPassword(checked.value), mustChangePassword: false } }),
    prisma.session.deleteMany({ where: { userId: user.id, id: { not: sessionId } } }),
  ]);
  res.json({ ok: true });
}));
