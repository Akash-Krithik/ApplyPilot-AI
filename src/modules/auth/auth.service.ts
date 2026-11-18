import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { hashPassword, validatePasswordStrength } from "./password";

export class RegistrationError extends Error {}

/**
 * Register a new email/password user.
 *
 * - Validates the password policy.
 * - Rejects duplicate emails (case-insensitive).
 * - Creates the user with a FREE subscription in one transaction.
 *
 * Throws `RegistrationError` with a user-safe message on validation failures.
 */
export async function registerUser(params: {
  email: string;
  password: string;
  name?: string;
}) {
  const email = params.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new RegistrationError("Please enter a valid email address.");
  }

  const policy = validatePasswordStrength(params.password);
  if (!policy.valid) {
    throw new RegistrationError(policy.errors.join(" "));
  }

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    throw new RegistrationError("An account with this email already exists.");
  }

  const passwordHash = await hashPassword(params.password);

  const user = await db.user.create({
    data: {
      email,
      name: params.name?.trim() || null,
      passwordHash,
      // Every user starts on the FREE plan.
      subscription: { create: { plan: "FREE", status: "ACTIVE" } },
    },
    select: { id: true, email: true, name: true },
  });

  logger.info("User registered", { userId: user.id });
  return user;
}
