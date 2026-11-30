import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "../db";
import { env } from "../env";

/**
 * Per-user daily AI spend cap.
 *
 * Before every model call we atomically RESERVE the call's worst-case cost
 * (single conditional UPDATE, so concurrent workers cannot over-reserve).
 * After the call we SETTLE: release the reservation and add the actual cost.
 * If the outcome is unknown (connection lost after send) the reservation is
 * deliberately kept until reconciled — failing safe.
 */

export class BudgetExceededError extends Error {
  constructor() {
    super("Daily AI usage limit reached. It resets at 00:00 UTC.");
    this.name = "BudgetExceededError";
  }
}

type Tx = Prisma.TransactionClient;

/** UTC calendar day, "YYYY-MM-DD". */
export function utcDay(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

/** Today's cap for a user, derived from their subscription. */
export async function dailyCapMicros(userId: string): Promise<number> {
  const sub = await db.subscription.findUnique({
    where: { userId },
    select: { plan: true, status: true },
  });
  const isPro = sub?.plan === "PRO" && sub.status === "ACTIVE";
  const usd = isPro ? env.AI_DAILY_BUDGET_USD_PRO : env.AI_DAILY_BUDGET_USD_FREE;
  return Math.round(usd * 1_000_000);
}

/**
 * Atomically hold `micros` against today's budget, or throw BudgetExceededError.
 * Run inside a transaction together with creating the AiAttempt row.
 */
export async function reserveBudget(
  tx: Tx,
  p: { userId: string; day: string; capMicros: number; micros: number },
): Promise<void> {
  // Ensure today's row exists (race-safe), refreshing the cap in case the plan changed.
  await tx.$executeRaw`
    INSERT INTO "daily_budgets" ("id", "userId", "day", "capMicros", "updatedAt")
    VALUES (${randomUUID()}, ${p.userId}, ${p.day}, ${p.capMicros}, NOW())
    ON CONFLICT ("userId", "day")
    DO UPDATE SET "capMicros" = EXCLUDED."capMicros", "updatedAt" = NOW()`;

  const updated = await tx.$executeRaw`
    UPDATE "daily_budgets"
    SET "reservedMicros" = "reservedMicros" + ${p.micros}, "updatedAt" = NOW()
    WHERE "userId" = ${p.userId} AND "day" = ${p.day}
      AND "spentMicros" + "reservedMicros" + ${p.micros} <= "capMicros"`;

  if (updated === 0) throw new BudgetExceededError();
}

/** Release a reservation and record the actual spend. */
export function settleBudget(p: {
  userId: string;
  day: string;
  reservedMicros: number;
  actualMicros: number;
}) {
  return db.$executeRaw`
    UPDATE "daily_budgets"
    SET "reservedMicros" = GREATEST("reservedMicros" - ${p.reservedMicros}, 0),
        "spentMicros" = "spentMicros" + ${p.actualMicros},
        "updatedAt" = NOW()
    WHERE "userId" = ${p.userId} AND "day" = ${p.day}`;
}
