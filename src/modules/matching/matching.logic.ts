/**
 * Pure skill-match scoring — no DB, no env, no side effects.
 *
 * Kept infra-free so it's trivially unit-testable and reusable on both the
 * server and (if needed) the client. The orchestration/persistence layer lives
 * in matching.service.ts.
 */

/** Product default: a candidate must cover at least 40% of a role's skills. */
export const DEFAULT_SKILL_MATCH_THRESHOLD = 40;

/**
 * Bump when gate semantics change so stored results can be told apart.
 * v2: integer gate (no rounding before comparison) + de-duplicated skills.
 */
export const MATCH_RULE_VERSION = 2;

export interface MatchResult {
  score: number; // 0–100, rounded — for DISPLAY only, never for gating
  matchedSkills: string[];
  missingSkills: string[];
  matchedCount: number;
  requiredCount: number;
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
 * The gate itself, in integer arithmetic so there is no rounding at the
 * boundary: 19/48 (39.58%) fails, 2/5 (exactly 40%) passes.
 */
export function meetsSkillThreshold(
  matched: number,
  required: number,
  threshold: number = DEFAULT_SKILL_MATCH_THRESHOLD,
): boolean {
  if (required <= 0) return false;
  return 100 * matched >= threshold * required;
}

/**
 * Compare a resume's skills against a role's required skills and score the fit.
 *
 * Required skills are de-duplicated by normalized form ("Node.js" and "nodejs"
 * count once) and blank entries are ignored, so a sloppy job posting can't
 * inflate or deflate the denominator.
 */
export function scoreMatch(
  resumeSkills: string[],
  requiredSkills: string[],
  threshold: number = DEFAULT_SKILL_MATCH_THRESHOLD,
): MatchResult {
  const have = new Set(resumeSkills.map(normalizeSkill).filter(Boolean));

  const seen = new Set<string>();
  const matched: string[] = [];
  const missing: string[] = [];

  for (const req of requiredSkills) {
    const key = normalizeSkill(req);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (have.has(key)) matched.push(req);
    else missing.push(req);
  }

  const requiredCount = seen.size;
  const matchedCount = matched.length;
  const score = requiredCount === 0 ? 0 : Math.round((matchedCount / requiredCount) * 100);

  return {
    score,
    matchedSkills: matched,
    missingSkills: missing,
    matchedCount,
    requiredCount,
    meetsThreshold: meetsSkillThreshold(matchedCount, requiredCount, threshold),
  };
}
