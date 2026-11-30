import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { evaluateJob } from "@/modules/jobs/jobs.groups";
import { MatchPill } from "../match-pill";
import { DeleteJobButton } from "../delete-job-button";
import { ApplyPanel } from "./apply-panel";
import { TailorPanel } from "./tailor-panel";
import { SkillLists } from "./skill-lists";
import { patchSchema } from "@/modules/tailor/tailor.types";
import { canonicalSkill } from "@/modules/matching/matching.logic";
import { APPLIED_STATUSES } from "@/modules/applications/applications.service";
import { EmailPanel } from "./email-panel";
import { draftApplicationEmail } from "@/modules/gmail/email-apply.service";
import { gmailClient } from "@/modules/gmail/gmail.service";

export default async function JobDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ resume?: string }>;
}) {
  const [{ id }, { resume: resumeParam }] = await Promise.all([params, searchParams]);
  const session = await auth();
  const userId = session!.user.id;

  const [job, resumes, application] = await Promise.all([
    db.jobTarget.findFirst({ where: { id, userId } }), // ownership scoping
    db.resume.findMany({
      where: { userId, status: "ANALYZED" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        fileName: true,
        title: true,
        createdAt: true,
        skills: { select: { skill: true, source: true } },
      },
    }),
    db.application.findFirst({
      where: { userId, jobTargetId: id, status: { in: APPLIED_STATUSES } },
      select: { submittedAt: true },
    }),
  ]);
  if (!job) notFound();

  const [gmail, draft] = application
    ? [null, null]
    : await Promise.all([
        db.gmailConnection.findUnique({ where: { userId }, select: { email: true } }),
        draftApplicationEmail(userId, job.id),
      ]);

  const resume = resumes.find((r) => r.id === resumeParam) ?? resumes[0];
  const ev = evaluateJob(job, resume?.skills.map((s) => s.skill) ?? [], env.SKILL_MATCH_THRESHOLD);
  const threshold = env.SKILL_MATCH_THRESHOLD;
  const userConfirmed = new Set(
    (resume?.skills ?? []).filter((s) => s.source === "user").map((s) => canonicalSkill(s.skill)),
  );
  const item = (g: { label: string; anyOf: string[] }) => ({
    label: g.label,
    firstAlt: g.anyOf[0] ?? g.label,
    confirmedByUser: g.anyOf.some((a) => userConfirmed.has(canonicalSkill(a))),
  });
  const tailored = resume
    ? await db.tailoredResume.findFirst({
        where: { jobTargetId: job.id, resumeId: resume.id },
        orderBy: { createdAt: "desc" },
      })
    : null;

  return (
    <div className="space-y-8">
      <div>
        <Link href="/dashboard/jobs" className="text-sm underline opacity-70 hover:opacity-100">
          ← Back to jobs
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold">{job.title}</h1>
            <p className="mt-1 text-sm opacity-60">
              {[job.company, job.location].filter(Boolean).join(" · ") || "Company not stated"}
            </p>
          </div>
          <DeleteJobButton jobId={job.id} />
        </div>
      </div>

      {resumes.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="opacity-60">Compare with:</span>
          {resumes.map((r) => (
            <Link
              key={r.id}
              href={`/dashboard/jobs/${job.id}?resume=${r.id}`}
              className={`rounded-full border px-2.5 py-1 ${
                r.id === resume?.id ? "border-current/60 font-medium" : "border-current/20 opacity-70 hover:opacity-100"
              }`}
            >
              {r.fileName ?? r.title} · {r.createdAt.toLocaleDateString()}
            </Link>
          ))}
        </div>
      )}

      {ev.needsReview && (
        <p className="rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
          We couldn&apos;t find clear required skills in this posting, so it can&apos;t be marked
          eligible. Try pasting the full posting including the requirements section.
        </p>
      )}

      {!resume ? (
        <p className="rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
          <Link href="/dashboard/resumes" className="underline">
            Upload and analyze a resume
          </Link>{" "}
          to see your match for this job.
        </p>
      ) : (
        <section className="space-y-6 rounded-lg border border-current/10 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium">Your match</h2>
              <p className="mt-1 text-sm opacity-70">
                {ev.requiredCount === 0
                  ? "No required skills found."
                  : `Your resume shows ${ev.matchedCount} of ${ev.requiredCount} required skills.`}
                {!ev.meetsThreshold && ev.groupsNeededToPass > 0 && (
                  <>
                    {" "}
                    Show {ev.groupsNeededToPass} more on your resume to reach {threshold}%.
                  </>
                )}
              </p>
            </div>
            <MatchPill
              matched={ev.matchedCount}
              required={ev.requiredCount}
              eligible={ev.meetsThreshold}
              needsReview={ev.needsReview}
              large
            />
          </div>

          <SkillLists
            jobId={job.id}
            matched={ev.matchedGroups.map(item)}
            missing={ev.missingGroups.map(item)}
            groupsNeededToPass={ev.groupsNeededToPass}
          />

          {(ev.preferred.matched.length > 0 || ev.preferred.missing.length > 0) && (
            <div className="space-y-2 border-t border-current/10 pt-4">
              <h3 className="text-sm font-semibold opacity-60">Nice to have (doesn&apos;t affect eligibility)</h3>
              <div className="flex flex-wrap gap-1.5">
                {ev.preferred.matched.map((s) => (
                  <span key={s} className="rounded-full bg-green-500/10 px-2 py-0.5 text-xs text-green-700 dark:text-green-400">
                    ✓ {s}
                  </span>
                ))}
                {ev.preferred.missing.map((s) => (
                  <span key={s} className="rounded-full bg-current/10 px-2 py-0.5 text-xs opacity-70">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {resume && (
        <TailorPanel
          jobId={job.id}
          eligible={ev.meetsThreshold}
          tailored={
            tailored
              ? {
                  id: tailored.id,
                  summary: tailored.summary ?? "",
                  skills: tailored.skillsLine,
                  patches: patchSchema.array().catch([]).parse(tailored.patches),
                  modelUsed: tailored.modelUsed,
                  updatedAt: tailored.createdAt.toISOString(),
                }
              : null
          }
        />
      )}

      <ApplyPanel
        jobId={job.id}
        applyUrl={job.applyUrl}
        eligible={ev.meetsThreshold}
        appliedAt={application?.submittedAt?.toISOString() ?? null}
      />

      {draft && (
        <EmailPanel
          jobId={job.id}
          draft={draft}
          gmailEmail={gmail?.email ?? null}
          gmailConfigured={gmailClient() !== null}
          defaultOpen={Boolean(job.applyEmail)}
        />
      )}

      {job.description && (
        <details className="rounded-lg border border-current/10 p-4 text-sm">
          <summary className="cursor-pointer font-medium opacity-80">Original posting</summary>
          <pre className="mt-3 overflow-x-auto whitespace-pre-wrap font-sans text-xs leading-relaxed opacity-80">
            {job.description}
          </pre>
        </details>
      )}
    </div>
  );
}

