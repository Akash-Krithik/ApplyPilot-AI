import type { NextAuthConfig } from "next-auth";

/**
 * Edge-safe Auth.js config.
 *
 * This file must NOT import the Prisma adapter, bcrypt, or anything Node-only,
 * because `middleware.ts` loads it in the Edge runtime. Providers that need
 * Node (Credentials + bcrypt) and the adapter are added in `auth.ts`.
 */
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
  trustHost: true,
  providers: [], // real providers are attached in auth.ts
  callbacks: {
    /** Route protection — evaluated by middleware for matched routes. */
    authorized({ auth, request }) {
      const isLoggedIn = Boolean(auth?.user);
      const isProtected = request.nextUrl.pathname.startsWith("/dashboard");
      if (isProtected) return isLoggedIn; // redirect to signIn page if false
      return true;
    },
    /** Persist the user id into the JWT. */
    jwt({ token, user }) {
      if (user?.id) token.id = user.id;
      return token;
    },
    /** Expose the user id on the session object. */
    session({ session, token }) {
      if (token.id && session.user) {
        session.user.id = token.id as string;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
