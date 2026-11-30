import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { buildRawEmail, type EmailInput } from "./mime";

/**
 * Gmail "Apply by email". Uses Google's official OAuth + Gmail API (free).
 * Scope is gmail.send ONLY: ApplyPilot can send mail the user approves, and
 * cannot read their inbox.
 */
const SCOPES = ["openid", "email", "https://www.googleapis.com/auth/gmail.send"];
const PURPOSE = "gmail-refresh-token";

export function gmailClient(): { id: string; secret: string } | null {
  const id = env.GMAIL_CLIENT_ID || env.AUTH_GOOGLE_ID;
  const secret = env.GMAIL_CLIENT_SECRET || env.AUTH_GOOGLE_SECRET;
  return id && secret ? { id, secret } : null;
}

export function redirectUri(): string {
  return `${env.APP_URL.replace(/\/$/, "")}/api/gmail/callback`;
}

export function buildAuthUrl(state: string): string {
  const client = gmailClient();
  if (!client) throw new Error("Gmail is not configured (set GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET).");
  const p = new URLSearchParams({
    client_id: client.id,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline", // we need a refresh token to send later
    prompt: "consent",
    include_granted_scopes: "false",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  scope?: string;
  error?: string;
  error_description?: string;
}

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json()) as TokenResponse;
  if (!res.ok || data.error) {
    throw new Error(`Google sign-in failed: ${data.error_description ?? data.error ?? res.status}`);
  }
  return data;
}

/** Finish the OAuth flow: exchange the code and store the encrypted refresh token. */
export async function completeConnection(userId: string, code: string) {
  const client = gmailClient();
  if (!client) throw new Error("Gmail is not configured.");
  const t = await tokenRequest({
    code,
    client_id: client.id,
    client_secret: client.secret,
    redirect_uri: redirectUri(),
    grant_type: "authorization_code",
  });
  if (!t.refresh_token) throw new Error("Google didn't return a refresh token. Please try connecting again.");
  if (!t.scope?.includes("gmail.send")) throw new Error("Permission to send email was not granted.");

  // The id_token came straight from Google's token endpoint over TLS; we only
  // read the email claim from it.
  const payload = t.id_token?.split(".")[1];
  const email = payload ? (JSON.parse(Buffer.from(payload, "base64url").toString()) as { email?: string }).email : undefined;
  if (!email) throw new Error("Couldn't read your Gmail address from Google.");

  const refreshTokenEnc = encryptSecret(t.refresh_token, env.AUTH_SECRET, PURPOSE);
  await db.gmailConnection.upsert({
    where: { userId },
    create: { userId, email, refreshTokenEnc },
    update: { email, refreshTokenEnc },
  });
  logger.info("Gmail connected", { userId });
  return email;
}

export async function disconnectGmail(userId: string) {
  const conn = await db.gmailConnection.findUnique({ where: { userId } });
  if (!conn) return;
  try {
    const token = decryptSecret(conn.refreshTokenEnc, env.AUTH_SECRET, PURPOSE);
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    logger.warn("Gmail token revoke failed (deleting anyway)", { error: String(err) });
  }
  await db.gmailConnection.delete({ where: { userId } });
}

/** Send one email from the user's Gmail. Returns Gmail's message id. */
export async function sendFromGmail(userId: string, email: Omit<EmailInput, "from">): Promise<string> {
  const client = gmailClient();
  const conn = await db.gmailConnection.findUnique({ where: { userId } });
  if (!client || !conn) throw new Error("Connect your Gmail first.");

  let accessToken: string;
  try {
    const t = await tokenRequest({
      client_id: client.id,
      client_secret: client.secret,
      refresh_token: decryptSecret(conn.refreshTokenEnc, env.AUTH_SECRET, PURPOSE),
      grant_type: "refresh_token",
    });
    accessToken = t.access_token;
  } catch (err) {
    logger.warn("Gmail token refresh failed", { userId, error: String(err) });
    throw new Error("Your Gmail connection expired. Please reconnect Gmail and try again.");
  }

  const raw = buildRawEmail({ ...email, from: conn.email });
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(30_000),
  });
  const data = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
  if (!res.ok || !data.id) {
    logger.error("Gmail send failed", { userId, status: res.status, error: data.error?.message });
    throw new Error(`Gmail couldn't send the email${data.error?.message ? `: ${data.error.message}` : "."}`);
  }
  return data.id;
}
