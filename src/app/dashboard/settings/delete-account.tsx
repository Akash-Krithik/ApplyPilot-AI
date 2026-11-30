"use client";

import { useState, useTransition } from "react";
import { deleteAccountAction } from "./actions";

export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-md border border-red-500/50 px-4 py-2 text-sm text-red-600 hover:bg-red-500/10 dark:text-red-400"
      >
        Delete my account…
      </button>
    );
  }
  return (
    <div className="space-y-3 rounded-md border border-red-500/40 p-4">
      <p className="text-sm">
        This permanently deletes your account, resumes, analyses, jobs, applications and Gmail connection,
        and cancels any paid plan. It can&apos;t be undone. Type <b>DELETE</b> to confirm.
      </p>
      <input
        id="delete-confirm"
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="w-full rounded-md border border-current/20 bg-transparent px-3 py-2 text-sm"
        placeholder="DELETE"
        autoComplete="off"
      />
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending || text.trim() !== "DELETE"}
          onClick={() =>
            start(async () => {
              const res = await deleteAccountAction(text);
              if (res?.error) setError(res.error);
            })
          }
          className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending ? "Deleting…" : "Permanently delete"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-current/20 px-4 py-2 text-sm">
          Cancel
        </button>
      </div>
    </div>
  );
}
