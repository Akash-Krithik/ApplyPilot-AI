import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { incrCounter, onceKey, rateLimit, RateLimitError, readCounter } from "@/lib/rate-limit";
import { monthStart } from "@/modules/plans/policy";
import { runAssistantTurn } from "@/modules/assistant/agent";

/**
 * WhatsApp channel for the assistant (Meta WhatsApp Cloud API, official).
 *
 * Cost rules this module enforces (Meta pricing, since 1 Oct 2026):
 *  - Messages FROM users are free.
 *  - Our replies ("service messages") are only allowed within 24h of the
 *    user's last message, and each business number gets 1,000 free per month;
 *    beyond that they are billed. We hard-cap below that (WHATSAPP_MONTHLY_REPLY_CAP).
 *  - We never send template messages (always billed), so nothing goes out
 *    unless the user wrote to us in the last 24 hours.
 */

export function whatsappConfigured(): boolean {
  return Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_APP_SECRET);
}

const WINDOW_MS = 24 * 3600 * 1000;
const app = (path: string) => `${env.APP_URL.replace(/\/$/, "")}${path}`;

/** Verify Meta's X-Hub-Signature-256 header against the raw request body. */
export function verifySignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const got = header.slice("sha256=".length);
  return got.length === expected.length && timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

const sentKey = () => `wa:sent:${monthStart().toISOString().slice(0, 7)}`;

/**
 * Free replies left this month across the whole business number. Uses the
 * larger of two counts (exact Redis send counter, stored assistant messages)
 * so losing either one can never cause overspending.
 */
export async function repliesLeftThisMonth(): Promise<number> {
  const [stored, sent] = await Promise.all([
    db.chatMessage.count({ where: { channel: "WHATSAPP", role: "assistant", createdAt: { gte: monthStart() } } }),
    readCounter(sentKey()),
  ]);
  return Math.max(0, env.WHATSAPP_MONTHLY_REPLY_CAP - Math.max(stored, sent));
}

async function sendText(to: string, body: string): Promise<void> {
  if (!whatsappConfigured()) throw new Error("WhatsApp is not configured.");
  const url = `https://graph.facebook.com/${env.WHATSAPP_GRAPH_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: body.slice(0, 4000), preview_url: false },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  // Count every attempt (Meta may bill even if we fail to read the response).
  await incrCounter(sentKey(), 40 * 24 * 3600);
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`WhatsApp send failed (${res.status}): ${err.slice(0, 300)}`);
  }
}

/**
 * Send ONE reply, only if the free window is open and the monthly cap allows.
 * Returns false (and sends nothing) otherwise. `userId` records it for counting.
 */
async function replyWithinFreeTier(phone: string, body: string, userId: string | null): Promise<boolean> {
  if ((await repliesLeftThisMonth()) <= 0) {
    logger.warn("WhatsApp monthly free reply cap reached; not replying");
    return false;
  }
  await sendText(phone, body);
  if (userId) await db.chatMessage.create({ data: { userId, channel: "WHATSAPP", role: "assistant", body } });
  return true;
}

// ── Linking a number to an account ─────────────────────────────

export async function createLinkCode(userId: string) {
  const code = String(randomInt(100000, 1000000));
  await db.whatsAppContact.upsert({
    where: { userId },
    create: { userId, linkCode: code, linkCodeExpiresAt: new Date(Date.now() + 15 * 60_000) },
    update: { linkCode: code, linkCodeExpiresAt: new Date(Date.now() + 15 * 60_000) },
  });
  const number = env.WHATSAPP_BUSINESS_NUMBER?.replace(/\D/g, "");
  return {
    code,
    waLink: number ? `https://wa.me/${number}?text=${encodeURIComponent(`LINK ${code}`)}` : null,
  };
}

export async function unlinkWhatsApp(userId: string) {
  await db.whatsAppContact.deleteMany({ where: { userId } });
}

// ── Inbound messages ───────────────────────────────────────────

export interface Inbound {
  from: string; // digits
  text: string | null; // null for non-text messages
  waMessageId: string;
}

export async function handleInbound(msg: Inbound): Promise<void> {
  // Meta retries webhooks: process each message id once.
  if (!(await onceKey(`wa:seen:${msg.waMessageId}`, 3 * 24 * 3600))) return;

  const phone = msg.from.replace(/\D/g, "");
  const text = (msg.text ?? "").trim();
  const contact = await db.whatsAppContact.findUnique({ where: { phone } });

  // Any message from the user re-opens the free 24h reply window.
  if (contact) await db.whatsAppContact.update({ where: { id: contact.id }, data: { lastInboundAt: new Date() } });

  // LINK <code> — connect this number to the account that generated the code.
  const link = text.match(/^link\s+(\d{6})$/i);
  if (link) {
    const pending = await db.whatsAppContact.findUnique({ where: { linkCode: link[1] } });
    if (!pending || !pending.linkCodeExpiresAt || pending.linkCodeExpiresAt < new Date()) {
      await replyWithinFreeTier(phone, "That code has expired. Get a new one in ApplyPilot (Assistant page) and send it again.", null);
      return;
    }
    await db.$transaction([
      db.whatsAppContact.deleteMany({ where: { phone, NOT: { id: pending.id } } }), // number moves to the new account
      db.whatsAppContact.update({
        where: { id: pending.id },
        data: { phone, verifiedAt: new Date(), linkCode: null, linkCodeExpiresAt: null, lastInboundAt: new Date(), optedOut: false },
      }),
    ]);
    await replyWithinFreeTier(
      phone,
      "✅ Linked! I'm your ApplyPilot assistant. Ask me things like:\n- what jobs can I apply to?\n- find new jobs\n- tailor my resume for the first one\nSend STOP anytime to pause messages.",
      pending.userId,
    );
    return;
  }

  if (!contact?.verifiedAt) {
    // Unknown number: one short pointer per day, to protect the free reply budget.
    try {
      await rateLimit(`wa:unknown:${phone}`, 1, 24 * 3600);
      await replyWithinFreeTier(phone, `Hi! To chat with ApplyPilot, link this number first: open ${app("/dashboard/assistant")} and follow the WhatsApp steps.`, null);
    } catch {
      /* already told them today */
    }
    return;
  }

  if (/^(stop|unsubscribe)$/i.test(text)) {
    await db.whatsAppContact.update({ where: { id: contact.id }, data: { optedOut: true } });
    await replyWithinFreeTier(phone, "Paused. I won't send you updates. Send START to turn them back on.", contact.userId);
    return;
  }
  if (/^start$/i.test(text)) {
    await db.whatsAppContact.update({ where: { id: contact.id }, data: { optedOut: false } });
    await replyWithinFreeTier(phone, "Welcome back! Ask me anything about your job search.", contact.userId);
    return;
  }
  if (!msg.text) {
    await replyWithinFreeTier(phone, "I can only read text messages for now.", contact.userId);
    return;
  }

  // Per-user daily reply cap keeps one person from using the shared free tier.
  try {
    await rateLimit(`wa:user:${contact.userId}`, env.WHATSAPP_USER_DAILY_REPLY_CAP, 24 * 3600);
  } catch (err) {
    if (err instanceof RateLimitError) {
      try {
        await rateLimit(`wa:capnotice:${contact.userId}`, 1, 24 * 3600);
        await replyWithinFreeTier(phone, `That's today's WhatsApp limit. You can keep chatting in the app: ${app("/dashboard/assistant")}`, contact.userId);
      } catch {
        /* notice already sent today */
      }
      return;
    }
    throw err;
  }

  if ((await repliesLeftThisMonth()) <= 0) return; // never pay for replies
  const reply = await runAssistantTurn(contact.userId, "WHATSAPP", text, msg.waMessageId);
  // runAssistantTurn already stored the reply; send it without storing again.
  await sendText(phone, reply);
}

// ── Proactive updates (only inside the free window) ───────────

/**
 * Tell a user about new jobs, ONLY if they messaged us in the last 24h (so the
 * free service window is open), haven't opted out, and the monthly cap allows.
 */
export async function notifyNewJobs(userId: string, eligible: number): Promise<boolean> {
  if (eligible <= 0 || !whatsappConfigured()) return false;
  const c = await db.whatsAppContact.findUnique({ where: { userId } });
  if (!c?.phone || !c.verifiedAt || c.optedOut || !c.lastInboundAt) return false;
  if (Date.now() - c.lastInboundAt.getTime() > WINDOW_MS - 10 * 60_000) return false; // window closed
  const body = `Good morning! I found ${eligible} new job${eligible === 1 ? "" : "s"} you qualify for. Reply "show jobs" to see them.`;
  try {
    return await replyWithinFreeTier(c.phone, body, userId);
  } catch (err) {
    logger.warn("WhatsApp notify failed", { userId, error: String(err) });
    return false;
  }
}
