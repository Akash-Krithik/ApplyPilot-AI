import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { registerUser, RegistrationError } from "@/modules/auth/auth.service";
import { logger } from "@/lib/logger";
import { clientIp, rateLimit, RateLimitError } from "@/lib/rate-limit";

export const runtime = "nodejs"; // bcrypt needs Node

const bodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  name: z.string().optional(),
});

/**
 * POST /api/auth/register — JSON { email, password, name? }.
 * Programmatic registration endpoint (the web UI uses the server action).
 */
export async function POST(req: NextRequest) {
  try {
    await rateLimit(`register:ip:${await clientIp()}`, 5, 60 * 60);
  } catch (err) {
    if (err instanceof RateLimitError) return NextResponse.json({ error: err.message }, { status: 429 });
    throw err;
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "email and password are required" }, { status: 400 });
  }

  try {
    const user = await registerUser(parsed.data);
    return NextResponse.json({ id: user.id, email: user.email }, { status: 201 });
  } catch (error) {
    if (error instanceof RegistrationError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    logger.error("POST /api/auth/register failed", { error: String(error) });
    return NextResponse.json({ error: "Registration failed" }, { status: 500 });
  }
}
