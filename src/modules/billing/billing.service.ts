import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { requireStripe } from "@/lib/stripe";
import { logger } from "@/lib/logger";

/**
 * Billing service — Stripe Checkout + subscription state sync.
 *
 * The Pro plan unlocks auto-apply. We mirror Stripe's subscription state into
 * our `Subscription` table via webhooks (see api/webhooks/stripe) so the rest
 * of the app never has to call Stripe on the hot path.
 */

/** Create a Checkout Session for the Pro plan and return its URL. */
export async function createProCheckout(params: {
  userId: string;
  email: string;
}): Promise<string> {
  const stripe = requireStripe();
  if (!env.STRIPE_PRICE_ID_PRO) {
    throw new Error("STRIPE_PRICE_ID_PRO is not set");
  }

  // Reuse an existing Stripe customer if we have one.
  const sub = await db.subscription.findUnique({ where: { userId: params.userId } });

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: env.STRIPE_PRICE_ID_PRO, quantity: 1 }],
    customer: sub?.stripeCustomerId ?? undefined,
    customer_email: sub?.stripeCustomerId ? undefined : params.email,
    client_reference_id: params.userId,
    success_url: `${env.APP_URL}/dashboard/billing?status=success`,
    cancel_url: `${env.APP_URL}/dashboard/billing?status=cancelled`,
    metadata: { userId: params.userId },
  });

  if (!session.url) throw new Error("Stripe did not return a Checkout URL");
  return session.url;
}

/**
 * Idempotently upsert our local subscription record from Stripe's view.
 * Called by the webhook handler on subscription lifecycle events.
 */
export async function syncSubscriptionFromStripe(params: {
  userId: string;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  status: "ACTIVE" | "PAST_DUE" | "CANCELED" | "INCOMPLETE";
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
}) {
  const plan = params.status === "ACTIVE" ? "PRO" : "FREE";

  await db.subscription.upsert({
    where: { userId: params.userId },
    create: {
      userId: params.userId,
      plan,
      status: params.status,
      stripeCustomerId: params.stripeCustomerId,
      stripeSubscriptionId: params.stripeSubscriptionId,
      currentPeriodEnd: params.currentPeriodEnd,
      cancelAtPeriodEnd: params.cancelAtPeriodEnd,
    },
    update: {
      plan,
      status: params.status,
      stripeCustomerId: params.stripeCustomerId,
      stripeSubscriptionId: params.stripeSubscriptionId,
      currentPeriodEnd: params.currentPeriodEnd,
      cancelAtPeriodEnd: params.cancelAtPeriodEnd,
    },
  });

  logger.info("Subscription synced", { userId: params.userId, plan, status: params.status });
}

/** Stripe Customer Portal: change card, see invoices, cancel. Returns its URL. */
export async function createBillingPortal(userId: string): Promise<string> {
  const stripe = requireStripe();
  const sub = await db.subscription.findUnique({ where: { userId } });
  if (!sub?.stripeCustomerId) throw new Error("No billing account yet. Upgrade first.");
  const session = await stripe.billingPortal.sessions.create({
    customer: sub.stripeCustomerId,
    return_url: `${env.APP_URL}/dashboard/billing`,
  });
  return session.url;
}

/** Whether a user may use auto-apply (Pro + active). */
export async function canUseAutoApply(userId: string): Promise<boolean> {
  const sub = await db.subscription.findUnique({ where: { userId } });
  return sub?.plan === "PRO" && sub.status === "ACTIVE";
}
