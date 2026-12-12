import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";
import { getPrisma } from "../../src/prisma.js";
import { verifyPassword } from "../../src/lib/password.js";
import { makeSignedInUser, makeUser } from "../support/fixtures.js";

// F-16 FR-21 - AC-81, contract docs/sprints/sprint-3/F-16-credentials.md v1.1 §2a.
const NEW = "Chosen-By-Carol-2026";
const freshEmail = () => `new-${randomUUID().slice(0, 8)}@moneylog.test`;
const login = (email: string, password: string) => request.agent(app).post("/api/auth/login").send({ email, password });

let admin: Awaited<ReturnType<typeof makeSignedInUser>>;
beforeAll(async () => {
  admin = await makeSignedInUser("ADMIN");
});

const create = (body: object) => admin.agent.post("/api/admin/users").send(body);

describe("POST /api/admin/users", () => {
  it("TEST-108 creates a user, stores only the hash and returns the temporary password once (AC-81)", async () => {
    const email = freshEmail();
    const res = await create({ email: `  ${email.toUpperCase()} `, displayName: " Carol New ", role: "USER" });
    expect(res.status).toBe(201);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(Object.keys(res.body).sort()).toEqual(["temporaryPassword", "user"]);
    expect(Object.keys(res.body.user).sort()).toEqual(["createdAt", "displayName", "email", "id", "isActive", "role"]);
    expect(res.body.user).toMatchObject({ email, displayName: "Carol New", role: "USER", isActive: true });
    const temp: string = res.body.temporaryPassword;
    expect(temp).toMatch(/^[A-Za-z2-9]{16}$/);

    const row = await getPrisma().user.findUniqueOrThrow({ where: { id: res.body.user.id } });
    expect(row.email).toBe(email);
    expect(row.mustChangePassword).toBe(true);
    expect(row.passwordHash).toMatch(/^scrypt\$/);
    expect(row.passwordHash).not.toContain(temp);
    expect(verifyPassword(row.passwordHash, temp)).toBe(true);

    const list = await admin.agent.get("/api/admin/users");
    expect(list.body.users.find((u: { id: number }) => u.id === row.id)).toBeDefined();
    expect(JSON.stringify(list.body)).not.toContain(temp);
    for (const u of list.body.users) expect(Object.keys(u).sort()).toEqual(["createdAt", "displayName", "email", "id", "isActive", "role"]);

    const signedIn = await login(email, temp);
    expect(signedIn.status).toBe(200);
    expect(signedIn.body.user).toMatchObject({ email, mustChangePassword: true });
  });

  it("TEST-109 bad input is 400 with fields; a taken e-mail (any case) is 409; nothing is created (AC-81)", async () => {
    const before = await getPrisma().user.count();
    const cases: [object, string[]][] = [
      [{ email: "not-an-email", displayName: "Carol" }, ["email"]],
      [{ email: freshEmail(), displayName: "  " }, ["displayName"]],
      [{ email: freshEmail(), displayName: "Carol", role: "ADMIN" }, ["role"]],
      [{}, ["displayName", "email"]],
    ];
    for (const [body, fields] of cases) {
      const res = await create(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_FAILED");
      expect(Object.keys(res.body.error.fields).sort()).toEqual(fields);
    }
    const taken = await makeUser();
    const dup = await create({ email: taken.email.toUpperCase(), displayName: "Someone Else" });
    expect(dup.status).toBe(409);
    expect(dup.body.error).toEqual({ code: "EMAIL_TAKEN", message: "A user with this e-mail already exists." });
    expect(await getPrisma().user.count()).toBe(before + 1); // only `taken`
  });

  it("TEST-110 anonymous is 401 and a User is 403; no user is created (AC-81, BR-20)", async () => {
    const email = freshEmail();
    const anon = await request(app).post("/api/admin/users").send({ email, displayName: "Nobody" });
    expect(anon.status).toBe(401);
    expect(anon.body.error.code).toBe("AUTH_REQUIRED");
    const user = await makeSignedInUser("USER");
    const asUser = await user.agent.post("/api/admin/users").send({ email, displayName: "Nobody" });
    expect(asUser.status).toBe(403);
    expect(asUser.body.error.code).toBe("FORBIDDEN_ROLE");
    expect(await getPrisma().user.findUnique({ where: { email } })).toBeNull();
  });
});

describe("forced password change", () => {
  it("TEST-111 a new user can only change the password until it is changed; the change clears the flag (AC-81)", async () => {
    const email = freshEmail();
    const made = await create({ email, displayName: "Carol New" });
    expect(made.status).toBe(201);
    const carol = request.agent(app);
    expect((await carol.post("/api/auth/login").send({ email, password: made.body.temporaryPassword })).status).toBe(200);

    const me = await carol.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ email, role: "USER", mustChangePassword: true });

    const gated = [
      () => carol.get("/api/accounts"),
      () => carol.get("/api/transactions"),
      () => carol.get("/api/summary"),
      () => carol.get("/api/loans"),
      () => carol.post("/api/transactions").send({}),
    ];
    for (const call of gated) {
      const res = await call();
      expect(res.status, res.req.path).toBe(403);
      expect(res.body.error).toEqual({ code: "PASSWORD_CHANGE_REQUIRED", message: "Change your temporary password to continue." });
    }

    const changed = await carol.put("/api/auth/password").send({ currentPassword: made.body.temporaryPassword, newPassword: NEW });
    expect(changed.status).toBe(200);
    expect((await getPrisma().user.findUniqueOrThrow({ where: { email } })).mustChangePassword).toBe(false);
    const after = await carol.get("/api/auth/me");
    expect(after.status).toBe(200);
    expect(after.body.user).not.toHaveProperty("mustChangePassword");
    for (const call of gated.slice(0, 4)) expect((await call()).status).toBe(200);
    expect((await login(email, NEW)).status).toBe(200);
  });

  it("TEST-111 a normal user has no flag and is not gated (AC-81 regression)", async () => {
    const bob = await makeSignedInUser("USER");
    const me = await bob.agent.get("/api/auth/me");
    expect(me.body.user).not.toHaveProperty("mustChangePassword");
    expect((await bob.agent.get("/api/accounts")).status).toBe(200);
    expect((await admin.agent.get("/api/admin/users")).status).toBe(200);
  });
});
