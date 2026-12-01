import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { isOwnerEmail } from "@/modules/plans/entitlements";
import { monthStart } from "@/modules/plans/policy";
import { APPLIED_STATUSES } from "@/modules/applications/statuses";
import { repliesLeftThisMonth } from "@/modules/whatsapp/whatsapp.service";
import { CreatePassForm, PlanSelect } from "./forms";

/** Owner-only control room: plans, passes, usage cost per user. */
export default async function AdminPage() {
  const session = await auth();
  if (!isOwnerEmail(session?.user?.email)) notFound(); // invisible to everyone else

  const since = monthStart();
  const [users, costs, apps, passes, waLeft] = await Promise.all([
    db.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, email: true, createdAt: true, subscription: { select: { plan: true, status: true, grantedBy: true } } },
    }),
    db.aiAttempt.groupBy({ by: ["userId"], where: { createdAt: { gte: since } }, _sum: { costMicros: true } }),
    db.application.groupBy({ by: ["userId"], where: { submittedAt: { gte: since }, status: { in: APPLIED_STATUSES } }, _count: true }),
    db.passCode.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    repliesLeftThisMonth(),
  ]);
  const costBy = new Map(costs.map((c) => [c.userId, (c._sum.costMicros ?? 0) / 1_000_000]));
  const appsBy = new Map(apps.map((a) => [a.userId, a._count]));
  const totalCost = [...costBy.values()].reduce((a, b) => a + b, 0);
  const planOf = (u: (typeof users)[number]) =>
    isOwnerEmail(u.email) ? "VIP_PLUS" : u.subscription?.status === "ACTIVE" ? u.subscription.plan : "FREE";
  const byPlan = users.reduce<Record<string, number>>((m, u) => ((m[planOf(u)] = (m[planOf(u)] ?? 0) + 1), m), {});

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Owner</h1>
        <p className="mt-1 text-sm opacity-70">Only owner emails (OWNER_EMAILS) can see this page.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Users", users.length],
          ["Free / Pro / VIP / VIP+", `${byPlan.FREE ?? 0} / ${byPlan.PRO ?? 0} / ${byPlan.VIP ?? 0} / ${byPlan.VIP_PLUS ?? 0}`],
          ["AI cost this month", `$${totalCost.toFixed(2)}`],
          ["Free WhatsApp replies left", `${waLeft} of ${env.WHATSAPP_MONTHLY_REPLY_CAP}`],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-lg border border-current/10 p-4">
            <p className="text-xl font-semibold tabular-nums">{value}</p>
            <p className="text-xs opacity-60">{label}</p>
          </div>
        ))}
      </div>

      <section className="space-y-4 rounded-lg border border-current/10 p-6">
        <h2 className="text-lg font-medium">Create a pass</h2>
        <CreatePassForm />
        {passes.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-left text-xs opacity-60">
                <tr><th className="py-1">Code</th><th>Plan</th><th>Used</th><th>Expires</th><th>Note</th></tr>
              </thead>
              <tbody>
                {passes.map((p) => (
                  <tr key={p.id} className="border-t border-current/10">
                    <td className="py-1.5 font-mono">{p.code}</td>
                    <td>{p.plan === "VIP_PLUS" ? "VIP+" : "VIP"}</td>
                    <td className="tabular-nums">{p.uses}/{p.maxUses}</td>
                    <td>{p.expiresAt ? p.expiresAt.toLocaleDateString() : "never"}</td>
                    <td className="opacity-70">{p.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-lg border border-current/10 p-6">
        <h2 className="text-lg font-medium">Users</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="text-left text-xs opacity-60">
              <tr><th className="py-1">Email</th><th>Plan</th><th>Granted by</th><th>Applied (month)</th><th>AI cost (month)</th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-current/10">
                  <td className="py-1.5">{u.email}</td>
                  <td>{isOwnerEmail(u.email) ? <span className="text-xs">VIP+ (owner)</span> : <PlanSelect userId={u.id} plan={planOf(u)} />}</td>
                  <td className="text-xs opacity-70">{u.subscription?.grantedBy ?? "—"}</td>
                  <td className="tabular-nums">{appsBy.get(u.id) ?? 0}</td>
                  <td className="tabular-nums">${(costBy.get(u.id) ?? 0).toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
