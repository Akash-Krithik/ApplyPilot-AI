"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import {
  addSourceAction,
  removeSourceAction,
  runDiscoveryAction,
  savePrefsAction,
  type Msg,
} from "./actions";
import type { DiscoveryReport } from "@/modules/jobs/discovery/discovery.service";

const field =
  "w-full rounded-md border border-current/20 bg-transparent px-3 py-2 text-sm focus:border-current/50 focus:outline-none";
const primary = "rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60";
const primaryStyle = { background: "var(--foreground)", color: "var(--background)" };

function Note({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p className={`text-sm ${msg.ok ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
      {msg.message}
    </p>
  );
}

export function PrefsForm({
  roles,
  locations,
  autoFind,
}: {
  roles: string[];
  locations: string[];
  autoFind: boolean;
}) {
  const [msg, action, pending] = useActionState<Msg, FormData>(savePrefsAction, null);
  return (
    <form action={action} className="space-y-4">
      <label className="block space-y-1 text-sm">
        <span className="opacity-70">Roles you want (comma-separated, matched against job titles)</span>
        <input
          id="pref-roles"
          name="roles"
          defaultValue={roles.join(", ")}
          className={field}
          placeholder="Backend Engineer, Software Engineer, Full Stack Developer"
        />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="opacity-70">Locations (optional; leave empty for anywhere)</span>
        <input
          id="pref-locations"
          name="locations"
          defaultValue={locations.join(", ")}
          className={field}
          placeholder="Bengaluru, India, Remote"
        />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input id="pref-autofind" type="checkbox" name="autoFind" defaultChecked={autoFind} />
        Find new jobs automatically every morning
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={primary} style={primaryStyle}>
          {pending ? "Saving…" : "Save"}
        </button>
        <Note msg={msg} />
      </div>
    </form>
  );
}

export function AddSourceForm() {
  const [msg, action, pending] = useActionState<Msg, FormData>(addSourceAction, null);
  return (
    <form action={action} className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="source-url"
          name="url"
          required
          className={field}
          placeholder="https://boards.greenhouse.io/stripe  ·  jobs.lever.co/palantir  ·  jobs.ashbyhq.com/notion"
        />
        <button type="submit" disabled={pending} className={`${primary} shrink-0`} style={primaryStyle}>
          {pending ? "Checking…" : "Add company"}
        </button>
      </div>
      <Note msg={msg} />
    </form>
  );
}

export function RemoveSourceButton({ sourceId }: { sourceId: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => removeSourceAction(sourceId))}
      className="rounded-md border border-current/20 px-2.5 py-1 text-xs hover:bg-current/10 disabled:opacity-50"
    >
      {pending ? "Removing…" : "Remove"}
    </button>
  );
}

export function RunDiscoveryButton({ disabled }: { disabled: boolean }) {
  const [pending, start] = useTransition();
  const [report, setReport] = useState<DiscoveryReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <button
        type="button"
        disabled={disabled || pending}
        className={primary}
        style={primaryStyle}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await runDiscoveryAction();
            if (res.ok) setReport(res.report);
            else setError(res.message);
          })
        }
      >
        {pending ? "Searching job boards…" : "Find jobs now"}
      </button>
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {report && (
        <div className="space-y-1 rounded-md bg-current/5 px-4 py-3 text-sm">
          <p>
            Checked <b>{report.fetched}</b> openings at {report.sources} compan
            {report.sources === 1 ? "y" : "ies"} · <b>{report.matchedFilters}</b> match your roles
            {report.alreadyKnown > 0 ? ` (${report.alreadyKnown} already in your list)` : ""}.
          </p>
          <p>
            Added <b>{report.created}</b> new job{report.created === 1 ? "" : "s"}, of which{" "}
            <b className="text-green-700 dark:text-green-400">{report.eligible} you&apos;re eligible for</b>.
            {report.deferred > 0 && ` ${report.deferred} more will be checked on the next run.`}
          </p>
          {report.errors.length > 0 && (
            <ul className="list-disc pl-5 text-xs text-red-600 dark:text-red-400">
              {report.errors.slice(0, 5).map((e, i) => (
                <li key={i}>
                  {e.source}: {e.message}
                </li>
              ))}
            </ul>
          )}
          {report.created > 0 && (
            <Link href="/dashboard/jobs?show=eligible" className="inline-block pt-1 underline">
              See eligible jobs →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
