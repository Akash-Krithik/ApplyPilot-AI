"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { tailorAction, togglePatchAction } from "./tailor-actions";
import type { Patch } from "@/modules/tailor/tailor.types";

interface Tailored {
  id: string;
  summary: string;
  skills: string[];
  patches: Patch[];
  modelUsed: string;
  updatedAt: string;
}

/**
 * Tailored resume: proposed summary, highlighted skills, and each bullet as
 * original vs. new wording. Every change passed fact-checks; the user can
 * restore any original with one click.
 */
export function TailorPanel({
  jobId,
  eligible,
  tailored,
}: {
  jobId: string;
  eligible: boolean;
  tailored: Tailored | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Something went wrong.");
      else router.refresh();
    });

  const primary = { background: "var(--foreground)", color: "var(--background)" };
  const changed = tailored?.patches.filter((p) => p.status === "changed") ?? [];
  const reverted = tailored?.patches.filter((p) => p.status === "reverted") ?? [];

  return (
    <section className="space-y-4 rounded-lg border border-current/10 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium">Tailored resume</h2>
          <p className="mt-1 text-sm opacity-70">
            Your resume reworded for this job. Every change is checked against your original: no new
            skills, numbers or bigger titles.
          </p>
        </div>
        {eligible && (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => tailorAction(jobId))}
            className="rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60"
            style={primary}
          >
            {pending ? "Tailoring…" : tailored ? "Regenerate" : "Create tailored resume"}
          </button>
        )}
      </div>

      {!eligible && (
        <p className="text-sm opacity-70">Available once you meet the 40% skill match for this job.</p>
      )}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {tailored && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-xs opacity-70">
            <span>
              {changed.length} change{changed.length === 1 ? "" : "s"} · {reverted.length} kept original after
              fact-check · made with {tailored.modelUsed}
            </span>
            <Link href={`/dashboard/jobs/${jobId}/tailored`} className="underline opacity-100">
              View full resume / save as PDF →
            </Link>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold opacity-60">Summary</h3>
            <p className="text-sm leading-relaxed">{tailored.summary || "—"}</p>
          </div>

          {tailored.skills.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold opacity-60">Key skills (most relevant first)</h3>
              <div className="flex flex-wrap gap-1.5">
                {tailored.skills.map((s) => (
                  <span key={s} className="rounded-full bg-current/10 px-2 py-0.5 text-xs">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}

          {tailored.patches.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold opacity-60">Bullet points</h3>
              <ul className="space-y-3">
                {tailored.patches.map((p) => (
                  <li key={p.id} className="rounded-md border border-current/10 p-3 text-sm">
                    {p.status === "changed" ? (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-wide opacity-50">Original</p>
                          <p className={p.accepted ? "opacity-60 line-through" : ""}>{p.original}</p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-wide text-green-700 dark:text-green-400">
                            New{p.requirement ? ` · for ${p.requirement}` : ""}
                          </p>
                          <p className={p.accepted ? "" : "opacity-60 line-through"}>{p.rewritten}</p>
                        </div>
                        <div className="sm:col-span-2">
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => run(() => togglePatchAction(jobId, tailored.id, p.id, !p.accepted))}
                            className="rounded-md border border-current/20 px-2.5 py-1 text-xs hover:bg-current/10 disabled:opacity-50"
                          >
                            {p.accepted ? "Restore original" : "Use new wording"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <p>{p.original}</p>
                        <p className="mt-1 text-xs opacity-60">{p.reason}</p>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
