"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { sendEmailAction } from "./email-actions";
import type { EmailDraft } from "@/modules/gmail/email-apply.service";

/**
 * Apply by email: the user edits the drafted email, then approves the send in
 * a second step. Nothing is sent without that explicit confirmation.
 */
export function EmailPanel({
  jobId,
  draft,
  gmailEmail,
  gmailConfigured,
  defaultOpen,
}: {
  jobId: string;
  draft: EmailDraft;
  gmailEmail: string | null;
  gmailConfigured: boolean;
  defaultOpen: boolean;
}) {
  const router = useRouter();
  const [to, setTo] = useState(draft.to);
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const [attach, setAttach] = useState(Boolean(draft.attachmentName));
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const field =
    "w-full rounded-md border border-current/20 bg-transparent px-3 py-2 text-sm focus:border-current/50 focus:outline-none";

  return (
    <details open={defaultOpen} className="rounded-lg border border-current/10 p-4">
      <summary className="cursor-pointer text-sm font-semibold">
        Apply by email{draft.to ? ` · ${draft.to}` : ""}
      </summary>

      {!gmailEmail ? (
        <div className="mt-3 space-y-2 text-sm">
          <p className="opacity-70">Connect your Gmail to send this application from your own address.</p>
          {gmailConfigured ? (
            <a href="/api/gmail/connect" className="inline-block rounded-md border border-current/30 px-3 py-1.5 hover:bg-current/10">
              Connect Gmail
            </a>
          ) : (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Gmail sending isn&apos;t set up yet. See &quot;Apply by email&quot; on the Auto-find settings page.
            </p>
          )}
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <p className="text-xs opacity-60">Sends from {gmailEmail}. Edit anything before sending.</p>
          <label className="block space-y-1 text-sm">
            <span className="opacity-70">To</span>
            <input id="email-to" type="email" value={to} onChange={(e) => setTo(e.target.value)} className={field} placeholder="careers@company.com" />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="opacity-70">Subject</span>
            <input id="email-subject" value={subject} onChange={(e) => setSubject(e.target.value)} className={field} />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="opacity-70">Message</span>
            <textarea id="email-body" rows={12} value={body} onChange={(e) => setBody(e.target.value)} className={`${field} leading-relaxed`} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              id="email-attach"
              type="checkbox"
              checked={attach}
              disabled={!draft.attachmentName}
              onChange={(e) => setAttach(e.target.checked)}
            />
            {draft.attachmentName ? `Attach resume (${draft.attachmentName})` : "No resume file available to attach"}
          </label>

          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

          {confirming ? (
            <div className="flex flex-wrap items-center gap-2 rounded-md bg-current/5 p-3 text-sm">
              <span>
                Send this email to <b>{to}</b> from <b>{gmailEmail}</b>?
              </span>
              <button
                type="button"
                disabled={pending}
                className="rounded-md px-3 py-1.5 font-medium disabled:opacity-60"
                style={{ background: "var(--foreground)", color: "var(--background)" }}
                onClick={() =>
                  start(async () => {
                    setError(null);
                    const res = await sendEmailAction(jobId, { to, subject, body, attachResume: attach });
                    setConfirming(false);
                    if (res.ok) router.refresh();
                    else setError(res.error ?? "Couldn't send.");
                  })
                }
              >
                {pending ? "Sending…" : "Yes, send"}
              </button>
              <button type="button" disabled={pending} className="rounded-md border border-current/20 px-3 py-1.5" onClick={() => setConfirming(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="rounded-md px-4 py-2 text-sm font-medium"
              style={{ background: "var(--foreground)", color: "var(--background)" }}
              onClick={() => setConfirming(true)}
            >
              Review &amp; send
            </button>
          )}
        </div>
      )}
    </details>
  );
}
