import { z } from "zod";
import {
  scoreGroups,
  matchPreferred,
  type SkillGroup,
  type GroupMatchResult,
} from "@/modules/matching/matching.logic";
import { requirementGroupSchema } from "./jobs.types";

/** The fields of a JobTarget needed to evaluate a match. */
export interface JobRequirements {
  requiredGroups: unknown; // Prisma Json
  requiredSkills: string[];
  preferredSkills: string[];
  needsReview: boolean;
}

/**
 * Read a job's requirement groups. Falls back to the flat `requiredSkills`
 * list for older rows that predate requirement groups.
 */
export function groupsFromJob(job: Pick<JobRequirements, "requiredGroups" | "requiredSkills">): SkillGroup[] {
  const parsed = z.array(requirementGroupSchema).safeParse(job.requiredGroups);
  if (parsed.success) return parsed.data.map(({ label, anyOf }) => ({ label, anyOf }));
  return job.requiredSkills.map((s) => ({ label: s, anyOf: [s] }));
}

export interface JobEvaluation extends GroupMatchResult {
  preferred: { matched: string[]; missing: string[] };
  needsReview: boolean;
}

/**
 * Evaluate a resume's skills against a job. Pure and free (no model call), so
 * the UI can recompute it on every view. A job flagged for review is never
 * eligible, whatever the arithmetic says.
 */
export function evaluateJob(
  job: JobRequirements,
  resumeSkills: string[],
  threshold: number,
): JobEvaluation {
  const r = scoreGroups(resumeSkills, groupsFromJob(job), threshold);
  return {
    ...r,
    meetsThreshold: r.meetsThreshold && !job.needsReview,
    preferred: matchPreferred(resumeSkills, job.preferredSkills),
    needsReview: job.needsReview,
  };
}
