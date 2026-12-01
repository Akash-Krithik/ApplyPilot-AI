import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { BudgetExceededError } from "@/lib/ai/budget";
import { createJobRecord } from "../jobs.service";
import { MAX_DESCRIPTION_CHARS, MIN_DESCRIPTION_CHARS } from "../requirements";
import {
  fetchBoardName,
  fetchPostingDetail,
  fetchPostings,
  parseBoardUrl,
  type DiscoveredPosting,
} from "./providers";
import { matchesTargets } from "./filter";

/** Max NEW postings analyzed per run (each costs one cheap AI call in live mode). */
export const DEFAULT_MAX_NEW_PER_RUN = 25;

// ── Sources ────────────────────────────────────────────────────

export async function addJobSource(userId: string, careersUrl: string) {
  const ref = parseBoardUrl(careersUrl);
  if (!ref) {
    throw new Error(
      "That link isn't a supported job board. Use a careers page on Greenhouse, Lever, Ashby, SmartRecruiters, Workable or Recruitee (see the examples above).",
    );
  }
  // Validate by fetching once; also tells the user how many openings exist.
  const postings = await fetchPostings(ref);
  if (postings.length === 0 && ref.provider === "SMARTRECRUITERS") {
    throw new Error(
      "No jobs found for that SmartRecruiters company. The company id in the link is case-sensitive (e.g. BoschGroup).",
    );
  }
  const name = await fetchBoardName(ref);
  return db.jobSource.upsert({
    where: { userId_provider_slug: { userId, provider: ref.provider, slug: ref.slug } },
    create: { userId, provider: ref.provider, slug: ref.slug, name, lastJobCount: postings.length },
    update: { enabled: true, name, lastJobCount: postings.length, lastError: null },
  });
}

export async function removeJobSource(userId: string, sourceId: string) {
  const res = await db.jobSource.deleteMany({ where: { id: sourceId, userId } });
  if (res.count === 0) throw new Error("Source not found.");
}

// ── Preferences ────────────────────────────────────────────────

export async function saveSearchPreferences(
  userId: string,
  p: { targetRoles: string[]; targetLocations: string[]; autoFind: boolean },
) {
  const clean = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))].slice(0, 20);
  const data = {
    targetRoles: clean(p.targetRoles),
    targetLocations: clean(p.targetLocations),
    enabled: p.autoFind,
  };
  return db.autoApplyPreference.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
  });
}

// ── Discovery run ──────────────────────────────────────────────

export interface DiscoveryReport {
  sources: number;
  fetched: number;
  matchedFilters: number;
  alreadyKnown: number;
  created: number;
  eligible: number;
  deferred: number; // matched but not analyzed this run (cap or daily AI limit)
  errors: { source: string; message: string }[];
}

/**
 * Pull postings from the user's followed boards, keep those matching their
 * target roles/locations (free), analyze only NEW ones (cheap AI, capped and
 * budget-limited), and score each against the latest resume.
 */
export async function discoverJobs(
  userId: string,
  opts: { maxNew?: number } = {},
): Promise<DiscoveryReport> {
  const maxNew = opts.maxNew ?? DEFAULT_MAX_NEW_PER_RUN;
  const [sources, pref] = await Promise.all([
    db.jobSource.findMany({ where: { userId, enabled: true } }),
    db.autoApplyPreference.findUnique({ where: { userId } }),
  ]);
  const report: DiscoveryReport = {
    sources: sources.length,
    fetched: 0,
    matchedFilters: 0,
    alreadyKnown: 0,
    created: 0,
    eligible: 0,
    deferred: 0,
    errors: [],
  };
  if (sources.length === 0) return report;
  if (!pref || pref.targetRoles.length === 0) {
    report.errors.push({ source: "Settings", message: "Add at least one target role first." });
    return report;
  }

  // 1. Fetch all boards in parallel.
  const fetched = await Promise.allSettled(
    sources.map((s) => fetchPostings(s, { roles: pref.targetRoles })),
  );
  const candidates: { sourceId: string; company: string; posting: DiscoveredPosting }[] = [];
  await Promise.all(
    fetched.map(async (r, i) => {
      const s = sources[i]!;
      if (r.status === "rejected") {
        const message = r.reason instanceof Error ? r.reason.message : String(r.reason);
        report.errors.push({ source: s.name, message });
        await db.jobSource.update({ where: { id: s.id }, data: { lastError: message, lastFetchedAt: new Date() } });
        return;
      }
      report.fetched += r.value.length;
      await db.jobSource.update({
        where: { id: s.id },
        data: { lastError: null, lastFetchedAt: new Date(), lastJobCount: r.value.length },
      });
      // 2. Free pre-filter by role + location.
      for (const posting of r.value) {
        if (matchesTargets(posting, pref.targetRoles, pref.targetLocations)) {
          candidates.push({ sourceId: s.id, company: s.name, posting });
        }
      }
    }),
  );
  report.matchedFilters = candidates.length;

  // 3. Skip postings we already have.
  const known = await db.jobTarget.findMany({
    where: { userId, sourceId: { in: sources.map((s) => s.id) } },
    select: { sourceId: true, externalId: true },
  });
  const knownKeys = new Set(known.map((k) => `${k.sourceId}|${k.externalId}`));
  const fresh = candidates
    .filter((c) => !knownKeys.has(`${c.sourceId}|${c.posting.externalId}`))
    .sort((a, b) => (b.posting.postedAt?.getTime() ?? 0) - (a.posting.postedAt?.getTime() ?? 0));
  report.alreadyKnown = candidates.length - fresh.length;

  // 4. Analyze newest first, within the per-run cap and the daily AI budget.
  for (const [i, c] of fresh.entries()) {
    if (i >= maxNew) {
      report.deferred = fresh.length - i;
      break;
    }
    try {
      // Some boards (SmartRecruiters) only return descriptions per posting.
      const posting = await fetchPostingDetail(c.posting);
      c.posting = posting;
      const text = posting.description.slice(0, MAX_DESCRIPTION_CHARS);
      if (text.trim().length < MIN_DESCRIPTION_CHARS) continue;
      const { evaluation } = await createJobRecord(userId, {
        description: text,
        title: c.posting.title,
        company: c.company,
        location: c.posting.location,
        origin: "DISCOVERED",
        sourceId: c.sourceId,
        externalId: c.posting.externalId,
        applyUrl: c.posting.applyUrl,
        postedAt: c.posting.postedAt,
      });
      report.created++;
      if (evaluation?.meetsThreshold) report.eligible++;
    } catch (err) {
      if (err instanceof BudgetExceededError) {
        report.deferred = fresh.length - i;
        report.errors.push({ source: "Daily AI limit", message: err.message });
        break;
      }
      report.errors.push({
        source: c.company,
        message: `${c.posting.title}: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  logger.info("Discovery run finished", { userId, ...report, errors: report.errors.length });
  return report;
}
