import type { DiscoveredPosting } from "./providers";

/**
 * Free pre-filter run BEFORE any AI call: keep only postings whose title
 * mentions one of the target roles and whose location matches one of the
 * target locations (if any are set). Pure, so it is unit-tested.
 */
export function matchesTargets(
  p: Pick<DiscoveredPosting, "title" | "location">,
  targetRoles: string[],
  targetLocations: string[],
): boolean {
  const roles = targetRoles.map((r) => r.trim().toLowerCase()).filter(Boolean);
  if (roles.length === 0) return false; // no roles set -> nothing to look for
  const title = ` ${p.title.toLowerCase()} `;
  const roleOk = roles.some((r) => wordIncludes(title, r));
  if (!roleOk) return false;

  const locs = targetLocations.map((l) => l.trim().toLowerCase()).filter(Boolean);
  if (locs.length === 0) return true;
  const loc = ` ${p.location.toLowerCase()} `;
  return locs.some((l) => wordIncludes(loc, l));
}

/** Whole-word, case-insensitive containment ("engineer" matches "Senior Engineer"). */
function wordIncludes(haystack: string, needle: string): boolean {
  const esc = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${esc}($|[^a-z0-9])`, "i").test(haystack);
}

/** First email address in a posting that looks like an application address. */
export function findApplyEmail(text: string): string | null {
  const emails = text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? [];
  const bad = /^(no-?reply|donotreply|privacy|legal|security|abuse|support)@/i;
  const found = emails.find((e) => !bad.test(e));
  return found ? found.toLowerCase() : null;
}
