import type { ExtractedSkill, ResumeAnalysisResult } from "./resume.types";

/**
 * Deterministic sample analysis for AI_MODE=mock.
 *
 * Lightly scans the resume text for common skill keywords so the mock feels
 * connected to the input, then fills the rest with sensible defaults. Never
 * calls Claude — used to exercise the pipeline/UI for free.
 */
const KNOWN_SKILLS: Array<{ match: RegExp; skill: string; category: ExtractedSkill["category"] }> = [
  { match: /\btypescript\b/i, skill: "TypeScript", category: "language" },
  { match: /\bjavascript\b/i, skill: "JavaScript", category: "language" },
  { match: /\bpython\b/i, skill: "Python", category: "language" },
  { match: /\bjava\b/i, skill: "Java", category: "language" },
  { match: /\bgo(lang)?\b/i, skill: "Go", category: "language" },
  { match: /\breact\b/i, skill: "React", category: "framework" },
  { match: /\bnext\.?js\b/i, skill: "Next.js", category: "framework" },
  { match: /\bnode\.?js\b/i, skill: "Node.js", category: "framework" },
  { match: /\bdjango\b/i, skill: "Django", category: "framework" },
  { match: /\bpostgres(ql)?\b/i, skill: "PostgreSQL", category: "tool" },
  { match: /\bmongo(db)?\b/i, skill: "MongoDB", category: "tool" },
  { match: /\bdocker\b/i, skill: "Docker", category: "platform" },
  { match: /\bkubernetes|k8s\b/i, skill: "Kubernetes", category: "platform" },
  { match: /\baws\b/i, skill: "AWS", category: "platform" },
  { match: /\bgraphql\b/i, skill: "GraphQL", category: "tool" },
];

export function buildMockAnalysis(rawText: string): ResumeAnalysisResult {
  const found: ExtractedSkill[] = KNOWN_SKILLS.filter((s) => s.match.test(rawText)).map((s) => ({
    skill: s.skill,
    category: s.category,
    evidence: "Detected in resume (mock).",
  }));

  const skills: ExtractedSkill[] =
    found.length > 0
      ? found
      : [
          { skill: "Communication", category: "soft", evidence: "Mock default." },
          { skill: "Problem Solving", category: "soft", evidence: "Mock default." },
        ];

  return {
    summary:
      "Sample analysis (AI mock mode). This is a deterministic placeholder used for development and testing — set AI_MODE=live with a real Anthropic key for a real assessment.",
    seniority: "mid",
    yearsExperience: 4,
    skills,
    suggestedRoles: ["Software Engineer", "Full-Stack Developer"],
    strengths: ["Hands-on technical experience", "Breadth across the stack"],
    gaps: ["Add measurable impact/metrics", "Highlight leadership or ownership"],
  };
}
