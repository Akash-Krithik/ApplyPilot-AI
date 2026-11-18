import Stripe from "stripe";
import { env } from "./env";

/**
 * Stripe client singleton — powers Pro subscriptions (auto-apply unlock).
 *
 * `STRIPE_SECRET_KEY` is optional in dev so the app boots without billing
 * configured; billing routes/services should guard on `isStripeConfigured`.
 */
export const isStripeConfigured = Boolean(env.STRIPE_SECRET_KEY);

const globalForStripe = globalThis as unknown as { stripe?: Stripe };

export const stripe: Stripe | null = isStripeConfigured
  ? (globalForStripe.stripe ??
    new Stripe(env.STRIPE_SECRET_KEY as string, {
      // Pin the API version so upgrades are deliberate, not implicit.
      apiVersion: "2025-11-24.acacia" as Stripe.LatestApiVersion,
      typescript: true,
      appInfo: { name: "ApplyPilot AI" },
    }))
  : null;

if (env.NODE_ENV !== "production" && stripe) {
  globalForStripe.stripe = stripe;
}

/** Throw a clear error when a billing operation is attempted without config. */
export function requireStripe(): Stripe {
  if (!stripe) {
    throw new Error(
      "Stripe is not configured. Set STRIPE_SECRET_KEY (and related vars) in .env.",
    );
  }
  return stripe;
}
