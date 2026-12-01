import { after, NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { handleInbound, verifySignature, type Inbound } from "@/modules/whatsapp/whatsapp.service";

export const runtime = "nodejs";

/**
 * WhatsApp Cloud API webhook.
 * GET:  Meta's one-time verification handshake (hub.verify_token).
 * POST: incoming messages. We verify Meta's signature, answer 200 at once
 *       (Meta retries slow webhooks), and process each message after responding.
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  if (
    env.WHATSAPP_VERIFY_TOKEN &&
    p.get("hub.mode") === "subscribe" &&
    p.get("hub.verify_token") === env.WHATSAPP_VERIFY_TOKEN
  ) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

interface WebhookBody {
  entry?: {
    changes?: {
      value?: {
        messages?: { id: string; from: string; type: string; text?: { body?: string } }[];
      };
    }[];
  }[];
}

export async function POST(req: NextRequest) {
  if (!env.WHATSAPP_APP_SECRET) return new NextResponse("Not configured", { status: 501 });
  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get("x-hub-signature-256"), env.WHATSAPP_APP_SECRET)) {
    logger.warn("WhatsApp webhook signature mismatch");
    return new NextResponse("Invalid signature", { status: 401 });
  }

  let body: WebhookBody;
  try {
    body = JSON.parse(raw) as WebhookBody;
  } catch {
    return new NextResponse("Bad JSON", { status: 400 });
  }

  const inbound: Inbound[] = [];
  for (const e of body.entry ?? []) {
    for (const c of e.changes ?? []) {
      for (const m of c.value?.messages ?? []) {
        inbound.push({ from: m.from, waMessageId: m.id, text: m.type === "text" ? (m.text?.body ?? "") : null });
      }
    }
  }
  // Status updates (delivered/read) have no messages: nothing to do.
  if (inbound.length > 0) {
    after(async () => {
      for (const m of inbound) {
        try {
          await handleInbound(m);
        } catch (err) {
          logger.error("WhatsApp inbound failed", { error: String(err) });
        }
      }
    });
  }
  return NextResponse.json({ ok: true });
}
