"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmSkillAction, removeConfirmedSkillAction } from "./tailor-actions";

interface Item {
  label: string;
  firstAlt: string; // skill name to store when confirmed
  confirmedByUser?: boolean;
}

/** "You have" / "Missing" lists with one-question recovery on missing skills. */
export function SkillLists({
  jobId,
  matched,
  missing,
  groupsNeededToPass,
}: {
  jobId: string;
  matched: Item[];
  missing: Item[];
  groupsNeededToPass: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const confirm = (skill: string) =>
    start(async () => {
      setError(null);
      const res = await confirmSkillAction(jobId, skill, note);
      if (!res.ok) return setError(res.error ?? "Couldn't save.");
      setOpen(null);
      setNote("");
      router.refresh();
    });

  return (
    <div className="space-y-4">
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold opacity-60">You have ({matched.length})</h3>
          {matched.length === 0 ? (
            <p className="text-sm opacity-50">None yet</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {matched.map((m) => (
                <li key={m.label} className="flex flex-wrap items-center gap-2">
                  <span className="text-green-600 dark:text-green-400">✓</span>
                  <span>{m.label}</span>
                  {m.confirmedByUser && (
                    <>
                      <span className="text-xs opacity-60">(confirmed by you)</span>
                      <button
                        type="button"
                        className="text-xs underline opacity-60 hover:opacity-100"
                        disabled={pending}
                        onClick={() =>
                          start(async () => {
                            await removeConfirmedSkillAction(jobId, m.firstAlt);
                            router.refresh();
                          })
                        }
                      >
                        undo
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold opacity-60">Missing ({missing.length})</h3>
          {missing.length === 0 ? (
            <p className="text-sm opacity-50">Nothing missing</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {missing.map((m) => (
                <li key={m.label} className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-red-600 dark:text-red-400">✗</span>
                    <span>{m.label}</span>
                    {open !== m.label && (
                      <button
                        type="button"
                        className="rounded-md border border-current/20 px-2 py-0.5 text-xs hover:bg-current/10"
                        onClick={() => {
                          setOpen(m.label);
                          setNote("");
                          setError(null);
                        }}
                      >
                        I have this
                      </button>
                    )}
                  </div>
                  {open === m.label && (
                    <div className="space-y-2 rounded-md bg-current/5 p-3">
                      <label className="block space-y-1 text-xs">
                        <span className="opacity-80">
                          Where have you used {m.firstAlt}? One or two sentences (project, job, what you did).
                        </span>
                        <textarea
                          id={`confirm-${m.label}`}
                          rows={2}
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          className="w-full rounded-md border border-current/20 bg-transparent px-2 py-1 text-sm"
                        />
                      </label>
                      <p className="text-xs opacity-60">
                        Only confirm skills you&apos;ve really used; interviewers may ask about them.
                      </p>
                      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => confirm(m.firstAlt)}
                          className="rounded-md px-3 py-1 text-xs font-medium disabled:opacity-60"
                          style={{ background: "var(--foreground)", color: "var(--background)" }}
                        >
                          {pending ? "Saving…" : "Confirm"}
                        </button>
                        <button type="button" className="rounded-md border border-current/20 px-3 py-1 text-xs" onClick={() => setOpen(null)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {groupsNeededToPass > 0 && missing.length > 0 && (
            <p className="text-xs opacity-60">
              Confirming {groupsNeededToPass} of these would make you eligible.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
