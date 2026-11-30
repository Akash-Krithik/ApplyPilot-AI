"use client";

import { useTransition } from "react";
import { disconnectGmailAction } from "../[id]/email-actions";

export function DisconnectGmailButton() {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => disconnectGmailAction())}
      className="rounded-md border border-current/20 px-3 py-1.5 text-sm hover:bg-current/10 disabled:opacity-50"
    >
      {pending ? "Disconnecting…" : "Disconnect"}
    </button>
  );
}
