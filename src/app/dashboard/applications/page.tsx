import Link from "next/link";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  APPLIED_STATUSES,
  OUTCOME_STATUSES,
  outcomeStats,
  type OutcomeStatus,
} from "@/modules/applications/applications.service";
import { OutcomeSelect } from "./outcome-select";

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

/** Minimum applications before showing a per-channel rate. */
const MIN_SAMPLE = 5;

export default async function ApplicationsPage() {
  const session = await auth();
  const userId = session!.user.id;

  const apps = await db.application.findMany({
    where: { userId, status: { in: APPLIED_STATUSES } },
    orderBy: { updatedAt: "desc" },
    include: { jobTarget: { select: { id: true, title: true, company: true } } },
  });
  const stats = outcomeStats(apps);
  const thisWeek = apps.filter(
    (a) => a.submittedAt && a.submittedAt.getTime() > Date.now() - 7 * 24 * 3600 * 1000,
  ).length;
  const bestChannel = stats.byPortal
    .filter((p) => p.applied >= MIN_SAMPLE)
    .sort((a, b) => b.positive / b.applied - a.positive / a.applied)[0];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Applications</h1>
        <p className="mt-1 text-sm opacity-70">
          {apps.length === 0
            ? "Nothing yet. Open a job you're eligible for and apply."
            : `${apps.length} application${apps.length === 1 ? "" : "s"} · ${thisWeek} this week. Update each one when you hear back.`}
        </p>
      </div>

      {apps.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Applied", stats.applied],
            ["Waiting for reply", stats.waiting],
            ["Interviews / offers", stats.interviews],
            ["Heard back", stats.responded],
          ].map(([label, n]) => (
            <div key={label} className="rounded-lg border border-current/10 p-4">
              <p className="text-2xl font-semibold tabular-nums">{n}</p>
              <p className="text-xs opacity-60">{label}</p>
            </div>
          ))}
        </div>
      )}

      {apps.length > 0 && (
        <p className="rounded-md bg-current/5 px-4 py-3 text-sm">
          {bestChannel
            ? `So far your best channel is ${PORTAL_LABEL[bestChannel.portal] ?? bestChannel.portal}: ${bestChannel.positive} interview${bestChannel.positive === 1 ? "" : "s"} from ${bestChannel.applied} applications.`
            : `Tips appear after ${MIN_SAMPLE}+ applications in a channel with recorded replies. Silence isn't counted as rejection.`}
        </p>
      )}

      {apps.length === 0 ? (
        <Link href="/dashboard/jobs?show=eligible" className="text-sm underline">
          See jobs ready to apply →
        </Link>
      ) : (
        <ul className="divide-y divide-current/10 rounded-lg border border-current/10">
          {apps.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <Link href={`/dashboard/jobs/${a.jobTarget.id}`} className="min-w-0 flex-1 hover:underline">
                <p className="truncate text-sm font-medium">{a.jobTarget.title}</p>
                <p className="truncate text-xs opacity-60">
                  {[a.jobTarget.company, PORTAL_LABEL[a.portal] ?? a.portal, (a.submittedAt ?? a.updatedAt).toLocaleDateString()]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </Link>
              {(OUTCOME_STATUSES as readonly string[]).includes(a.status) && (
                <OutcomeSelect id={a.id} status={a.status as OutcomeStatus} />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
