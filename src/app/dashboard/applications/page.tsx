import Link from "next/link";
import { auth } from "@/auth";
import { db } from "@/lib/db";

const PORTAL_LABEL: Record<string, string> = {
  GREENHOUSE: "Company site (Greenhouse)",
  LEVER: "Company site (Lever)",
  ASHBY: "Company site (Ashby)",
  EMAIL: "Email",
  LINKEDIN: "LinkedIn",
  NAUKRI: "Naukri",
  INDEED: "Indeed",
  INTERNAL: "ApplyPilot",
  OTHER: "Other",
};

export default async function ApplicationsPage() {
  const session = await auth();
  const userId = session!.user.id;

  const apps = await db.application.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    include: { jobTarget: { select: { id: true, title: true, company: true } } },
  });
  const thisWeek = apps.filter(
    (a) => a.submittedAt && a.submittedAt.getTime() > Date.now() - 7 * 24 * 3600 * 1000,
  ).length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Applications</h1>
        <p className="mt-1 text-sm opacity-70">
          {apps.length === 0
            ? "Nothing yet. Open a job you're eligible for and apply."
            : `${apps.length} application${apps.length === 1 ? "" : "s"} · ${thisWeek} this week`}
        </p>
      </div>

      {apps.length === 0 ? (
        <Link href="/dashboard/jobs?show=eligible" className="text-sm underline">
          See jobs ready to apply →
        </Link>
      ) : (
        <ul className="divide-y divide-current/10 rounded-lg border border-current/10">
          {apps.map((a) => (
            <li key={a.id}>
              <Link
                href={`/dashboard/jobs/${a.jobTarget.id}`}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-current/5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{a.jobTarget.title}</p>
                  <p className="truncate text-xs opacity-60">
                    {[a.jobTarget.company, PORTAL_LABEL[a.portal] ?? a.portal].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="shrink-0 text-right text-xs">
                  <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-blue-700 dark:text-blue-300">
                    {a.status.toLowerCase().replace("_", " ")}
                  </span>
                  <p className="mt-1 opacity-60">{(a.submittedAt ?? a.updatedAt).toLocaleDateString()}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
