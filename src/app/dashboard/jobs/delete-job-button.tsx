"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteJobAction } from "./actions";

export function DeleteJobButton({ jobId }: { jobId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const btn = "rounded-md border border-current/20 px-2.5 py-1 text-xs hover:bg-current/10 disabled:opacity-50";

  return (
    <div className="flex flex-col items-end gap-1">
      {confirming ? (
        <div className="flex gap-2">
          <button
            type="button"
            className={`${btn} border-red-500/50 text-red-600 dark:text-red-400`}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await deleteJobAction(jobId);
                if (res.ok) router.push("/dashboard/jobs");
                else setError(res.error ?? "Could not delete.");
              })
            }
          >
            {pending ? "Deleting…" : "Confirm delete"}
          </button>
          <button type="button" className={btn} onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <button type="button" className={btn} onClick={() => setConfirming(true)}>
          Delete
        </button>
      )}
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
