import { canonicalSkill } from "@/modules/matching/matching.logic";

/**
 * Does `phrase` appear in `text` as a whole word/phrase? Case- and
 * whitespace-insensitive, and alias-aware for skill names: "PostgreSQL" is
 * found in "...experience with Postgres...", but "Go" is NOT found in "going".
 */
export function appearsIn(phrase: string, text: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const p = norm(phrase);
  if (!p) return false;
  const t = norm(text);

  // 1. Exact phrase with word boundaries (+ and # count as word chars for c++/c#).
  const esc = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`(^|[^a-z0-9+#])${esc}($|[^a-z0-9+#])`).test(t)) return true;

  // 2. Skill-name match via canonical form over 1–3 word windows of the text,
  //    so "Node.js" ~ "NodeJS", "Spring Boot" ~ "springboot", "Postgres" ~ "PostgreSQL".
  const target = canonicalSkill(p);
  if (!target) return false;
  const words = t.split(/[\s,;:()/|]+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    for (let n = 1; n <= 3 && i + n <= words.length; n++) {
      if (canonicalSkill(words.slice(i, i + n).join("")) === target) return true;
    }
  }
  return false;
}
