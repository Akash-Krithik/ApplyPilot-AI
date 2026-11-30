"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { markAppliedAction, unmarkAppliedAction } from "../actions";

/**
 * One-click assisted apply: open the official application page, then record
 * it. Nothing is submitted on the user's behalf.
 */
export function ApplyPanel({
  jobId,
  applyUrl,
  eligible,
  appliedAt,
}: {
  jobId: string;
  applyUrl: string | null;
  eligible: boolean;
  appliedAt: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [opened, setOpened] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Something went wrong.");
      else router.refresh();
    });

  const btn = "rounded-md border border-current/20 px-3 py-1.5 text-sm hover:bg-current/10 disabled:opacity-50";

  if (appliedAt) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-500/30 bg-blue-500/5 p-4">
        <p className="text-sm">
          ✓ You applied on {new Date(appliedAt).toLocaleDateString()}.
        </p>
        <button type="button" className={btn} disabled={pending} onClick={() => run(() => unmarkAppliedAction(jobId))}>
          Undo
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-3 rounded-lg border border-current/10 p-4">
      <h2 className="text-sm font-semibold">Apply</h2>
      {!eligible && (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          You&apos;re below the 40% match for this job. You can still apply, but your chances are lower.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {applyUrl ? (
          <a
            href={applyUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpened(true)}
            className="rounded-md px-4 py-2 text-sm font-medium"
            style={{ background: "var(--foreground)", color: "var(--background)" }}
          >
            Open official application page ↗
          </a>
        ) : (
          <p className="text-xs opacity-60">
            No application link saved. Apply where you found this posting.
          </p>
        )}
        <button type="button" className={btn} disabled={pending} onClick={() => run(() => markAppliedAction(jobId))}>
          {pending ? "Saving…" : opened ? "Done — mark as applied" : "Mark as applied"}
        </button>
      </div>
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </section>
  );
}
