"use client";

import { useState, useTransition } from "react";
import { manageBillingAction, upgradeAction } from "./actions";

export function BillingButton({ kind }: { kind: "upgrade" | "manage" }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await (kind === "upgrade" ? upgradeAction() : manageBillingAction());
            if (res?.error) setError(res.error);
          })
        }
        className="rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60"
        style={kind === "upgrade" ? { background: "var(--foreground)", color: "var(--background)" } : undefined}
      >
        {pending ? "Opening…" : kind === "upgrade" ? "Upgrade to Pro" : "Manage billing"}
      </button>
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
