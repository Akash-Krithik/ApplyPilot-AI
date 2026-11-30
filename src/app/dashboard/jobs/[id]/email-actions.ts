"use server";

import { revalidatePath } from "next/cache";
import { requireUserId } from "@/modules/auth/session";
import { sendApplicationEmail } from "@/modules/gmail/email-apply.service";
import { disconnectGmail } from "@/modules/gmail/gmail.service";
import { toUserError } from "@/lib/ai/errors";
import { logger } from "@/lib/logger";

export async function sendEmailAction(
  jobId: string,
  input: { to: string; subject: string; body: string; attachResume: boolean },
): Promise<{ ok: boolean; error?: string }> {
  try {
    const userId = await requireUserId();
    await sendApplicationEmail(userId, jobId, input);
    revalidatePath(`/dashboard/jobs/${jobId}`);
    revalidatePath("/dashboard/jobs");
    revalidatePath("/dashboard/applications");
    return { ok: true };
  } catch (err) {
    logger.error("sendEmailAction failed", { error: String(err) });
    return { ok: false, error: toUserError(err).message };
  }
}

export async function disconnectGmailAction(): Promise<void> {
  const userId = await requireUserId();
  await disconnectGmail(userId);
  revalidatePath("/dashboard/jobs/sources");
}
