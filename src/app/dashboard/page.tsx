import Link from "next/link";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { evaluateJob } from "@/modules/jobs/jobs.groups";
import { latestAnalyzedResume } from "@/modules/jobs/jobs.service";
import { APPLIED_STATUSES } from "@/modules/applications/applications.service";

export default async function DashboardPage() {
  const session = await auth();
  const userId = session!.user.id;

  const [resume, jobs, apps, pref, sourceCount, sub] = await Promise.all([
    latestAnalyzedResume(userId),
    db.jobTarget.findMany({
      where: { userId },
      select: { id: true, requiredGroups: true, requiredSkills: true, preferredSkills: true, needsReview: true },
    }),
    db.application.findMany({ where: { userId, status: { in: APPLIED_STATUSES } }, select: { jobTargetId: true, status: true } }),
    db.autoApplyPreference.findUnique({ where: { userId }, select: { targetRoles: true, enabled: true } }),
    db.jobSource.count({ where: { userId } }),
    db.subscription.findUnique({ where: { userId }, select: { plan: true } }),
  ]);

  const skills = resume?.skills.map((s) => s.skill) ?? [];
  const applied = new Set(apps.map((a) => a.jobTargetId));
  const ready = resume
    ? jobs.filter((j) => !applied.has(j.id) && evaluateJob(j, skills, env.SKILL_MATCH_THRESHOLD).meetsThreshold).length
    : 0;
  const interviews = apps.filter((a) => a.status === "INTERVIEW" || a.status === "OFFER").length;

  // The single most useful next step for this user.
  const next = !resume
    ? { text: "Upload your resume to get started.", href: "/dashboard/resumes", cta: "Upload resume" }
    : (pref?.targetRoles.length ?? 0) === 0 || sourceCount === 0
      ? { text: "Tell ApplyPilot which roles you want and which companies to follow.", href: "/dashboard/jobs/sources", cta: "Set up auto-find" }
      : ready > 0
        ? { text: `${ready} job${ready === 1 ? " is" : "s are"} ready for you to apply.`, href: "/dashboard/jobs?show=eligible", cta: "Review jobs" }
        : { text: "No new eligible jobs right now. Search again or paste a job you found.", href: "/dashboard/jobs/sources", cta: "Find jobs now" };

  const tiles: [string, number | string, string][] = [
    ["Resume", resume ? "Analyzed" : "Not yet", "/dashboard/resumes"],
    ["Ready to apply", ready, "/dashboard/jobs?show=eligible"],
    ["Applied", apps.length, "/dashboard/applications"],
    ["Interviews / offers", interviews, "/dashboard/applications"],
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">
          Welcome{session?.user.name ? `, ${session.user.name}` : ""}.
        </h1>
        <p className="mt-1 text-sm opacity-70">
          Plan: <span className="font-medium">{sub?.plan ?? "FREE"}</span>
          {pref?.enabled ? " · auto-find runs every morning" : ""}
        </p>
      </div>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-current/20 p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide opacity-60">Next step</p>
          <p className="mt-1 text-base">{next.text}</p>
        </div>
        <Link
          href={next.href}
          className="rounded-md px-4 py-2 text-sm font-medium"
          style={{ background: "var(--foreground)", color: "var(--background)" }}
        >
          {next.cta}
        </Link>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map(([label, value, href]) => (
          <Link key={label} href={href} className="rounded-lg border border-current/10 p-4 hover:bg-current/5">
            <p className="text-2xl font-semibold tabular-nums">{value}</p>
            <p className="text-xs opacity-60">{label}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
