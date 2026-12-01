import { auth } from "@/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { isStripeConfigured } from "@/lib/stripe";
import { getEntitlements, monthlyUsage } from "@/modules/plans/entitlements";
import { BillingButton, RedeemPassForm } from "./billing-buttons";

function Meter({ label, used, cap }: { label: string; used: number; cap: number | null }) {
  const pct = cap ? Math.min(100, Math.round((used / Math.max(cap, 1)) * 100)) : 0;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="tabular-nums opacity-80">{cap === null ? `${used} · unlimited` : `${used} of ${cap}`}</span>
      </div>
      {cap !== null && (
        <div className="h-1.5 overflow-hidden rounded-full bg-current/10">
          <div className={`h-full rounded-full ${pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-500" : "bg-green-600"}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const session = await auth();
  const userId = session!.user.id;
  const [ent, usage, sub] = await Promise.all([
    getEntitlements(userId),
    monthlyUsage(userId),
    db.subscription.findUnique({ where: { userId } }),
  ]);
  const stripeReady = isStripeConfigured && Boolean(env.STRIPE_PRICE_ID_PRO);
  const aiUsd = (usage.aiCostMicros / 1_000_000) * (ent.billsUsage ? env.VIP_USAGE_MARKUP : 1);

  const plans = [
    { key: "FREE", name: "Free", lines: [`${env.FREE_MONTHLY_APPLICATIONS} applications / month`, `${env.FREE_MONTHLY_TAILORS} tailored resumes / month`, "Assistant chat (app + WhatsApp)", `AI up to $${env.AI_DAILY_BUDGET_USD_FREE.toFixed(2)} / day`] },
    { key: "PRO", name: "Pro", lines: ["Unlimited applications", "Unlimited tailored resumes", `AI up to $${env.AI_DAILY_BUDGET_USD_PRO.toFixed(2)} / day`] },
    { key: "VIP", name: "VIP pass", lines: ["Everything unlocked", "No subscription", `Pay only your AI usage${env.VIP_USAGE_MARKUP > 1 ? "" : " (at cost)"}`, "By invitation code"] },
    { key: "VIP_PLUS", name: "VIP+", lines: ["Everything free", "By invitation only"] },
  ] as const;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Plan &amp; billing</h1>
        <p className="mt-1 text-sm opacity-70">
          You&apos;re on <b>{ent.label}</b>
          {sub?.grantedBy?.startsWith("pass:") ? " (via pass)" : ""}.
          {sub?.cancelAtPeriodEnd && sub.currentPeriodEnd ? ` Pro ends on ${sub.currentPeriodEnd.toLocaleDateString()}.` : ""}
        </p>
      </div>

      {status === "success" && <p className="rounded-md bg-green-500/10 px-3 py-2 text-sm text-green-700 dark:text-green-400">Payment received. Your plan updates within a minute.</p>}
      {status === "card_saved" && <p className="rounded-md bg-green-500/10 px-3 py-2 text-sm text-green-700 dark:text-green-400">Card saved. Usage is billed monthly.</p>}
      {status === "cancelled" && <p className="text-sm opacity-70">Cancelled. Nothing was charged.</p>}

      <section className="space-y-4 rounded-lg border border-current/10 p-6">
        <h2 className="text-lg font-medium">This month</h2>
        <Meter label="Applications" used={usage.applications} cap={ent.monthlyApplications} />
        <Meter label="Tailored resumes" used={usage.tailors} cap={ent.monthlyTailors} />
        <p className="text-sm opacity-80">
          AI usage: <b className="tabular-nums">${aiUsd.toFixed(2)}</b>
          {ent.billsUsage ? " — billed to you at the start of next month" : ent.plan === "VIP_PLUS" ? " — covered for you" : " — included"}
        </p>
        {ent.plan === "FREE" && usage.applications >= (ent.monthlyApplications ?? Infinity) * 0.7 && (
          <p className="rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
            You&apos;re close to your free limit. Upgrade to keep applying without interruption.
          </p>
        )}
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((p) => (
          <section key={p.key} className={`space-y-3 rounded-lg border p-5 ${ent.plan === p.key ? "border-current/60" : "border-current/10"}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-medium">{p.name}</h3>
              {ent.plan === p.key && <span className="rounded-full bg-current/10 px-2 py-0.5 text-xs">current</span>}
            </div>
            <ul className="space-y-1 text-sm opacity-80">
              {p.lines.map((l) => (
                <li key={l}>✓ {l}</li>
              ))}
            </ul>
            {p.key === "PRO" && ent.plan === "FREE" &&
              (stripeReady ? <BillingButton kind="upgrade" /> : <p className="text-xs text-amber-700 dark:text-amber-300">Payments aren&apos;t switched on yet.</p>)}
            {p.key === "PRO" && ent.plan === "PRO" && sub?.stripeCustomerId && stripeReady && <BillingButton kind="manage" />}
            {p.key === "VIP" && ent.plan === "VIP" &&
              (isStripeConfigured ? <BillingButton kind="vipcard" /> : <p className="text-xs opacity-60">Card setup appears once payments are switched on.</p>)}
          </section>
        ))}
      </div>

      <section className="space-y-3 rounded-lg border border-current/10 p-6">
        <h2 className="text-lg font-medium">Have a VIP pass?</h2>
        <p className="text-sm opacity-70">Enter the code you were given to unlock VIP or VIP+.</p>
        <RedeemPassForm />
      </section>
    </div>
  );
}
