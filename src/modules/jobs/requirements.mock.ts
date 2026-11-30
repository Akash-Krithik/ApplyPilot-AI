import type { PostingAnalysis, RequirementGroup } from "./jobs.types";
import { appearsIn } from "./text-match";

/**
 * Deterministic requirement extraction for AI_MODE=mock. Scans for known skill
 * names, treats anything after a "nice to have / preferred / bonus" heading as
 * preferred, and groups "A or B" / "A/B" into one requirement. Never calls Claude.
 */
const KNOWN_SKILLS = [
  "TypeScript", "JavaScript", "Python", "Java", "Kotlin", "Go", "Rust", "C#", "C++",
  "Ruby", "PHP", "Swift", "Scala", "SQL", "React", "Angular", "Vue.js", "Next.js",
  "Node.js", "Express", "Django", "Flask", "FastAPI", "Spring Boot", ".NET",
  "PostgreSQL", "MySQL", "MongoDB", "Redis", "Kafka", "GraphQL", "REST APIs",
  "Docker", "Kubernetes", "Terraform", "AWS", "GCP", "Azure", "Git", "CI/CD",
  "Linux", "Tailwind CSS", "HTML", "CSS", "Machine Learning", "Prisma",
];

const PREFERRED_MARKER =
  /^.*\b(nice[- ]to[- ]have|good[- ]to[- ]have|preferred|bonus|a plus|desirable|optional)\b.*$/im;

export function mockExtractRequirements(text: string): PostingAnalysis {
  const marker = text.search(PREFERRED_MARKER);
  const requiredPart = marker === -1 ? text : text.slice(0, marker);
  const preferredPart = marker === -1 ? "" : text.slice(marker);
  const lines = text.split(/\r?\n/);

  const required = KNOWN_SKILLS.filter((s) => appearsIn(s, requiredPart));
  const preferred = KNOWN_SKILLS.filter(
    (s) => !required.includes(s) && appearsIn(s, preferredPart),
  );

  // Group "A or B" / "A/B" pairs among required skills.
  const grouped = new Set<string>();
  const groups: RequirementGroup[] = [];
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const a of required) {
    for (const b of required) {
      if (a === b || grouped.has(a) || grouped.has(b)) continue;
      if (new RegExp(`${esc(a)}\\s*(?:or|/)\\s*${esc(b)}`, "i").test(requiredPart)) {
        grouped.add(a).add(b);
        groups.push({ label: `${a} or ${b}`, anyOf: [a, b], quote: "" });
      }
    }
  }
  for (const s of required) {
    if (grouped.has(s)) continue;
    const line = lines.find((l) => appearsIn(s, l))?.trim() ?? "";
    groups.push({ label: s, anyOf: [s], quote: line.slice(0, 200) });
  }

  const firstLine = lines.find((l) => l.trim())?.trim() ?? "";
  return {
    title: firstLine.length <= 80 ? firstLine : "",
    company: "",
    location: "",
    requiredGroups: groups,
    preferredSkills: preferred,
  };
}
