import { Worker } from "bullmq";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { computeAndStoreMatch } from "@/modules/matching/matching.service";
import { meetsSkillThreshold } from "@/modules/matching/matching.logic";
import {
  AUTOAPPLY_QUEUE,
  redisConnection,
  type AutoApplyJobData,
} from "./autoapply.queue";
import { getAdapter } from "./portals/registry";

/**
 * Auto-apply worker (standalone process — run via `npm run worker:autoapply`).
 *
 * For each job it:
 *   1. Verifies the user has an active Pro subscription + auto-apply enabled.
 *   2. Recomputes the skill match and enforces the 40% gate.
 *   3. Delegates to the portal adapter (assisted or official-API mode).
 *   4. Records a full audit trail on the Application row.
 *
 * This file is the ONLY place that touches portals — the web app never does.
 */
async function processJob(data: AutoApplyJobData): Promise<void> {
  const { userId, resumeId, jobTargetId, portal } = data;

  // Find or create the Application row for this (user, job), then mark it in-progress.
  const existing = await db.application.findFirst({
    where: { userId, jobTargetId },
    select: { id: true },
  });
  const application = existing
    ? await db.application.update({
        where: { id: existing.id },
        data: { status: "IN_PROGRESS", attempts: { increment: 1 } },
      })
    : await db.application.create({
        data: {
          userId,
          jobTargetId,
          portal: portal as never,
          status: "IN_PROGRESS",
          mode: "ASSISTED",
          attempts: 1,
        },
      });

  // 1. Subscription + preference gate.
  const [subscription, pref] = await Promise.all([
    db.subscription.findUnique({ where: { userId } }),
    db.autoApplyPreference.findUnique({ where: { userId } }),
  ]);

  if (subscription?.plan !== "PRO" || subscription.status !== "ACTIVE") {
    await fail(application.id, "No active Pro subscription");
    return;
  }
  if (!pref?.enabled) {
    await fail(application.id, "Auto-apply disabled by user");
    return;
  }

  // 2. Enforce the 40% skill-match gate (using the user's configured minimum).
  const match = await computeAndStoreMatch(resumeId, jobTargetId);
  const minScore = Math.max(pref.minMatchScore, env.SKILL_MATCH_THRESHOLD);
  // Exact integer gate (no rounding), and never pass a job flagged for review.
  const passes =
    !match.needsReview && meetsSkillThreshold(match.matchedCount, match.requiredCount, minScore);
  if (!passes) {
    await db.application.update({
      where: { id: application.id },
      data: {
        status: "SKIPPED",
        failureReason: match.needsReview
          ? "Job requirements need review before applying"
          : `Match ${match.matchedCount}/${match.requiredCount} (${match.score}%) below threshold ${minScore}%`,
      },
    });
    return;
  }

  // 3. Delegate to the portal adapter.
  const adapter = getAdapter(portal);
  if (!adapter || !adapter.isEnabled()) {
    await fail(application.id, `Portal adapter unavailable: ${portal}`);
    return;
  }

  const tailored = await db.tailoredResume.findFirst({
    where: { resumeId, jobTargetId },
    orderBy: { createdAt: "desc" },
  });
  const job = await db.jobTarget.findUniqueOrThrow({ where: { id: jobTargetId } });

  const outcome = await adapter.apply({
    applicationId: application.id,
    userId,
    resumeContent: tailored?.content ?? "",
    job: { externalUrl: job.sourceUrl, title: job.title, company: job.company },
  });

  // 4. Record the outcome.
  switch (outcome.status) {
    case "submitted":
      await db.application.update({
        where: { id: application.id },
        data: {
          status: "SUBMITTED",
          submittedAt: new Date(),
          externalRef: outcome.externalRef,
        },
      });
      break;
    case "awaiting_user":
      await db.application.update({
        where: { id: application.id },
        data: { status: "AWAITING_USER", failureReason: outcome.reason },
      });
      break;
    case "failed":
      await fail(application.id, outcome.reason);
      break;
  }
}

async function fail(applicationId: string, reason: string) {
  await db.application.update({
    where: { id: applicationId },
    data: { status: "FAILED", failureReason: reason },
  });
  logger.warn("Auto-apply failed", { applicationId, reason });
}

// Boot the worker when run directly.
export const autoApplyWorker = new Worker<AutoApplyJobData>(
  AUTOAPPLY_QUEUE,
  async (job) => processJob(job.data),
  { connection: redisConnection, concurrency: 3 },
);

autoApplyWorker.on("completed", (job) =>
  logger.info("Auto-apply job completed", { jobId: job.id }),
);
autoApplyWorker.on("failed", (job, err) =>
  logger.error("Auto-apply job errored", { jobId: job?.id, error: err.message }),
);

logger.info("Auto-apply worker started");
