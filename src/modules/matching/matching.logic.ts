/**
 * Pure skill-match scoring — no DB, no env, no side effects.
 *
 * Kept infra-free so it's trivially unit-testable and reusable on both the
 * server and (if needed) the client. The orchestration/persistence layer lives
 * in matching.service.ts.
 */
import { SKILL_ALIASES } from "./aliases";

/** Product default: a candidate must cover at least 40% of a role's skills. */
export const DEFAULT_SKILL_MATCH_THRESHOLD = 40;

/**
 * Bump when gate semantics change so stored results can be told apart.
 * v2: integer gate (no rounding before comparison) + de-duplicated skills.
 * v3: requirement groups ("Java or Kotlin" = one requirement) + aliases.
 */
export const MATCH_RULE_VERSION = 3;

/** One required skill, satisfied by ANY of its alternatives. */
export interface SkillGroup {
  label: string; // display text, e.g. "Java or Kotlin"
  anyOf: string[]; // e.g. ["Java", "Kotlin"]
}

export interface GroupMatchResult {
  score: number; // 0–100, rounded — for DISPLAY only, never for gating
  matchedGroups: SkillGroup[];
  missingGroups: SkillGroup[];
  matchedCount: number;
  requiredCount: number;
  meetsThreshold: boolean;
  /** How many more required groups would need evidence to pass (0 if passing). */
  groupsNeededToPass: number;
}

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

/** Normalized + alias-resolved key: "Postgres" and "PostgreSQL" -> "postgresql". */
export function canonicalSkill(skill: string): string {
  const n = normalizeSkill(skill);
  return SKILL_ALIASES[n] ?? n;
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

/** Smallest matched count that passes the gate for `required` groups. */
function minMatchedToPass(required: number, threshold: number): number {
  return Math.ceil((threshold * required) / 100);
}

/**
 * Score a resume against requirement groups. A group counts once and is
 * satisfied if the resume has ANY of its alternatives. Groups with the same
 * set of alternatives are merged, and empty groups are ignored.
 */
export function scoreGroups(
  resumeSkills: string[],
  groups: SkillGroup[],
  threshold: number = DEFAULT_SKILL_MATCH_THRESHOLD,
): GroupMatchResult {
  const have = new Set(resumeSkills.map(canonicalSkill).filter(Boolean));

  const seen = new Set<string>();
  const matchedGroups: SkillGroup[] = [];
  const missingGroups: SkillGroup[] = [];

  for (const g of groups) {
    const alts = [...new Set(g.anyOf.map(canonicalSkill).filter(Boolean))].sort();
    if (alts.length === 0) continue;
    const key = alts.join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    if (alts.some((a) => have.has(a))) matchedGroups.push(g);
    else missingGroups.push(g);
  }

  const requiredCount = seen.size;
  const matchedCount = matchedGroups.length;
  const meets = meetsSkillThreshold(matchedCount, requiredCount, threshold);

  return {
    score: requiredCount === 0 ? 0 : Math.round((matchedCount / requiredCount) * 100),
    matchedGroups,
    missingGroups,
    matchedCount,
    requiredCount,
    meetsThreshold: meets,
    groupsNeededToPass:
      meets || requiredCount === 0
        ? 0
        : minMatchedToPass(requiredCount, threshold) - matchedCount,
  };
}

/**
 * Flat form: each required skill is its own group. Kept for callers that only
 * have a plain list (e.g. older JobTargets without requirement groups).
 */
export function scoreMatch(
  resumeSkills: string[],
  requiredSkills: string[],
  threshold: number = DEFAULT_SKILL_MATCH_THRESHOLD,
): MatchResult {
  const r = scoreGroups(
    resumeSkills,
    requiredSkills.map((s) => ({ label: s, anyOf: [s] })),
    threshold,
  );
  return {
    score: r.score,
    matchedSkills: r.matchedGroups.map((g) => g.label),
    missingSkills: r.missingGroups.map((g) => g.label),
    matchedCount: r.matchedCount,
    requiredCount: r.requiredCount,
    meetsThreshold: r.meetsThreshold,
  };
}

/** Which of the preferred (nice-to-have) skills the resume has. Ranking only. */
export function matchPreferred(resumeSkills: string[], preferred: string[]) {
  const have = new Set(resumeSkills.map(canonicalSkill));
  const matched: string[] = [];
  const missing: string[] = [];
  const seen = new Set<string>();
  for (const p of preferred) {
    const k = canonicalSkill(p);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    (have.has(k) ? matched : missing).push(p);
  }
  return { matched, missing };
}
