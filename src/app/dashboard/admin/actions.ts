"use server";

import { revalidatePath } from "next/cache";
import type { Plan } from "@prisma/client";
import { auth } from "@/auth";
import { isOwnerEmail } from "@/modules/plans/entitlements";
import { createPass, setPlanByOwner } from "@/modules/plans/pass.service";

async function requireOwner(): Promise<string> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email || !isOwnerEmail(email)) throw new Error("Not allowed.");
  return email;
}

export type CreatePassState = { ok: boolean; message: string; code?: string } | null;

export async function createPassAction(_p: CreatePassState, form: FormData): Promise<CreatePassState> {
  try {
    const owner = await requireOwner();
    const plan = form.get("plan") === "VIP_PLUS" ? "VIP_PLUS" : "VIP";
    const days = Number(form.get("days") || 0);
    const pass = await createPass(owner, {
      plan,
      maxUses: Number(form.get("uses") || 1),
      expiresInDays: days > 0 ? days : null,
      note: String(form.get("note") ?? ""),
    });
    revalidatePath("/dashboard/admin");
    return { ok: true, message: "Pass created. Share this code:", code: pass.code };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Couldn't create pass." };
  }
}

const PLANS: Plan[] = ["FREE", "PRO", "VIP", "VIP_PLUS"];

export async function setPlanAction(userId: string, plan: string) {
  await requireOwner();
  if (!PLANS.includes(plan as Plan)) throw new Error("Invalid plan.");
  await setPlanByOwner(userId, plan as Plan);
  revalidatePath("/dashboard/admin");
}
