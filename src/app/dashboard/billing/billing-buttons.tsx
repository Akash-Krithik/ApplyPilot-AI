"use client";

import { useActionState, useState, useTransition } from "react";
import { manageBillingAction, redeemPassAction, upgradeAction, vipCardAction, type PassState } from "./actions";

const LABEL = { upgrade: "Upgrade to Pro", manage: "Manage billing", vipcard: "Save a card for usage billing" } as const;

export function BillingButton({ kind }: { kind: keyof typeof LABEL }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const action = kind === "upgrade" ? upgradeAction : kind === "manage" ? manageBillingAction : vipCardAction;
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await action();
            if (res?.error) setError(res.error);
          })
        }
        className="rounded-md border border-current/30 px-4 py-2 text-sm font-medium hover:bg-current/10 disabled:opacity-60"
        style={kind === "upgrade" ? { background: "var(--foreground)", color: "var(--background)" } : undefined}
      >
        {pending ? "Opening…" : LABEL[kind]}
      </button>
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}

export function RedeemPassForm() {
  const [state, action, pending] = useActionState<PassState, FormData>(redeemPassAction, null);
  return (
    <form action={action} className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="pass-code"
          name="code"
          required
          placeholder="VIP-XXXX-XXXX"
          autoComplete="off"
          className="w-full rounded-md border border-current/20 bg-transparent px-3 py-2 font-mono text-sm uppercase sm:max-w-xs"
        />
        <button type="submit" disabled={pending} className="rounded-md border border-current/30 px-4 py-2 text-sm hover:bg-current/10 disabled:opacity-60">
          {pending ? "Checking…" : "Redeem pass"}
        </button>
      </div>
      {state && (
        <p className={`text-sm ${state.ok ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>{state.message}</p>
      )}
    </form>
  );
}
