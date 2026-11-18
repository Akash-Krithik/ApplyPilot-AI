import bcrypt from "bcryptjs";

/**
 * Password hashing + policy.
 *
 * `validatePasswordStrength` is a pure function (unit-tested). Hashing uses
 * bcryptjs (pure JS — no native build step, works on any platform incl. Windows).
 */

const BCRYPT_COST = 12;

export interface PasswordCheck {
  valid: boolean;
  errors: string[];
}

/** Enforce a minimum password policy. Pure — safe to unit test and reuse. */
export function validatePasswordStrength(password: string): PasswordCheck {
  const errors: string[] = [];
  if (password.length < 8) errors.push("Password must be at least 8 characters.");
  if (password.length > 72) {
    // bcrypt truncates at 72 bytes; reject longer to avoid silent truncation.
    errors.push("Password must be at most 72 characters.");
  }
  if (!/[a-z]/.test(password)) errors.push("Include at least one lowercase letter.");
  if (!/[A-Z]/.test(password)) errors.push("Include at least one uppercase letter.");
  if (!/[0-9]/.test(password)) errors.push("Include at least one number.");
  return { valid: errors.length === 0, errors };
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}
