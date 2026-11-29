import { describe, expect, it } from "vitest";
import { TEMP_PASSWORD_ALPHABET, checkNewUser, generateTemporaryPassword } from "../../src/domain/new-user.js";
import { checkNewPassword } from "../../src/domain/password-policy.js";

// TEST-107 - F-16 FR-21 temporary password and new-user input (AC-81, contract v1.1 §2a).
describe("TEST-107 generateTemporaryPassword (AC-81)", () => {
  it("uses 56 unambiguous characters", () => {
    expect(TEMP_PASSWORD_ALPHABET).toHaveLength(56);
    expect(new Set(TEMP_PASSWORD_ALPHABET).size).toBe(56);
    expect(TEMP_PASSWORD_ALPHABET).not.toMatch(/[IOlo01]/);
  });

  it("makes 16-character passwords from the alphabet that pass the policy and never repeat", () => {
    const made = Array.from({ length: 200 }, () => generateTemporaryPassword());
    for (const pw of made) {
      expect(pw).toHaveLength(16);
      expect([...pw].every((c) => TEMP_PASSWORD_ALPHABET.includes(c))).toBe(true);
      expect(checkNewPassword("some-other-current", pw).ok).toBe(true);
    }
    expect(new Set(made).size).toBe(200);
  });
});

describe("TEST-107 checkNewUser (AC-81)", () => {
  it("trims and lower-cases the e-mail, trims the name and sets role USER", () => {
    expect(checkNewUser({ email: "  Carol.New@MoneyLog.Test ", displayName: "  Carol New  " })).toEqual({
      ok: true,
      value: { email: "carol.new@moneylog.test", displayName: "Carol New", role: "USER" },
    });
    expect(checkNewUser({ email: "c@moneylog.test", displayName: "C", role: "USER" }).ok).toBe(true);
    expect(checkNewUser({ email: "c@moneylog.test", displayName: "x".repeat(100) }).ok).toBe(true);
  });

  it.each([
    [{ email: "not-an-email", displayName: "Carol" }, "email"],
    [{ email: "a b@moneylog.test", displayName: "Carol" }, "email"],
    [{ email: `${"a".repeat(245)}@mail.test`, displayName: "Carol" }, "email"],
    [{ email: 42, displayName: "Carol" }, "email"],
    [{ email: "c@moneylog.test", displayName: "   " }, "displayName"],
    [{ email: "c@moneylog.test", displayName: "x".repeat(101) }, "displayName"],
    [{ email: "c@moneylog.test" }, "displayName"],
    [{ email: "c@moneylog.test", displayName: "Carol", role: "ADMIN" }, "role"],
  ])("rejects %j with a %s error", (body, field) => {
    const r = checkNewUser(body);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.fields)).toEqual([field]);
  });

  it("reports every bad field together, also for a missing body", () => {
    const r = checkNewUser(undefined);
    expect(r).toEqual({ ok: false, fields: { email: "Enter a valid e-mail address.", displayName: "Enter a name of 1 to 100 characters." } });
    const all = checkNewUser({ email: "x", displayName: "", role: "ADMIN" });
    expect(all.ok === false && Object.keys(all.fields).sort()).toEqual(["displayName", "email", "role"]);
  });
});
