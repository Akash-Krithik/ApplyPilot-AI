import Link from "next/link";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { boardPageUrl } from "@/modules/jobs/discovery/providers";
import { AddSourceForm, PrefsForm, RemoveSourceButton, RunDiscoveryButton } from "./forms";
import { GmailSection } from "./gmail-section";

const PROVIDER_LABEL = {
  GREENHOUSE: "Greenhouse",
  LEVER: "Lever",
  ASHBY: "Ashby",
  SMARTRECRUITERS: "SmartRecruiters",
  WORKABLE: "Workable",
  RECRUITEE: "Recruitee",
} as const;

export default async function JobSourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ gmail?: string; gmail_error?: string }>;
}) {
  const { gmail, gmail_error } = await searchParams;
  const session = await auth();
  const userId = session!.user.id;

  const [pref, sources] = await Promise.all([
    db.autoApplyPreference.findUnique({ where: { userId } }),
    db.jobSource.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
  ]);
  const hasRoles = (pref?.targetRoles.length ?? 0) > 0;

  return (
    <div className="space-y-10">
      <div>
        <Link href="/dashboard/jobs" className="text-sm underline opacity-70 hover:opacity-100">
          ← Back to jobs
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Find jobs automatically</h1>
        <p className="mt-1 max-w-2xl text-sm opacity-70">
          ApplyPilot reads the official public job boards of companies you follow, keeps the roles you
          want, and checks each against your resume. You apply on the company&apos;s own page in one
          click. Free, and allowed by each board.
        </p>
      </div>

      <section className="space-y-4 rounded-lg border border-current/10 p-6">
        <h2 className="text-lg font-medium">1. What you&apos;re looking for</h2>
        <PrefsForm
          roles={pref?.targetRoles ?? []}
          locations={pref?.targetLocations ?? []}
          autoFind={pref?.enabled ?? false}
        />
      </section>

      <section className="space-y-4 rounded-lg border border-current/10 p-6">
        <div>
          <h2 className="text-lg font-medium">2. Companies to follow</h2>
          <p className="mt-1 text-sm opacity-70">
            Paste a company&apos;s careers page link. Tip: open the company&apos;s &quot;Careers&quot; page
            and click any job. If the address looks like one of these, it works:
          </p>
          <ul className="mt-2 grid gap-x-6 gap-y-1 text-xs opacity-70 sm:grid-cols-2">
            <li><code>boards.greenhouse.io/stripe</code></li>
            <li><code>jobs.lever.co/palantir</code></li>
            <li><code>jobs.ashbyhq.com/notion</code></li>
            <li><code>jobs.smartrecruiters.com/BoschGroup</code></li>
            <li><code>apply.workable.com/huggingface</code></li>
            <li><code>bunq.recruitee.com</code></li>
          </ul>
        </div>
        <AddSourceForm />
        {sources.length > 0 && (
          <ul className="divide-y divide-current/10 rounded-lg border border-current/10">
            {sources.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <a href={boardPageUrl(s)} target="_blank" rel="noopener noreferrer" className="text-sm font-medium hover:underline">
                    {s.name}
                  </a>
                  <p className="text-xs opacity-60">
                    {PROVIDER_LABEL[s.provider]} · {s.lastJobCount} open jobs
                    {s.lastFetchedAt ? ` · checked ${s.lastFetchedAt.toLocaleString()}` : ""}
                  </p>
                  {s.lastError && <p className="text-xs text-red-600 dark:text-red-400">{s.lastError}</p>}
                </div>
                <RemoveSourceButton sourceId={s.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-4 rounded-lg border border-current/10 p-6">
        <h2 className="text-lg font-medium">3. Search</h2>
        {!hasRoles || sources.length === 0 ? (
          <p className="text-sm opacity-70">Add at least one role and one company above first.</p>
        ) : (
          <p className="text-sm opacity-70">
            Checks every followed company now. New matching jobs are analyzed (up to 25 per run) and
            scored against your latest resume.
          </p>
        )}
        <RunDiscoveryButton disabled={!hasRoles || sources.length === 0} />
      </section>

      <GmailSection userId={userId} status={gmail} error={gmail_error?.slice(0, 300)} />
    </div>
  );
}
