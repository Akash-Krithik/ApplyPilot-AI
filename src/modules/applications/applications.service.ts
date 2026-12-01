import type { ApplicationStatus, Portal } from "@prisma/client";
import { db } from "@/lib/db";

/**
 * Application tracking for assisted applying: the user submits on the official
 * page (or approves an email), and we record it here.
 */

import { APPLIED_STATUSES } from "./statuses";
import { assertCanApply } from "@/modules/plans/entitlements";

export { APPLIED_STATUSES };

const PORTAL_BY_PROVIDER: Record<string, Portal> = {
  GREENHOUSE: "GREENHOUSE",
  LEVER: "LEVER",
  ASHBY: "ASHBY",
};

/** Record that the user applied to a job (idempotent per job). */
export async function markApplied(
  userId: string,
  jobTargetId: string,
  via?: Portal,
  externalRef?: string,
) {
  const job = await db.jobTarget.findFirst({
    where: { id: jobTargetId, userId }, // ownership scoping
    select: { id: true, source: { select: { provider: true } } },
  });
  if (!job) throw new Error("Job not found.");

  const portal: Portal = via ?? (job.source ? PORTAL_BY_PROVIDER[job.source.provider] ?? "OTHER" : "OTHER");
  const data = {
    status: "SUBMITTED" as const,
    submittedAt: new Date(),
    mode: "ASSISTED" as const,
    portal,
    ...(externalRef ? { externalRef } : {}),
  };

  const existing = await db.application.findFirst({ where: { userId, jobTargetId }, select: { id: true, status: true } });
  // Free-plan cap applies to NEW applications only (not re-marking one).
  if (!existing || !APPLIED_STATUSES.includes(existing.status)) await assertCanApply(userId);
  return existing
    ? db.application.update({ where: { id: existing.id }, data })
    : db.application.create({ data: { userId, jobTargetId, ...data } });
}

/** Outcomes the user can record after applying. */
export const OUTCOME_STATUSES = ["SUBMITTED", "INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN"] as const;
export type OutcomeStatus = (typeof OUTCOME_STATUSES)[number];

/** Record what happened with an application (interview, offer, rejection…). */
export async function setOutcome(userId: string, applicationId: string, status: OutcomeStatus) {
  if (!OUTCOME_STATUSES.includes(status)) throw new Error("Invalid status.");
  const res = await db.application.updateMany({
    where: { id: applicationId, userId, status: { in: APPLIED_STATUSES } }, // ownership-scoped
    data: { status, outcomeAt: status === "SUBMITTED" ? null : new Date() },
  });
  if (res.count === 0) throw new Error("Application not found.");
}

/**
 * Simple outcome stats. "No reply yet" stays separate from "rejected", and a
 * rate is only shown with its sample size so small numbers aren't over-read.
 */
export function outcomeStats(apps: { status: ApplicationStatus; portal: Portal }[]) {
  const applied = apps.filter((a) => APPLIED_STATUSES.includes(a.status));
  const responded = applied.filter((a) => ["INTERVIEW", "OFFER", "REJECTED"].includes(a.status));
  const positive = applied.filter((a) => ["INTERVIEW", "OFFER"].includes(a.status));
  const byPortal = new Map<Portal, { applied: number; positive: number }>();
  for (const a of applied) {
    const row = byPortal.get(a.portal) ?? { applied: 0, positive: 0 };
    row.applied++;
    if (a.status === "INTERVIEW" || a.status === "OFFER") row.positive++;
    byPortal.set(a.portal, row);
  }
  return {
    applied: applied.length,
    responded: responded.length,
    interviews: positive.length,
    waiting: applied.filter((a) => a.status === "SUBMITTED").length,
    byPortal: [...byPortal.entries()].map(([portal, v]) => ({ portal, ...v })),
  };
}

/** Undo a mistaken "mark as applied". */
export async function unmarkApplied(userId: string, jobTargetId: string) {
  await db.application.deleteMany({ where: { userId, jobTargetId, status: { in: APPLIED_STATUSES } } });
}
