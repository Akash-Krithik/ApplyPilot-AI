import { auth } from "@/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { isStripeConfigured } from "@/lib/stripe";
import { BillingButton } from "./billing-buttons";

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const session = await auth();
  const userId = session!.user.id;
  const sub = await db.subscription.findUnique({ where: { userId } });
  const isPro = sub?.plan === "PRO" && sub.status === "ACTIVE";
  const ready = isStripeConfigured && Boolean(env.STRIPE_PRICE_ID_PRO);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Plan &amp; billing</h1>
        <p className="mt-1 text-sm opacity-70">
          You&apos;re on the <b>{isPro ? "Pro" : "Free"}</b> plan.
          {sub?.cancelAtPeriodEnd && sub.currentPeriodEnd
            ? ` Pro ends on ${sub.currentPeriodEnd.toLocaleDateString()}.`
            : ""}
        </p>
      </div>

      {status === "success" && (
        <p className="rounded-md bg-green-500/10 px-3 py-2 text-sm text-green-700 dark:text-green-400">
          Payment received. Your plan updates within a minute.
        </p>
      )}
      {status === "cancelled" && <p className="text-sm opacity-70">Checkout cancelled. Nothing was charged.</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <section className={`space-y-3 rounded-lg border p-6 ${isPro ? "border-current/10" : "border-current/40"}`}>
          <h2 className="text-lg font-medium">Free</h2>
          <ul className="space-y-1 text-sm opacity-80">
            <li>✓ Resume analysis, job matching, tailored resumes</li>
            <li>✓ Auto-find jobs, one-click apply, email apply</li>
            <li>✓ AI usage up to ${env.AI_DAILY_BUDGET_USD_FREE.toFixed(2)} per day</li>
          </ul>
        </section>
        <section className={`space-y-3 rounded-lg border p-6 ${isPro ? "border-current/40" : "border-current/10"}`}>
          <h2 className="text-lg font-medium">Pro</h2>
          <ul className="space-y-1 text-sm opacity-80">
            <li>✓ Everything in Free</li>
            <li>
              ✓ {Math.round(env.AI_DAILY_BUDGET_USD_PRO / Math.max(env.AI_DAILY_BUDGET_USD_FREE, 0.01))}× the daily AI
              usage (${env.AI_DAILY_BUDGET_USD_PRO.toFixed(2)}/day): many more tailored resumes per day
            </li>
          </ul>
          {!ready ? (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Payments aren&apos;t set up yet (add STRIPE_SECRET_KEY, STRIPE_PRICE_ID_PRO and
              STRIPE_WEBHOOK_SECRET to .env).
            </p>
          ) : isPro || sub?.stripeCustomerId ? (
            <BillingButton kind="manage" />
          ) : (
            <BillingButton kind="upgrade" />
          )}
        </section>
      </div>
    </div>
  );
}
