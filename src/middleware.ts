import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

/**
 * Edge middleware for route protection. Uses the edge-safe config (no adapter,
 * no bcrypt). The `authorized` callback in auth.config decides access; failing
 * it redirects to the sign-in page.
 */
export const { auth: middleware } = NextAuth(authConfig);

export default middleware;

export const config = {
  // Run on dashboard routes only. Excludes static assets and the auth API.
  matcher: ["/dashboard/:path*"],
};
