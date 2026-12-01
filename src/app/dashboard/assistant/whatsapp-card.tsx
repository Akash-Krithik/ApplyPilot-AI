"use client";

import { useState, useTransition } from "react";
import { createWhatsAppLinkAction, unlinkWhatsAppAction } from "./actions";

export function WhatsAppCard({
  configured,
  linkedPhone,
  businessNumber,
}: {
  configured: boolean;
  linkedPhone: string | null;
  businessNumber: string | null;
}) {
  const [link, setLink] = useState<{ code: string; waLink: string | null } | null>(null);
  const [pending, start] = useTransition();
  const btn = "rounded-md border border-current/30 px-3 py-1.5 text-sm hover:bg-current/10 disabled:opacity-50";

  return (
    <section className="space-y-3 rounded-lg border border-current/10 p-5">
      <h2 className="text-base font-medium">Chat on WhatsApp</h2>
      {!configured ? (
        <p className="text-sm opacity-70">
          WhatsApp chat isn&apos;t switched on yet. The assistant works right here in the app meanwhile.
        </p>
      ) : linkedPhone ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p>
            Linked to <b>+{linkedPhone}</b>. Message {businessNumber ? <b>+{businessNumber}</b> : "us"} anytime.
            Morning job alerts arrive only if you&apos;ve messaged in the last 24 hours. Send STOP to pause.
          </p>
          <button type="button" className={btn} disabled={pending} onClick={() => start(() => unlinkWhatsAppAction())}>
            Unlink
          </button>
        </div>
      ) : (
        <div className="space-y-3 text-sm">
          <p className="opacity-80">
            Link your WhatsApp to ask about jobs and get updates on your phone. Free: you message us first,
            we reply.
          </p>
          {link ? (
            <div className="space-y-2 rounded-md bg-current/5 p-3">
              <p>
                Send <b className="font-mono">LINK {link.code}</b> to{" "}
                {businessNumber ? <b>+{businessNumber}</b> : "our WhatsApp number"} within 15 minutes.
              </p>
              {link.waLink && (
                <a href={link.waLink} target="_blank" rel="noopener noreferrer" className={`inline-block ${btn}`}>
                  Open WhatsApp with the message ready
                </a>
              )}
            </div>
          ) : (
            <button
              type="button"
              className={btn}
              disabled={pending}
              onClick={() => start(async () => setLink(await createWhatsAppLinkAction()))}
            >
              {pending ? "Creating code…" : "Link my WhatsApp"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
