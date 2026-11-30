"use server";

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { createBillingPortal, createProCheckout } from "@/modules/billing/billing.service";
import { logger } from "@/lib/logger";

export async function upgradeAction(): Promise<{ error: string }> {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) return { error: "Please sign in again." };
  let url: string;
  try {
    url = await createProCheckout({ userId: session.user.id, email: session.user.email });
  } catch (err) {
    logger.error("upgradeAction failed", { error: String(err) });
    return { error: err instanceof Error ? err.message : "Couldn't start checkout." };
  }
  redirect(url);
}

export async function manageBillingAction(): Promise<{ error: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Please sign in again." };
  let url: string;
  try {
    url = await createBillingPortal(session.user.id);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Couldn't open billing." };
  }
  redirect(url);
}
