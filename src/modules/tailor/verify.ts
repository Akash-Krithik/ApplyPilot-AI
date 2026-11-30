import { appearsIn } from "@/modules/jobs/text-match";
import type { Patch } from "./tailor.types";

/**
 * Deterministic fact-checks for tailored resume text. These run on every
 * rewrite (free) before any AI fact-check, and a failure always restores the
 * original wording. The goal: the tailored resume may reword and reorder, but
 * never claim anything the original resume doesn't support.
 */

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Words that raise ownership/seniority. "Contributed to" must not become "Led". */
const ESCALATION =
  /\b(led|lead|leading|managed|manager|owned|headed|spearheaded|architected|directed|oversaw|supervised|founded|principal|head of)\b/i;

/** Numbers, percentages, money and durations ("40%", "3.5x", "$2M", "5+ years"). */
function numbers(s: string): string[] {
  return (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, ""));
}

export interface CheckResult {
  ok: boolean;
  reason: string;
}

/** Is `original` really a passage from the resume? */
export function isGrounded(original: string, resumeText: string): boolean {
  const o = norm(original);
  return o.length >= 12 && norm(resumeText).includes(o);
}

export function checkRewrite(
  original: string,
  rewritten: string,
  resumeText: string,
  knownSkills: string[],
): CheckResult {
  const r = rewritten.trim();
  if (!r) return { ok: false, reason: "Empty rewrite." };
  if (r.length > Math.max(original.length * 2.5, 200)) {
    return { ok: false, reason: "Rewrite is much longer than the original." };
  }

  const origNums = new Set(numbers(original));
  const newNum = numbers(r).find((n) => !origNums.has(n));
  if (newNum) return { ok: false, reason: `Adds a number (${newNum}) that isn't in the original.` };

  if (ESCALATION.test(r) && !ESCALATION.test(original)) {
    const word = r.match(ESCALATION)?.[0] ?? "";
    return { ok: false, reason: `Raises your role ("${word}") beyond what the original says.` };
  }

  const added = knownSkills.find(
    (s) => appearsIn(s, r) && !appearsIn(s, original) && !appearsIn(s, resumeText),
  );
  if (added) return { ok: false, reason: `Mentions ${added}, which isn't anywhere in your resume.` };

  return { ok: true, reason: "" };
}

/** Summary may only use numbers and skills that appear somewhere in the resume. */
export function checkSummary(summary: string, resumeText: string, knownSkills: string[]): CheckResult {
  const s = summary.trim();
  if (s.length < 20) return { ok: false, reason: "Summary too short." };
  if (s.length > 900) return { ok: false, reason: "Summary too long." };
  const resumeNums = new Set(numbers(resumeText));
  const n = numbers(s).find((x) => !resumeNums.has(x));
  if (n) return { ok: false, reason: `Summary uses a number (${n}) not found in your resume.` };
  const skill = knownSkills.find((k) => appearsIn(k, s) && !appearsIn(k, resumeText));
  if (skill) return { ok: false, reason: `Summary mentions ${skill}, which isn't in your resume.` };
  return { ok: true, reason: "" };
}

/** Keep only highlighted skills that actually appear in the resume. */
export function groundedSkills(skills: string[], resumeText: string, extra: string[] = []): string[] {
  const seen = new Set<string>();
  return skills
    .map((s) => s.trim())
    .filter((s) => {
      const k = s.toLowerCase();
      if (!s || seen.has(k)) return false;
      seen.add(k);
      return appearsIn(s, resumeText) || extra.some((e) => e.toLowerCase() === k);
    })
    .slice(0, 15);
}

/**
 * Final document: tailored summary + key skills on top, then the original
 * resume text with each ACCEPTED rewrite substituted in place.
 */
export function renderTailored(
  resumeText: string,
  summary: string,
  skills: string[],
  patches: Patch[],
): string {
  let body = resumeText;
  for (const p of patches) {
    if (p.status !== "changed" || !p.accepted) continue;
    body = replaceLoose(body, p.original, p.rewritten);
  }
  const head = [
    "PROFESSIONAL SUMMARY",
    summary.trim(),
    "",
    ...(skills.length ? ["KEY SKILLS", skills.join(" · "), ""] : []),
    "",
  ];
  return [...head, body.trim()].join("\n");
}

/** Replace `needle` in `hay` tolerating whitespace differences; first occurrence only. */
function replaceLoose(hay: string, needle: string, replacement: string): string {
  const parts = needle.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (parts.length === 0) return hay;
  const re = new RegExp(parts.join("\\s+"));
  return hay.replace(re, () => replacement.trim());
}
