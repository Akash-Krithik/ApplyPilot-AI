import type { Plan } from "@prisma/client";

/**
 * Plan policy — pure (no DB/env), so it is unit-tested.
 *
 *  FREE      Try it for real: capped applications + tailored resumes per month.
 *  PRO       Paid subscription: no caps, higher daily AI limit.
 *  VIP       Pass holder: everything unlocked, pays only their own AI usage.
 *  VIP_PLUS  Owner / invited: everything free; the owner covers the cost.
 */
export interface PlanLimits {
  freeMonthlyApplications: number;
  freeMonthlyTailors: number;
  dailyAiUsd: { FREE: number; PRO: number; VIP: number; VIP_PLUS: number };
}

export interface Entitlements {
  plan: Plan;
  label: string;
  /** null = unlimited */
  monthlyApplications: number | null;
  monthlyTailors: number | null;
  dailyAiBudgetMicros: number;
  /** VIP pays for their own usage. */
  billsUsage: boolean;
}

export const PLAN_LABEL: Record<Plan, string> = {
  FREE: "Free",
  PRO: "Pro",
  VIP: "VIP pass",
  VIP_PLUS: "VIP+",
};

export function entitlementsFor(plan: Plan, limits: PlanLimits): Entitlements {
  const capped = plan === "FREE";
  return {
    plan,
    label: PLAN_LABEL[plan],
    monthlyApplications: capped ? limits.freeMonthlyApplications : null,
    monthlyTailors: capped ? limits.freeMonthlyTailors : null,
    dailyAiBudgetMicros: Math.round(limits.dailyAiUsd[plan] * 1_000_000),
    billsUsage: plan === "VIP",
  };
}

/**
 * Effective plan. Owner emails are always VIP_PLUS. A paid/pass plan only
 * counts while the subscription is ACTIVE.
 */
export function effectivePlan(
  email: string | null | undefined,
  ownerEmails: string[],
  sub: { plan: Plan; status: string } | null,
): Plan {
  if (email && ownerEmails.includes(email.trim().toLowerCase())) return "VIP_PLUS";
  if (!sub || sub.status !== "ACTIVE") return "FREE";
  return sub.plan;
}

/** UTC start of the current calendar month. */
export function monthStart(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** Human-readable pass code, e.g. "VIP-7KQ2-M9XD" (no 0/O/1/I to avoid typos). */
export function formatPassCode(random: Uint8Array, prefix: string): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const chars = Array.from(random.slice(0, 8), (b) => alphabet[b % alphabet.length]).join("");
  return `${prefix}-${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
}
