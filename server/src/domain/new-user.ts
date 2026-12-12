import { randomInt } from "node:crypto";

// F-16 FR-21 (contract docs/sprints/sprint-3/F-16-credentials.md v1.1 §2a). No DB.

// A-Z, a-z, 2-9 without the look-alikes I O l o 0 1: 56 characters, 16 of them ~ 93 bits.
export const TEMP_PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
export const TEMP_PASSWORD_LENGTH = 16;

// crypto.randomInt is uniform (no modulo bias). The result satisfies checkNewPassword().
export function generateTemporaryPassword(): string {
  let out = "";
  for (let i = 0; i < TEMP_PASSWORD_LENGTH; i++) out += TEMP_PASSWORD_ALPHABET[randomInt(TEMP_PASSWORD_ALPHABET.length)];
  return out;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_MAX = 254;
const NAME_MAX = 100;

export interface NewUser { email: string; displayName: string; role: "USER" }

// All field errors together. E-mails are stored lower-cased, so uniqueness is case-insensitive.
export function checkNewUser(body: unknown): { ok: true; value: NewUser } | { ok: false; fields: Record<string, string> } {
  const { email, displayName, role } = (body ?? {}) as Record<string, unknown>;
  const fields: Record<string, string> = {};
  const e = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!EMAIL.test(e) || e.length > EMAIL_MAX) fields.email = "Enter a valid e-mail address.";
  const name = typeof displayName === "string" ? displayName.trim() : "";
  if (!name || name.length > NAME_MAX) fields.displayName = `Enter a name of 1 to ${NAME_MAX} characters.`;
  if (role !== undefined && role !== "USER") fields.role = "New accounts are created with the User role.";
  if (Object.keys(fields).length) return { ok: false, fields };
  return { ok: true, value: { email: e, displayName: name, role: "USER" } };
}
