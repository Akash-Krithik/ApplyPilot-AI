import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { scoreMatch } from "./matching.logic";

/**
 * Matching orchestration + persistence. The scoring itself is a pure function
 * in matching.logic.ts; this module wires it to the database and applies the
 * env-configured threshold.
 */
export { scoreMatch, type MatchResult } from "./matching.logic";

/**
 * Compute and persist the match between a stored resume and a job target.
 * Upserts so re-running is idempotent.
 */
export async function computeAndStoreMatch(resumeId: string, jobTargetId: string) {
  const [skills, job] = await Promise.all([
    db.resumeSkill.findMany({ where: { resumeId }, select: { skill: true } }),
    db.jobTarget.findUnique({ where: { id: jobTargetId } }),
  ]);

  if (!job) throw new Error(`JobTarget ${jobTargetId} not found`);

  const match = scoreMatch(
    skills.map((s) => s.skill),
    job.requiredSkills,
    env.SKILL_MATCH_THRESHOLD,
  );

  await db.skillMatch.upsert({
    where: { jobTargetId_resumeId: { jobTargetId, resumeId } },
    create: {
      jobTargetId,
      resumeId,
      matchedSkills: match.matchedSkills,
      missingSkills: match.missingSkills,
      score: match.score,
      meetsThreshold: match.meetsThreshold,
    },
    update: {
      matchedSkills: match.matchedSkills,
      missingSkills: match.missingSkills,
      score: match.score,
      meetsThreshold: match.meetsThreshold,
    },
  });

  return match;
}
