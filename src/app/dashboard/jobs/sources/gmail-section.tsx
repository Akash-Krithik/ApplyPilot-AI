import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { gmailClient, redirectUri } from "@/modules/gmail/gmail.service";
import { DisconnectGmailButton } from "./gmail-buttons";

/** Settings card for "Apply by email" via the user's own Gmail. */
export async function GmailSection({
  userId,
  status,
  error,
}: {
  userId: string;
  status?: string;
  error?: string;
}) {
  const conn = await db.gmailConnection.findUnique({ where: { userId }, select: { email: true } });
  const configured = gmailClient() !== null;

  return (
    <section id="gmail" className="space-y-4 rounded-lg border border-current/10 p-6">
      <div>
        <h2 className="text-lg font-medium">4. Apply by email (Gmail)</h2>
        <p className="mt-1 text-sm opacity-70">
          For jobs that say &quot;send your CV to …&quot;, ApplyPilot drafts the email and attaches your
          resume. You review it and press send; it goes from your own Gmail. ApplyPilot can only send,
          never read your inbox. Limit: {env.EMAIL_APPLY_DAILY_LIMIT} emails per day.
        </p>
      </div>

      {status === "connected" && (
        <p className="text-sm text-green-700 dark:text-green-400">Gmail connected.</p>
      )}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {conn ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">
            Connected as <b>{conn.email}</b>
          </p>
          <DisconnectGmailButton />
        </div>
      ) : configured ? (
        <a
          href="/api/gmail/connect"
          className="inline-block rounded-md px-4 py-2 text-sm font-medium"
          style={{ background: "var(--foreground)", color: "var(--background)" }}
        >
          Connect Gmail
        </a>
      ) : (
        <div className="space-y-2 rounded-md bg-current/5 p-4 text-sm">
          <p className="font-medium">One-time setup (free, about 10 minutes):</p>
          <ol className="list-decimal space-y-1 pl-5 opacity-90">
            <li>
              Open{" "}
              <a href="https://console.cloud.google.com/" target="_blank" rel="noopener noreferrer" className="underline">
                Google Cloud Console
              </a>{" "}
              and create a project.
            </li>
            <li>APIs &amp; Services → Library → enable <b>Gmail API</b>.</li>
            <li>
              OAuth consent screen → External → add your own Gmail under <b>Test users</b>.
            </li>
            <li>
              Credentials → Create OAuth client ID → <b>Web application</b>, with redirect URI:
              <code className="mt-1 block break-all rounded bg-current/10 px-2 py-1 text-xs">{redirectUri()}</code>
            </li>
            <li>
              Put the client ID and secret in <code>.env</code> as <code>GMAIL_CLIENT_ID</code> and{" "}
              <code>GMAIL_CLIENT_SECRET</code>, then restart the app.
            </li>
          </ol>
          <p className="text-xs opacity-60">
            While the Google app is in &quot;Testing&quot;, Google expires the connection after 7 days; just
            click Connect Gmail again when that happens.
          </p>
        </div>
      )}
    </section>
  );
}
