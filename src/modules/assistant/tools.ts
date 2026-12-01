import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { rateLimit } from "@/lib/rate-limit";
import { evaluateJob } from "@/modules/jobs/jobs.groups";
import { latestAnalyzedResume } from "@/modules/jobs/jobs.service";
import { discoverJobs, saveSearchPreferences } from "@/modules/jobs/discovery/discovery.service";
import { generateTailoredResume } from "@/modules/tailor/tailor.service";
import { APPLIED_STATUSES, markApplied, setOutcome } from "@/modules/applications/applications.service";
import { getEntitlements, monthlyUsage } from "@/modules/plans/entitlements";

/**
 * Tools the assistant can use. Every tool is scoped to ONE user (the userId is
 * bound by the caller from the authenticated session or verified WhatsApp
 * number, never taken from the model). No tool submits applications anywhere:
 * the user always applies on the official page.
 */

const app = (path: string) => `${env.APP_URL.replace(/\/$/, "")}${path}`;
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object" as const,
  additionalProperties: false,
  properties,
  required,
});

export const TOOLS: Anthropic.Tool[] = [
  {
    name: "get_overview",
    description: "The user's plan, monthly usage vs limits, resume status, search settings and counts of ready jobs and applications. Call this first when unsure.",
    input_schema: obj({}),
    strict: true,
  },
  {
    name: "list_ready_jobs",
    description: "Jobs the user qualifies for (40%+ skill match) and hasn't applied to yet, best match first.",
    input_schema: obj({ limit: { type: "integer", description: "1-10" } }, ["limit"]),
    strict: true,
  },
  {
    name: "get_job",
    description: "Details for one job: skills the user has / is missing, eligibility, official apply link, whether already applied or tailored.",
    input_schema: obj({ job_id: { type: "string" } }, ["job_id"]),
    strict: true,
  },
  {
    name: "find_new_jobs",
    description: "Search the user's followed company job boards right now for new matching jobs. Limited to a few runs per day.",
    input_schema: obj({}),
    strict: true,
  },
  {
    name: "update_search",
    description: "Change which roles and locations to search for. Replaces the current lists.",
    input_schema: obj(
      {
        roles: { type: "array", items: { type: "string" }, description: "Job titles, e.g. Backend Engineer" },
        locations: { type: "array", items: { type: "string" }, description: "Cities/countries or Remote; empty = anywhere" },
      },
      ["roles", "locations"],
    ),
    strict: true,
  },
  {
    name: "tailor_resume",
    description: "Create a fact-checked tailored resume for a job the user qualifies for. Returns a link to view/download it.",
    input_schema: obj({ job_id: { type: "string" } }, ["job_id"]),
    strict: true,
  },
  {
    name: "mark_applied",
    description: "Record that the USER has applied to a job (only after they confirm they submitted it themselves).",
    input_schema: obj({ job_id: { type: "string" } }, ["job_id"]),
    strict: true,
  },
  {
    name: "list_applications",
    description: "The user's recent applications with their status.",
    input_schema: obj({}),
    strict: true,
  },
  {
    name: "update_application",
    description: "Record what happened with an application.",
    input_schema: obj(
      {
        job_id: { type: "string" },
        status: { type: "string", enum: ["SUBMITTED", "INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN"] },
      },
      ["job_id", "status"],
    ),
    strict: true,
  },
];

type ToolResult = Record<string, unknown>;

async function readyJobs(userId: string) {
  const [resume, jobs, apps] = await Promise.all([
    latestAnalyzedResume(userId),
    db.jobTarget.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 300 }),
    db.application.findMany({ where: { userId, status: { in: APPLIED_STATUSES } }, select: { jobTargetId: true } }),
  ]);
  const applied = new Set(apps.map((a) => a.jobTargetId));
  const skills = resume?.skills.map((s) => s.skill) ?? [];
  return jobs
    .filter((j) => !applied.has(j.id))
    .map((j) => ({ j, ev: evaluateJob(j, skills, env.SKILL_MATCH_THRESHOLD) }))
    .filter((x) => x.ev.meetsThreshold)
    .sort((a, b) => b.ev.score - a.ev.score);
}

async function ownedJob(userId: string, jobId: string) {
  const job = await db.jobTarget.findFirst({ where: { id: jobId, userId } });
  if (!job) throw new Error("No job with that id in your list. Use list_ready_jobs to get valid ids.");
  return job;
}

export async function runTool(userId: string, name: string, rawInput: unknown): Promise<ToolResult> {
  const input = (rawInput ?? {}) as Record<string, unknown>;
  switch (name) {
    case "get_overview": {
      const [ent, usage, resume, pref, sources, ready, apps] = await Promise.all([
        getEntitlements(userId),
        monthlyUsage(userId),
        latestAnalyzedResume(userId),
        db.autoApplyPreference.findUnique({ where: { userId } }),
        db.jobSource.count({ where: { userId } }),
        readyJobs(userId),
        db.application.groupBy({ by: ["status"], where: { userId, status: { in: APPLIED_STATUSES } }, _count: true }),
      ]);
      return {
        plan: ent.label,
        applications_this_month: `${usage.applications}${ent.monthlyApplications !== null ? ` of ${ent.monthlyApplications} free` : " (unlimited)"}`,
        tailored_resumes_this_month: `${usage.tailors}${ent.monthlyTailors !== null ? ` of ${ent.monthlyTailors} free` : " (unlimited)"}`,
        resume: resume ? `analyzed (${resume.fileName ?? resume.title})` : "none uploaded yet",
        search_roles: pref?.targetRoles ?? [],
        search_locations: pref?.targetLocations ?? [],
        companies_followed: sources,
        auto_find_every_morning: pref?.enabled ?? false,
        ready_to_apply: ready.length,
        applications_by_status: Object.fromEntries(apps.map((a) => [a.status, a._count])),
        links: { dashboard: app("/dashboard"), upgrade: app("/dashboard/billing"), settings: app("/dashboard/jobs/sources") },
      };
    }
    case "list_ready_jobs": {
      const limit = Math.min(Math.max(Number(input.limit) || 5, 1), 10);
      const ready = await readyJobs(userId);
      return {
        total: ready.length,
        jobs: ready.slice(0, limit).map(({ j, ev }) => ({
          job_id: j.id,
          title: j.title,
          company: j.company,
          location: j.location,
          match: `${ev.matchedCount}/${ev.requiredCount} required skills (${ev.score}%)`,
        })),
      };
    }
    case "get_job": {
      const job = await ownedJob(userId, String(input.job_id));
      const resume = await latestAnalyzedResume(userId);
      const ev = evaluateJob(job, resume?.skills.map((s) => s.skill) ?? [], env.SKILL_MATCH_THRESHOLD);
      const [application, tailored] = await Promise.all([
        db.application.findFirst({ where: { userId, jobTargetId: job.id, status: { in: APPLIED_STATUSES } } }),
        db.tailoredResume.findFirst({ where: { jobTargetId: job.id, resume: { userId } }, select: { id: true } }),
      ]);
      return {
        job_id: job.id,
        title: job.title,
        company: job.company,
        location: job.location,
        eligible: ev.meetsThreshold,
        match: `${ev.matchedCount}/${ev.requiredCount} (${ev.score}%)`,
        has: ev.matchedGroups.map((g) => g.label),
        missing: ev.missingGroups.map((g) => g.label),
        more_needed_to_qualify: ev.groupsNeededToPass,
        apply_on_official_page: job.applyUrl ?? "not saved - apply where the user found it",
        apply_by_email_to: job.applyEmail,
        applied: application ? application.status : false,
        tailored_resume: tailored ? app(`/dashboard/jobs/${job.id}/tailored`) : null,
        open_in_app: app(`/dashboard/jobs/${job.id}`),
      };
    }
    case "find_new_jobs": {
      await rateLimit(`assistant:find:${userId}`, 3, 24 * 3600);
      const r = await discoverJobs(userId, { maxNew: 10 });
      return {
        companies_checked: r.sources,
        openings_checked: r.fetched,
        matching_roles: r.matchedFilters,
        new_jobs_added: r.created,
        new_jobs_you_qualify_for: r.eligible,
        more_next_run: r.deferred,
        problems: r.errors.slice(0, 3).map((e) => `${e.source}: ${e.message}`),
        hint: r.sources === 0 ? `Follow companies first: ${app("/dashboard/jobs/sources")}` : undefined,
      };
    }
    case "update_search": {
      const parsed = z.object({ roles: z.array(z.string()), locations: z.array(z.string()) }).parse(input);
      const pref = await db.autoApplyPreference.findUnique({ where: { userId }, select: { enabled: true } });
      const saved = await saveSearchPreferences(userId, {
        targetRoles: parsed.roles,
        targetLocations: parsed.locations,
        autoFind: pref?.enabled ?? false,
      });
      return { roles: saved.targetRoles, locations: saved.targetLocations };
    }
    case "tailor_resume": {
      const job = await ownedJob(userId, String(input.job_id));
      await generateTailoredResume(userId, job.id);
      const t = await db.tailoredResume.findFirst({
        where: { jobTargetId: job.id, resume: { userId } },
        select: { patches: true },
      });
      const patches = (t?.patches as { status: string }[] | null) ?? [];
      return {
        done: true,
        lines_improved: patches.filter((p) => p.status === "changed").length,
        kept_original_after_fact_check: patches.filter((p) => p.status === "reverted").length,
        view_and_download: app(`/dashboard/jobs/${job.id}/tailored`),
      };
    }
    case "mark_applied": {
      const job = await ownedJob(userId, String(input.job_id));
      await markApplied(userId, job.id);
      return { recorded: true, job: job.title };
    }
    case "list_applications": {
      const apps = await db.application.findMany({
        where: { userId, status: { in: APPLIED_STATUSES } },
        orderBy: { updatedAt: "desc" },
        take: 10,
        include: { jobTarget: { select: { id: true, title: true, company: true } } },
      });
      return {
        applications: apps.map((a) => ({
          job_id: a.jobTarget.id,
          title: a.jobTarget.title,
          company: a.jobTarget.company,
          status: a.status,
          applied_on: a.submittedAt?.toISOString().slice(0, 10),
        })),
      };
    }
    case "update_application": {
      const job = await ownedJob(userId, String(input.job_id));
      const a = await db.application.findFirst({ where: { userId, jobTargetId: job.id, status: { in: APPLIED_STATUSES } } });
      if (!a) throw new Error("That job isn't marked as applied yet.");
      const status = z.enum(["SUBMITTED", "INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN"]).parse(input.status);
      await setOutcome(userId, a.id, status);
      return { updated: true, job: job.title, status };
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
