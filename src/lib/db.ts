import { PrismaClient } from "@prisma/client";
import { env } from "./env";

/**
 * Prisma client singleton.
 *
 * In dev, Next.js hot-reload would otherwise create a new client on every
 * change and exhaust the DB connection pool, so we cache it on `globalThis`.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.NODE_ENV === "development" ? ["query", "warn", "error"] : ["error"],
  });

if (env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
