import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { requireStripe } from "@/lib/stripe";

/**
 * VIP usage billing: VIP users get every feature and pay only for the AI usage
 * they caused (recorded per call in AiAttempt), times VIP_USAGE_MARKUP.
 *
 * Flow: the user saves a card once (Stripe Checkout in "setup" mode); a monthly
 * script (`npm run billing:vip-invoices`) bills last month's usage.
 */

/** Stripe's minimum charge is about $0.50; smaller amounts roll into the next month. */
const MIN_INVOICE_CENTS = 50;

export async function usageForMonth(userId: string, monthStartUtc: Date) {
  const end = new Date(Date.UTC(monthStartUtc.getUTCFullYear(), monthStartUtc.getUTCMonth() + 1, 1));
  const agg = await db.aiAttempt.aggregate({
    where: { userId, createdAt: { gte: monthStartUtc, lt: end } },
    _sum: { costMicros: true },
    _count: true,
  });
  const costMicros = agg._sum.costMicros ?? 0;
  return {
    calls: agg._count,
    costMicros,
    billableCents: Math.ceil((costMicros * env.VIP_USAGE_MARKUP) / 10_000),
  };
}

/** Start Stripe Checkout (setup mode) so a VIP user can save a card. */
export async function createVipCardSetup(userId: string, email: string): Promise<string> {
  const stripe = requireStripe();
  let sub = await db.subscription.findUnique({ where: { userId } });
  let customerId = sub?.stripeCustomerId;
  if (!customerId) {
    const customer = await stripe.customers.create({ email, metadata: { userId } });
    customerId = customer.id;
    sub = await db.subscription.upsert({
      where: { userId },
      create: { userId, stripeCustomerId: customerId },
      update: { stripeCustomerId: customerId },
    });
  }
  const session = await stripe.checkout.sessions.create({
    mode: "setup",
    customer: customerId,
    payment_method_types: ["card"],
    success_url: `${env.APP_URL}/dashboard/billing?status=card_saved`,
    cancel_url: `${env.APP_URL}/dashboard/billing?status=cancelled`,
    metadata: { userId, purpose: "vip_usage" },
  });
  if (!session.url) throw new Error("Stripe did not return a setup URL");
  return session.url;
}

/**
 * Bill every VIP user for the given month's usage. Idempotent per user+month
 * via a Stripe idempotency key, so re-running the script never double-charges.
 */
export async function invoiceVipUsage(monthStartUtc: Date) {
  const stripe = requireStripe();
  const label = monthStartUtc.toISOString().slice(0, 7); // "2026-11"
  const vips = await db.subscription.findMany({
    where: { plan: "VIP", status: "ACTIVE" },
    select: { userId: true, stripeCustomerId: true, user: { select: { email: true } } },
  });
  const results: { email: string; cents: number; status: string }[] = [];

  for (const v of vips) {
    const { billableCents, calls } = await usageForMonth(v.userId, monthStartUtc);
    if (billableCents < MIN_INVOICE_CENTS) {
      results.push({ email: v.user.email, cents: billableCents, status: "below minimum, skipped" });
      continue;
    }
    if (!v.stripeCustomerId) {
      results.push({ email: v.user.email, cents: billableCents, status: "no card on file" });
      continue;
    }
    try {
      await stripe.invoiceItems.create(
        {
          customer: v.stripeCustomerId,
          amount: billableCents,
          currency: "usd",
          description: `ApplyPilot VIP usage for ${label} (${calls} AI calls)`,
        },
        { idempotencyKey: `vip-usage-item-${v.userId}-${label}` },
      );
      const invoice = await stripe.invoices.create(
        {
          customer: v.stripeCustomerId,
          collection_method: "charge_automatically",
          auto_advance: true,
          pending_invoice_items_behavior: "include",
          metadata: { userId: v.userId, month: label, purpose: "vip_usage" },
        },
        { idempotencyKey: `vip-usage-invoice-${v.userId}-${label}` },
      );
      results.push({ email: v.user.email, cents: billableCents, status: `invoiced ${invoice.id}` });
    } catch (err) {
      logger.error("VIP invoice failed", { userId: v.userId, error: String(err) });
      results.push({ email: v.user.email, cents: billableCents, status: `error: ${String(err)}` });
    }
  }
  return results;
}
