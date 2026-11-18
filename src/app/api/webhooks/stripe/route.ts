import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { requireStripe } from "@/lib/stripe";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { syncSubscriptionFromStripe } from "@/modules/billing/billing.service";

export const runtime = "nodejs";

/**
 * POST /api/webhooks/stripe
 *
 * Verifies the Stripe signature, then mirrors subscription lifecycle events
 * into our DB. We read the raw body (required for signature verification).
 */
export async function POST(req: NextRequest) {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Webhooks not configured" }, { status: 501 });
  }

  const stripe = requireStripe();
  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    const rawBody = await req.text();
    event = stripe.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    logger.warn("Stripe signature verification failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const userId = (sub.metadata?.userId as string) || "";
        if (!userId) {
          logger.warn("Subscription event missing userId metadata", { id: sub.id });
          break;
        }
        await syncSubscriptionFromStripe({
          userId,
          stripeCustomerId: String(sub.customer),
          stripeSubscriptionId: sub.id,
          status: mapStatus(sub.status),
          currentPeriodEnd: sub.items.data[0]?.current_period_end
            ? new Date(sub.items.data[0].current_period_end * 1000)
            : null,
          cancelAtPeriodEnd: sub.cancel_at_period_end,
        });
        break;
      }
      default:
        // Ignore unhandled event types; Stripe sends many.
        break;
    }
    return NextResponse.json({ received: true });
  } catch (err) {
    logger.error("Stripe webhook handler failed", {
      type: event.type,
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ error: "Handler error" }, { status: 500 });
  }
}

function mapStatus(
  s: Stripe.Subscription.Status,
): "ACTIVE" | "PAST_DUE" | "CANCELED" | "INCOMPLETE" {
  switch (s) {
    case "active":
    case "trialing":
      return "ACTIVE";
    case "past_due":
    case "unpaid":
      return "PAST_DUE";
    case "canceled":
      return "CANCELED";
    default:
      return "INCOMPLETE";
  }
}
