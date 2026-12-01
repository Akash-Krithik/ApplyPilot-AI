import { randomBytes } from "node:crypto";
import type { Plan } from "@prisma/client";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { formatPassCode } from "./policy";

/**
 * VIP passes: the owner creates codes; a user redeems one to get VIP (all
 * features, pays own usage) or VIP_PLUS (all free).
 */

export async function createPass(
  createdBy: string,
  p: { plan: "VIP" | "VIP_PLUS"; maxUses: number; expiresInDays: number | null; note?: string },
) {
  if (p.maxUses < 1 || p.maxUses > 1000) throw new Error("Uses must be between 1 and 1000.");
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = formatPassCode(randomBytes(8), p.plan === "VIP" ? "VIP" : "VIPPLUS");
    try {
      return await db.passCode.create({
        data: {
          code,
          plan: p.plan,
          maxUses: p.maxUses,
          expiresAt: p.expiresInDays ? new Date(Date.now() + p.expiresInDays * 86_400_000) : null,
          note: p.note?.trim().slice(0, 200) || null,
          createdBy,
        },
      });
    } catch {
      // extremely unlikely code collision: try a new code
    }
  }
  throw new Error("Couldn't create a pass code. Try again.");
}

export async function redeemPass(userId: string, rawCode: string): Promise<Plan> {
  const code = rawCode.trim().toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z0-9-]{6,30}$/.test(code)) throw new Error("That doesn't look like a valid pass code.");

  const pass = await db.passCode.findUnique({ where: { code } });
  if (!pass) throw new Error("Pass code not found.");
  if (pass.expiresAt && pass.expiresAt < new Date()) throw new Error("This pass has expired.");

  const sub = await db.subscription.findUnique({ where: { userId } });
  if (sub?.stripeSubscriptionId && sub.status === "ACTIVE" && sub.plan === "PRO") {
    throw new Error("You have an active paid Pro subscription. Cancel it under Manage billing before using a pass.");
  }

  await db.$transaction(async (tx) => {
    const already = await tx.passRedemption.findUnique({
      where: { passId_userId: { passId: pass.id, userId } },
    });
    if (already) throw new Error("You've already used this pass.");
    // Atomic: only succeeds while uses < maxUses.
    const claimed = await tx.passCode.updateMany({
      where: { id: pass.id, uses: { lt: pass.maxUses } },
      data: { uses: { increment: 1 } },
    });
    if (claimed.count === 0) throw new Error("This pass has already been used up.");
    await tx.passRedemption.create({ data: { passId: pass.id, userId } });
    await tx.subscription.upsert({
      where: { userId },
      create: { userId, plan: pass.plan, status: "ACTIVE", grantedBy: `pass:${pass.code}` },
      update: { plan: pass.plan, status: "ACTIVE", grantedBy: `pass:${pass.code}`, cancelAtPeriodEnd: false },
    });
  });
  logger.info("Pass redeemed", { userId, plan: pass.plan });
  return pass.plan;
}

/** Owner override: set any user's plan directly. */
export async function setPlanByOwner(userId: string, plan: Plan) {
  await db.subscription.upsert({
    where: { userId },
    create: { userId, plan, status: "ACTIVE", grantedBy: "owner" },
    update: { plan, status: "ACTIVE", grantedBy: "owner" },
  });
}
