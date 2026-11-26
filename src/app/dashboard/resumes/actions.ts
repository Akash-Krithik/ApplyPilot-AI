"use server";

import { revalidatePath } from "next/cache";
import { requireUserId } from "@/modules/auth/session";
import { deleteResume, retryResumeAnalysis } from "@/modules/resume/resume.service";
import { toUserError } from "@/lib/ai/errors";
import { logger } from "@/lib/logger";

export type ActionResult = { ok: true } | { ok: false; error: string };

export async function deleteResumeAction(resumeId: string): Promise<ActionResult> {
  try {
    const userId = await requireUserId();
    await deleteResume(userId, resumeId);
    revalidatePath("/dashboard/resumes");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    logger.error("deleteResumeAction failed", { error: String(err) });
    return { ok: false, error: toUserError(err).message };
  }
}

export async function retryResumeAction(resumeId: string): Promise<ActionResult> {
  try {
    const userId = await requireUserId();
    await retryResumeAnalysis(userId, resumeId);
    revalidatePath("/dashboard/resumes");
    revalidatePath(`/dashboard/resumes/${resumeId}`);
    return { ok: true };
  } catch (err) {
    logger.error("retryResumeAction failed", { error: String(err) });
    revalidatePath("/dashboard/resumes");
    return { ok: false, error: toUserError(err).message };
  }
}
