"use server";

import { revalidatePath } from "next/cache";
import { requireUserId } from "@/modules/auth/session";
import { setOutcome, type OutcomeStatus } from "@/modules/applications/applications.service";

export async function setOutcomeAction(applicationId: string, status: OutcomeStatus) {
  const userId = await requireUserId();
  await setOutcome(userId, applicationId, status);
  revalidatePath("/dashboard/applications");
}
