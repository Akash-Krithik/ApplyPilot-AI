import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { evaluateJob } from "@/modules/jobs/jobs.groups";
import { MATCH_RULE_VERSION } from "./matching.logic";

/**
 * Matching orchestration + persistence. The scoring itself is pure (see
 * matching.logic.ts and jobs.groups.ts); this module wires it to the database
 * and applies the env-configured threshold.
 */
export { scoreMatch, scoreGroups, type MatchResult } from "./matching.logic";

/**
 * Compute and persist the match between a stored resume and a job target.
 * Upserts so re-running is idempotent. Used by the auto-apply worker's gate.
 */
export async function computeAndStoreMatch(resumeId: string, jobTargetId: string) {
  const [skills, job] = await Promise.all([
    db.resumeSkill.findMany({ where: { resumeId }, select: { skill: true } }),
    db.jobTarget.findUnique({ where: { id: jobTargetId } }),
  ]);

  if (!job) throw new Error(`JobTarget ${jobTargetId} not found`);

  const r = evaluateJob(
    job,
    skills.map((s) => s.skill),
    env.SKILL_MATCH_THRESHOLD,
  );

  const data = {
    matchedSkills: r.matchedGroups.map((g) => g.label),
    missingSkills: r.missingGroups.map((g) => g.label),
    score: r.score,
    meetsThreshold: r.meetsThreshold,
    matchedCount: r.matchedCount,
    requiredCount: r.requiredCount,
    ruleVersion: MATCH_RULE_VERSION,
  };

  await db.skillMatch.upsert({
    where: { jobTargetId_resumeId: { jobTargetId, resumeId } },
    create: { jobTargetId, resumeId, ...data },
    update: data,
  });

  return r;
}
