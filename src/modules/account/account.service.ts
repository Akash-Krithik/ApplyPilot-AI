import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { stripe } from "@/lib/stripe";
import { storage } from "@/lib/storage";
import { disconnectGmail } from "@/modules/gmail/gmail.service";

/**
 * Privacy controls: export everything we hold about a user, or delete it all.
 */

/** Everything stored for the user, as plain JSON. Secrets are excluded. */
export async function exportUserData(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      createdAt: true,
      subscription: { select: { plan: true, status: true, currentPeriodEnd: true } },
      autoApplyPref: { select: { targetRoles: true, targetLocations: true, enabled: true, minMatchScore: true } },
      gmail: { select: { email: true, createdAt: true } }, // never the token
      resumes: {
        select: {
          id: true,
          fileName: true,
          status: true,
          createdAt: true,
          rawText: true,
          analyses: { select: { summary: true, seniority: true, yearsExp: true, strengths: true, gaps: true, createdAt: true } },
          skills: { select: { skill: true, category: true, source: true, evidence: true } },
          tailored: { select: { targetRole: true, content: true, createdAt: true } },
        },
      },
      jobTargets: {
        select: {
          title: true,
          company: true,
          location: true,
          origin: true,
          applyUrl: true,
          requiredSkills: true,
          preferredSkills: true,
          createdAt: true,
        },
      },
      applications: { select: { status: true, portal: true, submittedAt: true, outcomeAt: true, jobTarget: { select: { title: true, company: true } } } },
      jobSources: { select: { provider: true, slug: true, name: true } },
    },
  });
  if (!user) throw new Error("Account not found.");
  return { exportedAt: new Date().toISOString(), ...user };
}

/**
 * Permanently delete the account: cancel any paid subscription, revoke Gmail,
 * remove stored resume files, then delete the user (cascades to all rows).
 */
export async function deleteAccount(userId: string) {
  const [sub, resumes] = await Promise.all([
    db.subscription.findUnique({ where: { userId } }),
    db.resume.findMany({ where: { userId }, select: { fileUrl: true } }),
  ]);

  if (sub?.stripeSubscriptionId && sub.status !== "CANCELED") {
    if (!stripe) throw new Error("Can't cancel your subscription right now. Please try again later.");
    await stripe.subscriptions.cancel(sub.stripeSubscriptionId);
  }

  await disconnectGmail(userId);

  for (const r of resumes) {
    if (r.fileUrl?.startsWith("local://")) await storage.remove(r.fileUrl.slice("local://".length));
  }

  await db.user.delete({ where: { id: userId } });
  logger.info("Account deleted", { userId });
}
