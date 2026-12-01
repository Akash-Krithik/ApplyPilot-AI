"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { createBillingPortal, createProCheckout } from "@/modules/billing/billing.service";
import { redeemPass } from "@/modules/plans/pass.service";
import { createVipCardSetup } from "@/modules/plans/vip-billing.service";
import { PLAN_LABEL } from "@/modules/plans/policy";
import { rateLimit, RateLimitError } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

async function sessionUser() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Please sign in again.");
  return { id: session.user.id, email: session.user.email ?? "" };
}

export async function upgradeAction(): Promise<{ error: string }> {
  let url: string;
  try {
    const u = await sessionUser();
    url = await createProCheckout({ userId: u.id, email: u.email });
  } catch (err) {
    logger.error("upgradeAction failed", { error: String(err) });
    return { error: err instanceof Error ? err.message : "Couldn't start checkout." };
  }
  redirect(url);
}

export async function manageBillingAction(): Promise<{ error: string }> {
  let url: string;
  try {
    url = await createBillingPortal((await sessionUser()).id);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Couldn't open billing." };
  }
  redirect(url);
}

export async function vipCardAction(): Promise<{ error: string }> {
  let url: string;
  try {
    const u = await sessionUser();
    url = await createVipCardSetup(u.id, u.email);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Couldn't open card setup." };
  }
  redirect(url);
}

export type PassState = { ok: boolean; message: string } | null;

export async function redeemPassAction(_prev: PassState, form: FormData): Promise<PassState> {
  try {
    const u = await sessionUser();
    await rateLimit(`pass:${u.id}`, 10, 3600); // stop code guessing
    const plan = await redeemPass(u.id, String(form.get("code") ?? ""));
    revalidatePath("/dashboard/billing");
    revalidatePath("/dashboard");
    return { ok: true, message: `Pass redeemed. You're now on ${PLAN_LABEL[plan]}.` };
  } catch (err) {
    if (err instanceof RateLimitError) return { ok: false, message: err.message };
    return { ok: false, message: err instanceof Error ? err.message : "Couldn't redeem that code." };
  }
}
