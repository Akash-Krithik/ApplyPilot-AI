import type { ApplicationStatus, Portal } from "@prisma/client";
import { db } from "@/lib/db";

/**
 * Application tracking for assisted applying: the user submits on the official
 * page (or approves an email), and we record it here.
 */

/** Statuses that mean "the user has applied" (including later outcomes). */
export const APPLIED_STATUSES: ApplicationStatus[] = ["SUBMITTED", "INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN"];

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

  const existing = await db.application.findFirst({ where: { userId, jobTargetId }, select: { id: true } });
  return existing
    ? db.application.update({ where: { id: existing.id }, data })
    : db.application.create({ data: { userId, jobTargetId, ...data } });
}

/** Undo a mistaken "mark as applied". */
export async function unmarkApplied(userId: string, jobTargetId: string) {
  await db.application.deleteMany({ where: { userId, jobTargetId, status: { in: APPLIED_STATUSES } } });
}
