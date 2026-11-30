import Link from "next/link";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { evaluateJob } from "@/modules/jobs/jobs.groups";
import { latestAnalyzedResume } from "@/modules/jobs/jobs.service";
import { NewJobForm } from "./new-job-form";
import { MatchPill } from "./match-pill";
import { APPLIED_STATUSES } from "@/modules/applications/applications.service";

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>;
}) {
  const { show } = await searchParams;
  const session = await auth();
  const userId = session!.user.id;

  const [jobs, resume, applications, sourceCount] = await Promise.all([
    db.jobTarget.findMany({
      where: { userId },
      orderBy: [{ postedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    }),
    latestAnalyzedResume(userId),
    db.application.findMany({ where: { userId, status: { in: APPLIED_STATUSES } }, select: { jobTargetId: true } }),
    db.jobSource.count({ where: { userId } }),
  ]);
  const skills = resume?.skills.map((s) => s.skill) ?? [];
  const applied = new Set(applications.map((a) => a.jobTargetId));

  const rows = jobs.map((job) => ({ job, ev: evaluateJob(job, skills, env.SKILL_MATCH_THRESHOLD) }));
  const visible =
    show === "eligible" ? rows.filter((r) => r.ev.meetsThreshold && !applied.has(r.job.id)) : rows;
  const eligibleCount = rows.filter((r) => r.ev.meetsThreshold && !applied.has(r.job.id)).length;

  const tab = (active: boolean) =>
    `rounded-full border px-3 py-1 text-xs ${active ? "border-current/60 font-medium" : "border-current/20 opacity-70 hover:opacity-100"}`;

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Jobs</h1>
          <p className="mt-1 max-w-xl text-sm opacity-70">
            Paste any job posting (LinkedIn, Naukri, Indeed, anywhere) to check your match, or let
            ApplyPilot find jobs for you.
          </p>
        </div>
        <Link
          href="/dashboard/jobs/sources"
          className="rounded-md px-4 py-2 text-sm font-medium"
          style={{ background: "var(--foreground)", color: "var(--background)" }}
        >
          {sourceCount > 0 ? "Auto-find settings" : "Find jobs automatically →"}
        </Link>
      </div>

      {!resume && (
        <p className="rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
          You don&apos;t have an analyzed resume yet.{" "}
          <Link href="/dashboard/resumes" className="underline">
            Upload one first
          </Link>{" "}
          to see your match.
        </p>
      )}

      <details className="group">
        <summary className="cursor-pointer text-sm font-medium opacity-80">+ Paste a job posting</summary>
        <div className="mt-4">
          <NewJobForm />
        </div>
      </details>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold opacity-60">
            Your jobs{resume ? ` · matched against ${resume.fileName ?? resume.title}` : ""}
          </h2>
          <div className="flex gap-2">
            <Link href="/dashboard/jobs" className={tab(show !== "eligible")}>
              All ({rows.length})
            </Link>
            <Link href="/dashboard/jobs?show=eligible" className={tab(show === "eligible")}>
              Ready to apply ({eligibleCount})
            </Link>
          </div>
        </div>
        {visible.length === 0 ? (
          <p className="text-sm opacity-60">
            {show === "eligible" ? "No eligible jobs waiting. Run a search or paste a posting." : "No jobs yet."}
          </p>
        ) : (
          <ul className="divide-y divide-current/10 rounded-lg border border-current/10">
            {visible.map(({ job, ev }) => (
              <li key={job.id}>
                <Link
                  href={`/dashboard/jobs/${job.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-current/5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{job.title}</p>
                    <p className="truncate text-xs opacity-60">
                      {[
                        job.company,
                        job.location,
                        job.origin === "DISCOVERED" ? "found automatically" : null,
                        (job.postedAt ?? job.createdAt).toLocaleDateString(),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {applied.has(job.id) && (
                      <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-xs text-blue-700 dark:text-blue-300">
                        applied
                      </span>
                    )}
                    {resume ? (
                      <MatchPill
                        matched={ev.matchedCount}
                        required={ev.requiredCount}
                        eligible={ev.meetsThreshold}
                        needsReview={ev.needsReview}
                      />
                    ) : (
                      <span className="text-xs opacity-50">{ev.requiredCount} required skills</span>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
