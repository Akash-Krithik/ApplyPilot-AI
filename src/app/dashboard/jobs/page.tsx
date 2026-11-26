import Link from "next/link";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { evaluateJob } from "@/modules/jobs/jobs.groups";
import { latestAnalyzedResume } from "@/modules/jobs/jobs.service";
import { NewJobForm } from "./new-job-form";
import { MatchPill } from "./match-pill";

export default async function JobsPage() {
  const session = await auth();
  const userId = session!.user.id;

  const [jobs, resume] = await Promise.all([
    db.jobTarget.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }),
    latestAnalyzedResume(userId),
  ]);
  const skills = resume?.skills.map((s) => s.skill) ?? [];

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl font-semibold">Jobs</h1>
        <p className="mt-1 text-sm opacity-70">
          Paste a job posting to see which required skills you have, which you&apos;re missing,
          and whether you pass the 40% match needed to apply.
        </p>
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

      <NewJobForm />

      <section className="space-y-3">
        <h2 className="text-sm font-semibold opacity-60">
          Your jobs{resume ? ` · matched against ${resume.fileName ?? resume.title}` : ""}
        </h2>
        {jobs.length === 0 ? (
          <p className="text-sm opacity-60">No jobs yet. Paste your first posting above.</p>
        ) : (
          <ul className="divide-y divide-current/10 rounded-lg border border-current/10">
            {jobs.map((job) => {
              const ev = evaluateJob(job, skills, env.SKILL_MATCH_THRESHOLD);
              return (
                <li key={job.id}>
                  <Link
                    href={`/dashboard/jobs/${job.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-current/5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{job.title}</p>
                      <p className="truncate text-xs opacity-60">
                        {[job.company, job.location, job.createdAt.toLocaleDateString()]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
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
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
