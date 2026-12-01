import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { effectivePlan, entitlementsFor, monthStart, type Entitlements } from "./policy";
import { APPLIED_STATUSES } from "@/modules/applications/statuses";

/** Thrown when a free-plan cap is reached; the message invites an upgrade. */
export class UpgradeRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UpgradeRequiredError";
  }
}

export function ownerEmails(): string[] {
  return env.OWNER_EMAILS.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

export function isOwnerEmail(email: string | null | undefined): boolean {
  return Boolean(email && ownerEmails().includes(email.trim().toLowerCase()));
}

export async function getEntitlements(userId: string): Promise<Entitlements> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { email: true, subscription: { select: { plan: true, status: true } } },
  });
  const plan = effectivePlan(user?.email, ownerEmails(), user?.subscription ?? null);
  return entitlementsFor(plan, {
    freeMonthlyApplications: env.FREE_MONTHLY_APPLICATIONS,
    freeMonthlyTailors: env.FREE_MONTHLY_TAILORS,
    dailyAiUsd: {
      FREE: env.AI_DAILY_BUDGET_USD_FREE,
      PRO: env.AI_DAILY_BUDGET_USD_PRO,
      VIP: env.AI_DAILY_BUDGET_USD_VIP,
      VIP_PLUS: env.AI_DAILY_BUDGET_USD_VIP_PLUS,
    },
  });
}

/** This month's usage against the plan's caps. */
export async function monthlyUsage(userId: string) {
  const since = monthStart();
  const [applications, tailors, ai] = await Promise.all([
    db.application.count({ where: { userId, status: { in: APPLIED_STATUSES }, submittedAt: { gte: since } } }),
    db.tailoredResume.count({ where: { resume: { userId }, createdAt: { gte: since } } }),
    db.aiAttempt.aggregate({ where: { userId, createdAt: { gte: since } }, _sum: { costMicros: true } }),
  ]);
  return { applications, tailors, aiCostMicros: ai._sum.costMicros ?? 0, since };
}

const UPGRADE_HINT = "Upgrade to Pro (or redeem a VIP pass) under Plan & billing to keep going.";

export async function assertCanApply(userId: string) {
  const ent = await getEntitlements(userId);
  if (ent.monthlyApplications === null) return;
  const { applications } = await monthlyUsage(userId);
  if (applications >= ent.monthlyApplications) {
    throw new UpgradeRequiredError(
      `You've used all ${ent.monthlyApplications} free applications this month. ${UPGRADE_HINT}`,
    );
  }
}

export async function assertCanTailor(userId: string) {
  const ent = await getEntitlements(userId);
  if (ent.monthlyTailors === null) return;
  const { tailors } = await monthlyUsage(userId);
  if (tailors >= ent.monthlyTailors) {
    throw new UpgradeRequiredError(
      `You've used all ${ent.monthlyTailors} free tailored resumes this month. ${UPGRADE_HINT}`,
    );
  }
}
