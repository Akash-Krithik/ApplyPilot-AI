/**
 * Bill VIP users for LAST month's AI usage via Stripe.
 * Run on the 1st of each month:  npm run billing:vip-invoices
 * Optional: npm run billing:vip-invoices -- 2026-11   (bill a specific month)
 */
import { invoiceVipUsage } from "../src/modules/plans/vip-billing.service";
import { db } from "../src/lib/db";

(async () => {
  const arg = process.argv[2];
  const now = new Date();
  const month = arg
    ? new Date(`${arg}-01T00:00:00Z`)
    : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  if (Number.isNaN(month.getTime())) throw new Error("Use YYYY-MM, e.g. 2026-11");
  console.log(`Billing VIP usage for ${month.toISOString().slice(0, 7)}...`);
  const results = await invoiceVipUsage(month);
  for (const r of results) console.log(`  ${r.email}: $${(r.cents / 100).toFixed(2)} - ${r.status}`);
  if (results.length === 0) console.log("  No active VIP users.");
  await db.$disconnect();
})().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
