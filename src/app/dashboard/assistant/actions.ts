"use server";

import { revalidatePath } from "next/cache";
import { requireUserId } from "@/modules/auth/session";
import { runAssistantTurn } from "@/modules/assistant/agent";
import { createLinkCode, unlinkWhatsApp } from "@/modules/whatsapp/whatsapp.service";
import { rateLimit } from "@/lib/rate-limit";
import { env } from "@/lib/env";
import { toUserError } from "@/lib/ai/errors";

export async function sendChatAction(text: string): Promise<{ reply: string } | { error: string }> {
  const t = text.trim();
  if (!t) return { error: "Type a message first." };
  if (t.length > 2000) return { error: "Please keep messages under 2,000 characters." };
  try {
    const userId = await requireUserId();
    await rateLimit(`chat:${userId}`, env.CHAT_DAILY_MESSAGES, 24 * 3600);
    const reply = await runAssistantTurn(userId, "WEB", t);
    revalidatePath("/dashboard");
    return { reply };
  } catch (err) {
    return { error: toUserError(err).message };
  }
}

export async function createWhatsAppLinkAction() {
  const userId = await requireUserId();
  return createLinkCode(userId);
}

export async function unlinkWhatsAppAction() {
  const userId = await requireUserId();
  await unlinkWhatsApp(userId);
  revalidatePath("/dashboard/assistant");
}
