"use client";

import { useTransition } from "react";
import { setOutcomeAction } from "./actions";
import type { OutcomeStatus } from "@/modules/applications/applications.service";

const LABELS: Record<OutcomeStatus, string> = {
  SUBMITTED: "Applied · no reply yet",
  INTERVIEW: "Interview",
  OFFER: "Offer",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrew",
};

export function OutcomeSelect({ id, status }: { id: string; status: OutcomeStatus }) {
  const [pending, start] = useTransition();
  return (
    <select
      id={`outcome-${id}`}
      aria-label="Application status"
      value={status}
      disabled={pending}
      onChange={(e) => start(() => setOutcomeAction(id, e.target.value as OutcomeStatus))}
      className="rounded-md border border-current/20 bg-transparent px-2 py-1 text-xs disabled:opacity-50"
    >
      {(Object.keys(LABELS) as OutcomeStatus[]).map((s) => (
        <option key={s} value={s}>
          {LABELS[s]}
        </option>
      ))}
    </select>
  );
}
