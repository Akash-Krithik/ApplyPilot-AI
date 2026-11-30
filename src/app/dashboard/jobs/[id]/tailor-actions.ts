"use server";

import { revalidatePath } from "next/cache";
import { requireUserId } from "@/modules/auth/session";
import { generateTailoredResume, setPatchAccepted } from "@/modules/tailor/tailor.service";
import { toUserError } from "@/lib/ai/errors";
import { confirmSkill, removeConfirmedSkill } from "@/modules/resume/confirmed-skills.service";
import { logger } from "@/lib/logger";

export async function tailorAction(jobId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const userId = await requireUserId();
    await generateTailoredResume(userId, jobId);
    revalidatePath(`/dashboard/jobs/${jobId}`);
    return { ok: true };
  } catch (err) {
    logger.error("tailorAction failed", { error: String(err) });
    return { ok: false, error: toUserError(err).message };
  }
}

export async function confirmSkillAction(
  jobId: string,
  skill: string,
  note: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const userId = await requireUserId();
    await confirmSkill(userId, skill, note);
    revalidatePath(`/dashboard/jobs/${jobId}`);
    revalidatePath("/dashboard/jobs");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: toUserError(err).message };
  }
}

export async function removeConfirmedSkillAction(jobId: string, skill: string): Promise<{ ok: boolean }> {
  const userId = await requireUserId();
  await removeConfirmedSkill(userId, skill);
  revalidatePath(`/dashboard/jobs/${jobId}`);
  revalidatePath("/dashboard/jobs");
  return { ok: true };
}

export async function togglePatchAction(
  jobId: string,
  tailoredId: string,
  patchId: string,
  accepted: boolean,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const userId = await requireUserId();
    await setPatchAccepted(userId, tailoredId, patchId, accepted);
    revalidatePath(`/dashboard/jobs/${jobId}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: toUserError(err).message };
  }
}
