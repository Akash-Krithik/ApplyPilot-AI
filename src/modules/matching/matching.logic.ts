/**
 * Pure skill-match scoring — no DB, no env, no side effects.
 *
 * Kept infra-free so it's trivially unit-testable and reusable on both the
 * server and (if needed) the client. The orchestration/persistence layer lives
 * in matching.service.ts.
 */

/** Product default: a candidate must cover at least 40% of a role's skills. */
export const DEFAULT_SKILL_MATCH_THRESHOLD = 40;

export interface MatchResult {
  score: number; // 0–100
  matchedSkills: string[];
  missingSkills: string[];
  meetsThreshold: boolean;
}

/**
 * Normalize a skill for comparison: lowercase and strip everything except
 * letters, digits, and the `+`/`#` that distinguish real skills (c++, c#).
 * Dots and spaces are removed so "Node.js" matches "nodejs" and "node js".
 */
export function normalizeSkill(skill: string): string {
  return skill.toLowerCase().replace(/[^a-z0-9+#]/g, "");
}

/**
 * Compare a resume's skills against a role's required skills and score the fit.
 */
export function scoreMatch(
  resumeSkills: string[],
  requiredSkills: string[],
  threshold: number = DEFAULT_SKILL_MATCH_THRESHOLD,
): MatchResult {
  if (requiredSkills.length === 0) {
    return { score: 0, matchedSkills: [], missingSkills: [], meetsThreshold: false };
  }

  const have = new Set(resumeSkills.map(normalizeSkill));
  const matched: string[] = [];
  const missing: string[] = [];

  for (const req of requiredSkills) {
    if (have.has(normalizeSkill(req))) matched.push(req);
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
