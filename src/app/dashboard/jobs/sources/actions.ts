"use server";

import { revalidatePath } from "next/cache";
import { requireUserId } from "@/modules/auth/session";
import {
  addJobSource,
  discoverJobs,
  removeJobSource,
  saveSearchPreferences,
  type DiscoveryReport,
} from "@/modules/jobs/discovery/discovery.service";
import { toUserError } from "@/lib/ai/errors";
import { logger } from "@/lib/logger";

export type Msg = { ok: boolean; message: string } | null;

const splitList = (v: FormDataEntryValue | null) => String(v ?? "").split(/[,\n]/);

export async function savePrefsAction(_p: Msg, form: FormData): Promise<Msg> {
  try {
    const userId = await requireUserId();
    await saveSearchPreferences(userId, {
      targetRoles: splitList(form.get("roles")),
      targetLocations: splitList(form.get("locations")),
      autoFind: form.get("autoFind") === "on",
    });
    revalidatePath("/dashboard/jobs/sources");
    return { ok: true, message: "Saved." };
  } catch (err) {
    return { ok: false, message: toUserError(err).message };
  }
}

export async function addSourceAction(_p: Msg, form: FormData): Promise<Msg> {
  try {
    const userId = await requireUserId();
    const src = await addJobSource(userId, String(form.get("url") ?? ""));
    revalidatePath("/dashboard/jobs/sources");
    return { ok: true, message: `Added ${src.name} (${src.lastJobCount} open jobs).` };
  } catch (err) {
    logger.warn("addSourceAction failed", { error: String(err) });
    return { ok: false, message: toUserError(err).message };
  }
}

export async function removeSourceAction(sourceId: string): Promise<void> {
  const userId = await requireUserId();
  await removeJobSource(userId, sourceId);
  revalidatePath("/dashboard/jobs/sources");
}

export async function runDiscoveryAction(): Promise<
  { ok: true; report: DiscoveryReport } | { ok: false; message: string }
> {
  try {
    const userId = await requireUserId();
    const report = await discoverJobs(userId);
    revalidatePath("/dashboard/jobs");
    revalidatePath("/dashboard/jobs/sources");
    return { ok: true, report };
  } catch (err) {
    logger.error("runDiscoveryAction failed", { error: String(err) });
    return { ok: false, message: toUserError(err).message };
  }
}
