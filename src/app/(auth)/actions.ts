"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { registerUser, RegistrationError } from "@/modules/auth/auth.service";
import { logger } from "@/lib/logger";
import { clientIp, rateLimit, RateLimitError } from "@/lib/rate-limit";

export interface FormState {
  error?: string;
}

/**
 * Login server action (used with useActionState). On success `signIn` throws a
 * redirect to /dashboard; we only translate auth failures into a message.
 */
export async function loginAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    // Slow down password guessing: per IP and per email.
    const ip = await clientIp();
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    await rateLimit(`login:ip:${ip}`, 20, 15 * 60);
    if (email) await rateLimit(`login:email:${email}`, 10, 15 * 60);
    await signIn("credentials", {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      redirectTo: "/dashboard",
    });
    return {};
  } catch (error) {
    // NextAuth throws a redirect on success — must be rethrown, not swallowed.
    if (isRedirectError(error)) throw error;
    if (error instanceof RateLimitError) return { error: error.message };
    if (error instanceof AuthError) {
      return { error: "Invalid email or password." };
    }
    logger.error("Login failed", { error: String(error) });
    return { error: "Something went wrong. Please try again." };
  }
}

/** Register server action. On success redirects to /login?registered=1. */
export async function registerAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    await rateLimit(`register:ip:${await clientIp()}`, 5, 60 * 60);
    await registerUser({
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      name: String(formData.get("name") ?? ""),
    });
  } catch (error) {
    if (error instanceof RegistrationError || error instanceof RateLimitError) return { error: error.message };
    logger.error("Registration failed", { error: String(error) });
    return { error: "Something went wrong. Please try again." };
  }
  redirect("/login?registered=1");
}

/** Next.js signals redirects by throwing; detect so we can rethrow them. */
function isRedirectError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}
