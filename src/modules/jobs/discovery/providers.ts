import type { JobProvider } from "@prisma/client";
import { htmlToText } from "./html";

/**
 * Official, free, public job-board APIs. These are READ-ONLY listing APIs that
 * companies publish for anyone to display their openings. Submitting an
 * application through them requires the employer's own key, so we never do
 * that: the user applies on the official page (applyUrl).
 *
 *  - Greenhouse Job Board API: https://developers.greenhouse.io/job-board.html
 *  - Lever Postings API:       https://github.com/lever/postings-api
 *  - Ashby Job Posting API:    https://developers.ashbyhq.com/docs/public-job-posting-api
 */

export interface DiscoveredPosting {
  externalId: string;
  title: string;
  location: string;
  description: string; // plain text
  applyUrl: string;
  postedAt: Date | null;
}

export interface BoardRef {
  provider: JobProvider;
  slug: string;
}

const TIMEOUT_MS = 15_000;
const SLUG_RE = /^[a-zA-Z0-9_-]{1,100}$/;

/**
 * Parse a careers-page URL into a provider + board slug. Accepts e.g.
 *   https://boards.greenhouse.io/stripe
 *   https://job-boards.greenhouse.io/stripe/jobs/123
 *   https://jobs.lever.co/palantir
 *   https://jobs.ashbyhq.com/notion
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
    const embed = url.searchParams.get("for");
    ref = { provider: "GREENHOUSE", slug: embed ?? first };
  } else if (host === "jobs.lever.co") {
    ref = { provider: "LEVER", slug: first };
  } else if (host === "jobs.ashbyhq.com") {
    ref = { provider: "ASHBY", slug: first };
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

const str = (v: unknown) => (typeof v === "string" ? v : "");
const asDate = (v: unknown) => {
  const d = typeof v === "number" || typeof v === "string" ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

/** Fetch all current postings from a board, normalized. */
export async function fetchPostings(ref: BoardRef): Promise<DiscoveredPosting[]> {
  switch (ref.provider) {
    case "GREENHOUSE": {
      const data = (await getJson(
        `https://boards-api.greenhouse.io/v1/boards/${ref.slug}/jobs?content=true`,
      )) as { jobs?: Record<string, unknown>[] };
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
      const data = (await getJson(
        `https://api.lever.co/v0/postings/${ref.slug}?mode=json`,
      )) as Record<string, unknown>[];
      return (Array.isArray(data) ? data : []).map((j) => {
        const lists = Array.isArray(j.lists) ? (j.lists as { text?: string; content?: string }[]) : [];
        const listText = lists
          .map((l) => `${str(l.text)}\n${htmlToText(str(l.content))}`)
          .join("\n\n");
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
      )) as { jobs?: Record<string, unknown>[] };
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
  }
}

/** Best-effort display name for a board (falls back to the slug). */
export async function fetchBoardName(ref: BoardRef): Promise<string> {
  const pretty = ref.slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  if (ref.provider !== "GREENHOUSE") return pretty;
  try {
    const data = (await getJson(`https://boards-api.greenhouse.io/v1/boards/${ref.slug}`)) as { name?: string };
    return data.name?.trim() || pretty;
  } catch {
    return pretty;
  }
}
