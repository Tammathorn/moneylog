// RED stub - F-16 FR-21 (contract v1.1 §2a). Replaced by the implementation.
export const TEMP_PASSWORD_ALPHABET = "";

export function generateTemporaryPassword(): string {
  return "";
}

export function checkNewUser(_body: unknown): { ok: true; value: { email: string; displayName: string; role: "USER" } } | { ok: false; fields: Record<string, string> } {
  return { ok: false, fields: {} };
}
