import { Router } from "express";
import { Prisma, type User } from "@prisma/client";
import { getPrisma } from "../prisma.js";
import { handle, parseId, sendError, sendNotFound, sendValidation } from "../lib/http-error.js";
import { hashPassword } from "../lib/password.js";
import { checkNewUser, generateTemporaryPassword } from "../domain/new-user.js";
import { adminOnly, authOf } from "../middleware/auth.js";

export const adminRouter = Router();
adminRouter.use(adminOnly);

// D-07, BR-20: identity fields only - never financial data or counts.
const adminUserDto = (u: User) => ({ id: u.id, email: u.email, displayName: u.displayName, role: u.role, isActive: u.isActive, createdAt: u.createdAt.toISOString() });

adminRouter.get("/users", handle(async (_req, res) => {
  const users = await getPrisma().user.findMany({ orderBy: { email: "asc" } });
  res.json({ users: users.map(adminUserDto) });
}));

// F-16 FR-21 - AC-81, contract v1.1 §2a. The temporary password leaves the server only in this
// response; only its scrypt hash is stored.
adminRouter.post("/users", handle(async (req, res) => {
  const checked = checkNewUser(req.body);
  if (!checked.ok) return sendValidation(res, checked.fields);
  const prisma = getPrisma();
  const emailTaken = () => sendError(res, 409, "EMAIL_TAKEN", "A user with this e-mail already exists.");
  if (await prisma.user.findUnique({ where: { email: checked.value.email } })) return emailTaken();
  const temporaryPassword = generateTemporaryPassword();
  let user: User;
  try {
    user = await prisma.user.create({
      data: { ...checked.value, passwordHash: hashPassword(temporaryPassword), isActive: true, mustChangePassword: true },
    });
  } catch (e) {
    // Two admins creating the same e-mail at once: the unique index decides.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return emailTaken();
    throw e;
  }
  res.setHeader("Cache-Control", "no-store");
  res.status(201).json({ user: adminUserDto(user), temporaryPassword });
}));

// F-08 - AC-39..AC-41, BR-22, BR-23.
adminRouter.patch("/users/:id", handle(async (req, res) => {
  const id = parseId(req.params.id);
  const prisma = getPrisma();
  const target = id === null ? null : await prisma.user.findUnique({ where: { id } });
  if (!target) return sendNotFound(res);
  const { isActive } = req.body ?? {};
  if (typeof isActive !== "boolean") return sendValidation(res, { isActive: "Choose enabled (true) or disabled (false)." });
  if (!isActive && target.id === authOf(res).user.id) {
    return sendError(res, 422, "SELF_DISABLE_FORBIDDEN", "You cannot disable your own account.");
  }
  const [updated] = await prisma.$transaction([
    prisma.user.update({ where: { id: target.id }, data: { isActive } }),
    ...(isActive ? [] : [prisma.session.deleteMany({ where: { userId: target.id } })]),
  ]);
  res.json({ user: adminUserDto(updated as User) });
}));
