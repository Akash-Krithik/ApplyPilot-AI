import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserId } from "@/modules/auth/session";
import { buildAuthUrl } from "@/modules/gmail/gmail.service";
import { env } from "@/lib/env";

export const runtime = "nodejs";

/** Start Google OAuth for gmail.send. A random state cookie guards against CSRF. */
export async function GET() {
  const userId = await getUserId();
  if (!userId) return NextResponse.redirect(new URL("/login", env.APP_URL));

  const state = randomBytes(24).toString("base64url");
  let url: string;
  try {
    url = buildAuthUrl(state);
  } catch (err) {
    const msg = encodeURIComponent(err instanceof Error ? err.message : "Gmail is not configured.");
    return NextResponse.redirect(new URL(`/dashboard/jobs/sources?gmail_error=${msg}`, env.APP_URL));
  }
  const res = NextResponse.redirect(url);
  res.cookies.set("gmail_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.APP_URL.startsWith("https://"),
    path: "/api/gmail/callback",
    maxAge: 600,
  });
  return res;
}
