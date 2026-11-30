import type { JobOrigin } from "@prisma/client";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { runStep, sha256 } from "@/lib/workflow";
import { ALIAS_VERSION } from "@/modules/matching/aliases";
import { computeAndStoreMatch } from "@/modules/matching/matching.service";
import { extractRequirements, extractorModelId, EXTRACTOR_VERSION } from "./requirements";
import { postingAnalysisSchema } from "./jobs.types";
import { findApplyEmail } from "./discovery/filter";
import type { JobEvaluation } from "./jobs.groups";

/**
 * Job targets: posting text -> extract requirements (cheap model, once per
 * unique text) -> store -> score against the user's latest analyzed resume.
 */
export async function createJobFromDescription(
  userId: string,
  input: { description: string; title?: string; company?: string },
): Promise<string> {
  const { id } = await createJobRecord(userId, { ...input, origin: "MANUAL" });
  return id;
}

export interface JobRecordInput {
  description: string;
  title?: string;
  company?: string;
  location?: string;
  origin: JobOrigin;
  sourceId?: string;
  externalId?: string;
  applyUrl?: string;
  postedAt?: Date | null;
}

/** Shared by manual paste and automatic discovery. */
export async function createJobRecord(
  userId: string,
  input: JobRecordInput,
): Promise<{ id: string; evaluation: JobEvaluation | null }> {
  const description = input.description.trim();
  const hash = sha256(description);

  // Checkpointed: the same posting text reuses the extraction (no second AI bill).
  const { output, replayed } = await runStep(
    {
      userId,
      stepKey: `job.extract:${hash}`,
      inputHash: sha256(`${EXTRACTOR_VERSION}|${ALIAS_VERSION}|${extractorModelId()}|${hash}`),
    },
    (stepId) => extractRequirements(description, { userId, stepId }),
  );
  const analysis = postingAnalysisSchema.parse(output.analysis);
  if (replayed) logger.info("Job extraction replayed from checkpoint");

  const groups = analysis.requiredGroups;
  const job = await db.jobTarget.create({
    data: {
      userId,
      title: input.title?.trim() || analysis.title.trim() || "Untitled role",
      company: input.company?.trim() || analysis.company.trim() || null,
      location: input.location?.trim() || analysis.location.trim() || null,
      description,
      requiredSkills: groups.map((g) => g.label),
      requiredGroups: groups,
      preferredSkills: analysis.preferredSkills,
      descriptionHash: hash,
      extractorVersion: EXTRACTOR_VERSION,
      // No reliable requirements -> never auto-eligible.
      needsReview: groups.length === 0,
      origin: input.origin,
      sourceId: input.sourceId,
      externalId: input.externalId,
      applyUrl: input.applyUrl || null,
      applyEmail: findApplyEmail(description),
      postedAt: input.postedAt ?? null,
    },
    select: { id: true },
  });

  // Persist a match row for the gate; the UI recomputes live.
  const resume = await latestAnalyzedResume(userId);
  const evaluation = resume ? await computeAndStoreMatch(resume.id, job.id) : null;

  logger.info("Job target created", { jobId: job.id, groups: groups.length, origin: input.origin });
  return { id: job.id, evaluation };
}

export async function deleteJob(userId: string, jobId: string) {
  const res = await db.jobTarget.deleteMany({ where: { id: jobId, userId } }); // ownership-scoped
  if (res.count === 0) throw new Error("Job not found.");
}

/** The user's most recently analyzed resume with its skills, or null. */
export function latestAnalyzedResume(userId: string) {
  return db.resume.findFirst({
    where: { userId, status: "ANALYZED" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      fileName: true,
      title: true,
      fileUrl: true,
      mimeType: true,
      skills: { select: { skill: true } },
    },
  });
}
