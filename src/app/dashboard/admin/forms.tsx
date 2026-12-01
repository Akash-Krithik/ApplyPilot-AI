"use client";

import { useActionState, useTransition } from "react";
import { createPassAction, setPlanAction, type CreatePassState } from "./actions";

const field = "rounded-md border border-current/20 bg-transparent px-2 py-1.5 text-sm";

export function CreatePassForm() {
  const [state, action, pending] = useActionState<CreatePassState, FormData>(createPassAction, null);
  return (
    <form action={action} className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs">
          <span className="block opacity-70">Plan</span>
          <select id="pass-plan" name="plan" className={field} defaultValue="VIP">
            <option value="VIP">VIP (pays own usage)</option>
            <option value="VIP_PLUS">VIP+ (all free)</option>
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span className="block opacity-70">Uses</span>
          <input id="pass-uses" name="uses" type="number" min={1} max={1000} defaultValue={1} className={`${field} w-20`} />
        </label>
        <label className="space-y-1 text-xs">
          <span className="block opacity-70">Expires in days (0 = never)</span>
          <input id="pass-days" name="days" type="number" min={0} defaultValue={30} className={`${field} w-24`} />
        </label>
        <label className="min-w-40 flex-1 space-y-1 text-xs">
          <span className="block opacity-70">Note (who it&apos;s for)</span>
          <input id="pass-note" name="note" maxLength={200} className={`${field} w-full`} />
        </label>
        <button type="submit" disabled={pending} className="rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60" style={{ background: "var(--foreground)", color: "var(--background)" }}>
          {pending ? "Creating…" : "Create pass"}
        </button>
      </div>
      {state && (
        <p className={`text-sm ${state.ok ? "" : "text-red-600 dark:text-red-400"}`}>
          {state.message} {state.code && <b className="select-all font-mono text-base">{state.code}</b>}
        </p>
      )}
    </form>
  );
}

export function PlanSelect({ userId, plan }: { userId: string; plan: string }) {
  const [pending, start] = useTransition();
  return (
    <select
      id={`plan-${userId}`}
      aria-label="Plan"
      value={plan}
      disabled={pending}
      onChange={(e) => start(() => setPlanAction(userId, e.target.value))}
      className={`${field} text-xs`}
    >
      <option value="FREE">Free</option>
      <option value="PRO">Pro</option>
      <option value="VIP">VIP</option>
      <option value="VIP_PLUS">VIP+</option>
    </select>
  );
}
