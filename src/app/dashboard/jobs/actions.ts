"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUserId } from "@/modules/auth/session";
import { createJobFromDescription, deleteJob } from "@/modules/jobs/jobs.service";
import { MIN_DESCRIPTION_CHARS } from "@/modules/jobs/requirements";
import { toUserError } from "@/lib/ai/errors";
import { markApplied, unmarkApplied } from "@/modules/applications/applications.service";
import { logger } from "@/lib/logger";

export type FormState = { error: string | null };

export async function createJobAction(_prev: FormState, form: FormData): Promise<FormState> {
  const description = String(form.get("description") ?? "").trim();
  const title = String(form.get("title") ?? "").trim();
  const company = String(form.get("company") ?? "").trim();

  if (description.length < MIN_DESCRIPTION_CHARS) {
    return { error: "Paste the full job description (at least a few sentences)." };
  }

  let jobId: string;
  try {
    const userId = await requireUserId();
    jobId = await createJobFromDescription(userId, { description, title, company });
  } catch (err) {
    logger.error("createJobAction failed", { error: String(err) });
    return { error: toUserError(err).message };
  }

  revalidatePath("/dashboard/jobs");
  redirect(`/dashboard/jobs/${jobId}`); // must be outside try/catch
}

export async function markAppliedAction(jobId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const userId = await requireUserId();
    await markApplied(userId, jobId);
    revalidatePath("/dashboard/jobs");
    revalidatePath("/dashboard/applications");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: toUserError(err).message };
  }
}

export async function unmarkAppliedAction(jobId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const userId = await requireUserId();
    await unmarkApplied(userId, jobId);
    revalidatePath("/dashboard/jobs");
    revalidatePath("/dashboard/applications");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: toUserError(err).message };
  }
}

export async function deleteJobAction(jobId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const userId = await requireUserId();
    await deleteJob(userId, jobId);
    revalidatePath("/dashboard/jobs");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: toUserError(err).message };
  }
}
