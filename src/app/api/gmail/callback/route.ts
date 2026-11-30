import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getUserId } from "@/modules/auth/session";
import { completeConnection } from "@/modules/gmail/gmail.service";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

const back = (q: string) => new URL(`/dashboard/jobs/sources?${q}#gmail`, env.APP_URL);

export async function GET(req: NextRequest) {
  const userId = await getUserId();
  if (!userId) return NextResponse.redirect(new URL("/login", env.APP_URL));

  const params = req.nextUrl.searchParams;
  const state = params.get("state") ?? "";
  const expected = req.cookies.get("gmail_oauth_state")?.value ?? "";
  const stateOk =
    state.length > 0 &&
    state.length === expected.length &&
    timingSafeEqual(Buffer.from(state), Buffer.from(expected));

  let res: NextResponse;
  if (params.get("error")) {
    res = NextResponse.redirect(back("gmail_error=Gmail%20connection%20was%20cancelled."));
  } else if (!stateOk || !params.get("code")) {
    res = NextResponse.redirect(back("gmail_error=Gmail%20connection%20failed%20security%20check.%20Try%20again."));
  } else {
    try {
      await completeConnection(userId, params.get("code")!);
      res = NextResponse.redirect(back("gmail=connected"));
    } catch (err) {
      logger.error("Gmail callback failed", { error: String(err) });
      const msg = encodeURIComponent(err instanceof Error ? err.message : "Gmail connection failed.");
      res = NextResponse.redirect(back(`gmail_error=${msg}`));
    }
  }
  res.cookies.delete({ name: "gmail_oauth_state", path: "/api/gmail/callback" });
  return res;
}
