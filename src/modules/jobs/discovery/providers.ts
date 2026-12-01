import type { JobProvider } from "@prisma/client";
import { htmlToText } from "./html";

/**
 * Official, free, public job-board APIs. These are READ-ONLY listing APIs that
 * companies publish so their openings can be shown on career sites. Submitting
 * an application through them needs the employer's own key, so we never do
 * that: the user applies on the official page (applyUrl).
 *
 *  - Greenhouse Job Board API:     https://developers.greenhouse.io/job-board.html
 *  - Lever Postings API:           https://github.com/lever/postings-api
 *  - Ashby Job Posting API:        https://developers.ashbyhq.com/docs/public-job-posting-api
 *  - SmartRecruiters Posting API:  https://developers.smartrecruiters.com/docs/posting-api
 *  - Workable careers widget API:  apply.workable.com/api/v1/widget/accounts/{account}
 *  - Recruitee careers API:        {company}.recruitee.com/api/offers
 *
 * Aggregator feeds were evaluated and NOT used: Remotive's terms forbid
 * showing its jobs behind a sign-up; Arbeitnow requires a fee for commercial use.
 */

export interface DiscoveredPosting {
  externalId: string;
  title: string;
  location: string;
  description: string; // plain text ("" when it must be fetched with fetchPostingDetail)
  applyUrl: string;
  postedAt: Date | null;
  /** Set when the list endpoint has no description (SmartRecruiters). */
  detailUrl?: string;
}

export interface BoardRef {
  provider: JobProvider;
  slug: string;
}

/** Optional search hints; providers with server-side search use them. */
export interface FetchContext {
  roles?: string[];
}

const TIMEOUT_MS = 15_000;
const SLUG_RE = /^[a-zA-Z0-9_-]{1,100}$/;

/**
 * Parse a careers-page URL into a provider + board slug. Accepts e.g.
 *   https://boards.greenhouse.io/stripe            https://jobs.lever.co/palantir
 *   https://jobs.ashbyhq.com/notion                https://jobs.smartrecruiters.com/BoschGroup
 *   https://careers.smartrecruiters.com/BoschGroup https://apply.workable.com/huggingface
 *   https://bunq.recruitee.com
 */
export function parseBoardUrl(input: string): BoardRef | null {
  let url: URL;
  try {
    url = new URL(input.trim().startsWith("http") ? input.trim() : `https://${input.trim()}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const first = url.pathname.split("/").filter(Boolean)[0] ?? "";

  let ref: BoardRef | null = null;
  if (host === "boards.greenhouse.io" || host === "job-boards.greenhouse.io") {
    ref = { provider: "GREENHOUSE", slug: url.searchParams.get("for") ?? first };
  } else if (host === "jobs.lever.co") {
    ref = { provider: "LEVER", slug: first };
  } else if (host === "jobs.ashbyhq.com") {
    ref = { provider: "ASHBY", slug: first };
  } else if (host === "jobs.smartrecruiters.com" || host === "careers.smartrecruiters.com") {
    ref = { provider: "SMARTRECRUITERS", slug: first }; // company id is case-sensitive
  } else if (host === "apply.workable.com") {
    ref = { provider: "WORKABLE", slug: first === "j" ? "" : first };
  } else if (/^[a-z0-9-]+\.workable\.com$/.test(host) && !host.startsWith("www.") && !host.startsWith("apply.")) {
    ref = { provider: "WORKABLE", slug: host.split(".")[0]! };
  } else if (/^[a-z0-9-]+\.recruitee\.com$/.test(host) && !host.startsWith("www.")) {
    ref = { provider: "RECRUITEE", slug: host.split(".")[0]! };
  }
  if (!ref || !SLUG_RE.test(ref.slug) || ref.slug === "embed") return null;
  return ref;
}

export function boardPageUrl(ref: BoardRef): string {
  switch (ref.provider) {
    case "GREENHOUSE":
      return `https://boards.greenhouse.io/${ref.slug}`;
    case "LEVER":
      return `https://jobs.lever.co/${ref.slug}`;
    case "ASHBY":
      return `https://jobs.ashbyhq.com/${ref.slug}`;
    case "SMARTRECRUITERS":
      return `https://careers.smartrecruiters.com/${ref.slug}`;
    case "WORKABLE":
      return `https://apply.workable.com/${ref.slug}`;
    case "RECRUITEE":
      return `https://${ref.slug}.recruitee.com`;
  }
}

/** GET JSON with one polite retry on throttling (429), server errors or timeouts. */
async function getJson(url: string, attempt = 1): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "ApplyPilot-JobDiscovery/1.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    if (attempt < 2) return retryAfter(url, attempt, 2000);
    throw new Error(`Couldn't reach the job board (${err instanceof Error ? err.name : "network error"}).`);
  }
  if (res.status === 404) throw new Error("Board not found. Check the careers page URL.");
  if ((res.status === 429 || res.status >= 500) && attempt < 2) {
    const wait = Math.min(Number(res.headers.get("retry-after")) * 1000 || 3000, 10_000);
    return retryAfter(url, attempt, wait);
  }
  if (!res.ok) throw new Error(`Job board returned HTTP ${res.status}.`);
  return res.json();
}

async function retryAfter(url: string, attempt: number, ms: number) {
  await new Promise((r) => setTimeout(r, ms));
  return getJson(url, attempt + 1);
}

type Obj = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const asDate = (v: unknown) => {
  const d = typeof v === "number" || typeof v === "string" ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};
const joinLoc = (...parts: unknown[]) =>
  parts.map((p) => str(p).trim()).filter(Boolean).join(", ");

/** Fetch current postings from a board, normalized. */
export async function fetchPostings(ref: BoardRef, ctx: FetchContext = {}): Promise<DiscoveredPosting[]> {
  switch (ref.provider) {
    case "GREENHOUSE": {
      const data = (await getJson(
        `https://boards-api.greenhouse.io/v1/boards/${ref.slug}/jobs?content=true`,
      )) as { jobs?: Obj[] };
      return (data.jobs ?? []).map((j) => ({
        externalId: String(j.id),
        title: str(j.title),
        location: str((j.location as { name?: string } | undefined)?.name),
        description: htmlToText(str(j.content)),
        applyUrl: str(j.absolute_url),
        postedAt: asDate(j.first_published ?? j.updated_at),
      }));
    }
    case "LEVER": {
      const data = (await getJson(`https://api.lever.co/v0/postings/${ref.slug}?mode=json`)) as Obj[];
      return (Array.isArray(data) ? data : []).map((j) => {
        const lists = Array.isArray(j.lists) ? (j.lists as { text?: string; content?: string }[]) : [];
        const listText = lists.map((l) => `${str(l.text)}\n${htmlToText(str(l.content))}`).join("\n\n");
        return {
          externalId: str(j.id),
          title: str(j.text),
          location: str((j.categories as { location?: string } | undefined)?.location),
          description: [str(j.descriptionPlain), listText, str(j.additionalPlain)].filter(Boolean).join("\n\n"),
          applyUrl: str(j.applyUrl) || str(j.hostedUrl),
          postedAt: asDate(j.createdAt),
        };
      });
    }
    case "ASHBY": {
      const data = (await getJson(
        `https://api.ashbyhq.com/posting-api/job-board/${ref.slug}?includeCompensation=false`,
      )) as { jobs?: Obj[] };
      return (data.jobs ?? [])
        .filter((j) => j.isListed !== false)
        .map((j) => ({
          externalId: str(j.id),
          title: str(j.title),
          location: [str(j.location), j.isRemote ? "Remote" : ""].filter(Boolean).join(" · "),
          description: str(j.descriptionPlain) || htmlToText(str(j.descriptionHtml)),
          applyUrl: str(j.applyUrl) || str(j.jobUrl),
          postedAt: asDate(j.publishedAt),
        }));
    }
    case "SMARTRECRUITERS": {
      // Big employers list thousands of jobs; search server-side by role (max 5
      // roles x 100), otherwise take the newest 100. Descriptions come later via
      // fetchPostingDetail, only for postings that pass the free pre-filter.
      const base = `https://api.smartrecruiters.com/v1/companies/${ref.slug}/postings`;
      const queries = (ctx.roles ?? []).map((r) => r.trim()).filter(Boolean).slice(0, 5);
      const pages = await Promise.all(
        (queries.length ? queries : [""]).map(
          (q) => getJson(`${base}?limit=100${q ? `&q=${encodeURIComponent(q)}` : ""}`) as Promise<{ content?: Obj[] }>,
        ),
      );
      const seen = new Set<string>();
      const out: DiscoveredPosting[] = [];
      for (const j of pages.flatMap((p) => p.content ?? [])) {
        const id = str(j.id);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const loc = (j.location ?? {}) as Obj;
        out.push({
          externalId: id,
          title: str(j.name),
          location: [joinLoc(loc.city, str(loc.country).toUpperCase()), loc.remote ? "Remote" : ""].filter(Boolean).join(" · "),
          description: "",
          applyUrl: `https://jobs.smartrecruiters.com/${ref.slug}/${id}`,
          postedAt: asDate(j.releasedDate),
          detailUrl: str(j.ref) || `${base}/${id}`,
        });
      }
      return out;
    }
    case "WORKABLE": {
      const data = (await getJson(
        `https://apply.workable.com/api/v1/widget/accounts/${ref.slug}?details=true`,
      )) as { jobs?: Obj[] };
      return (data.jobs ?? []).map((j) => ({
        externalId: str(j.shortcode) || str(j.code),
        title: str(j.title),
        location: [joinLoc(j.city, j.country), j.telecommuting ? "Remote" : ""].filter(Boolean).join(" · "),
        description: htmlToText(str(j.description)),
        applyUrl: str(j.url) || str(j.application_url),
        postedAt: asDate(j.published_on ?? j.created_at),
      }));
    }
    case "RECRUITEE": {
      const data = (await getJson(`https://${ref.slug}.recruitee.com/api/offers/`)) as { offers?: Obj[] };
      return (data.offers ?? []).map((j) => ({
        externalId: String(j.id ?? j.slug),
        title: str(j.title),
        location: [joinLoc(j.city, j.country), j.remote ? "Remote" : ""].filter(Boolean).join(" · "),
        description: [htmlToText(str(j.description)), htmlToText(str(j.requirements))].filter(Boolean).join("\n\n"),
        applyUrl: str(j.careers_url) || str(j.careers_apply_url),
        postedAt: asDate(j.published_at ?? j.created_at),
      }));
    }
  }
}

/** Fill in the description (and official URL) for list APIs without them. */
export async function fetchPostingDetail(p: DiscoveredPosting): Promise<DiscoveredPosting> {
  if (p.description || !p.detailUrl) return p;
  const j = (await getJson(p.detailUrl)) as Obj;
  const sections = ((j.jobAd as Obj | undefined)?.sections ?? {}) as Record<string, { title?: string; text?: string }>;
  const description = ["jobDescription", "qualifications", "additionalInformation", "companyDescription"]
    .map((k) => sections[k])
    .filter((s): s is { title?: string; text?: string } => Boolean(s?.text))
    .map((s) => `${s.title ? `${s.title}\n` : ""}${htmlToText(s.text ?? "")}`)
    .join("\n\n");
  return { ...p, description, applyUrl: str(j.postingUrl) || p.applyUrl };
}

/** Best-effort display name for a board (falls back to the slug). */
export async function fetchBoardName(ref: BoardRef): Promise<string> {
  const pretty = ref.slug.replace(/[-_]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\b\w/g, (c) => c.toUpperCase());
  try {
    if (ref.provider === "GREENHOUSE") {
      const d = (await getJson(`https://boards-api.greenhouse.io/v1/boards/${ref.slug}`)) as { name?: string };
      return d.name?.trim() || pretty;
    }
    if (ref.provider === "WORKABLE") {
      const d = (await getJson(`https://apply.workable.com/api/v1/widget/accounts/${ref.slug}`)) as { name?: string };
      return d.name?.trim() || pretty;
    }
    if (ref.provider === "SMARTRECRUITERS") {
      const d = (await getJson(
        `https://api.smartrecruiters.com/v1/companies/${ref.slug}/postings?limit=1`,
      )) as { content?: { company?: { name?: string } }[] };
      return d.content?.[0]?.company?.name?.trim() || pretty;
    }
  } catch {
    /* fall through */
  }
  return pretty;
}
