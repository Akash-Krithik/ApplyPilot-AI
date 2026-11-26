"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteResumeAction, retryResumeAction } from "./actions";

/**
 * Retry (failed resumes only) and Delete controls. Delete asks for a second
 * click instead of a browser dialog, so it can't be triggered by accident.
 */
export function ResumeActions({
  resumeId,
  canRetry,
  redirectAfterDelete,
}: {
  resumeId: string;
  canRetry: boolean;
  redirectAfterDelete?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<"retry" | "delete" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = (kind: "retry" | "delete") => {
    setError(null);
    setBusy(kind);
    startTransition(async () => {
      const res = kind === "retry" ? await retryResumeAction(resumeId) : await deleteResumeAction(resumeId);
      setBusy(null);
      setConfirming(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (kind === "delete" && redirectAfterDelete) router.push(redirectAfterDelete);
      else router.refresh();
    });
  };

  const btn = "rounded-md border border-current/20 px-2.5 py-1 text-xs hover:bg-current/10 disabled:opacity-50";

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        {canRetry && (
          <button type="button" className={btn} disabled={pending} onClick={() => run("retry")}>
            {busy === "retry" ? "Retrying…" : "Retry"}
          </button>
        )}
        {confirming ? (
          <>
            <button
              type="button"
              className={`${btn} border-red-500/50 text-red-600 dark:text-red-400`}
              disabled={pending}
              onClick={() => run("delete")}
            >
              {busy === "delete" ? "Deleting…" : "Confirm delete"}
            </button>
            <button type="button" className={btn} disabled={pending} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" className={btn} disabled={pending} onClick={() => setConfirming(true)}>
            Delete
          </button>
        )}
      </div>
      {error && <p className="max-w-xs text-right text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
