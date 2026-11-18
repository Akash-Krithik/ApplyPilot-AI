import { db } from "@/lib/db";
import { env } from "@/lib/env";

/**
 * Skill-match scoring.
 *
 * Product rule: a candidate is a viable applicant for a role only if their
 * resume covers at least SKILL_MATCH_THRESHOLD (default 40%) of the role's
 * required skills. This gate feeds both the UI ("you match 62% of this role")
 * and the auto-apply worker (it never applies below the threshold).
 */

export interface MatchResult {
  score: number; // 0–100
  matchedSkills: string[];
  missingSkills: string[];
  meetsThreshold: boolean;
}

/** Normalize a skill string for comparison (lowercase, trim, de-punctuate). */
function norm(skill: string): string {
  return skill.toLowerCase().replace(/[^a-z0-9+#.]/g, "").trim();
}

/**
 * Pure scoring function — compares a resume's skills against a role's required
 * skills. Kept side-effect-free so it's trivial to unit test.
 */
export function scoreMatch(
  resumeSkills: string[],
  requiredSkills: string[],
  threshold: number = env.SKILL_MATCH_THRESHOLD,
): MatchResult {
  if (requiredSkills.length === 0) {
    return { score: 0, matchedSkills: [], missingSkills: [], meetsThreshold: false };
  }

  const have = new Set(resumeSkills.map(norm));
  const matched: string[] = [];
  const missing: string[] = [];

  for (const req of requiredSkills) {
    if (have.has(norm(req))) matched.push(req);
    else missing.push(req);
  }

  const score = Math.round((matched.length / requiredSkills.length) * 100);
  return {
    score,
    matchedSkills: matched,
    missingSkills: missing,
    meetsThreshold: score >= threshold,
  };
}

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
