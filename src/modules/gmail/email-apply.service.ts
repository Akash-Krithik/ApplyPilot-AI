import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { storage } from "@/lib/storage";
import { logger } from "@/lib/logger";
import { markApplied } from "@/modules/applications/applications.service";
import { evaluateJob } from "@/modules/jobs/jobs.groups";
import { latestAnalyzedResume } from "@/modules/jobs/jobs.service";
import { isValidEmail } from "./mime";
import { assertCanApply } from "@/modules/plans/entitlements";
import { sendFromGmail } from "./gmail.service";

/**
 * Apply by email: draft a short application from the user's resume + the job,
 * let the user edit and approve it, then send it from their own Gmail.
 * Drafting is a free template (no AI call).
 */

export interface EmailDraft {
  to: string;
  subject: string;
  body: string;
  attachmentName: string | null;
}

export async function draftApplicationEmail(userId: string, jobId: string): Promise<EmailDraft> {
  const [job, user, resume] = await Promise.all([
    db.jobTarget.findFirst({ where: { id: jobId, userId } }),
    db.user.findUnique({ where: { id: userId }, select: { name: true, email: true } }),
    latestAnalyzedResume(userId),
  ]);
  if (!job || !user) throw new Error("Job not found.");

  const analysis = resume
    ? await db.resumeAnalysis.findFirst({
        where: { resumeId: resume.id },
        orderBy: { createdAt: "desc" },
        select: { summary: true, yearsExp: true },
      })
    : null;
  const ev = evaluateJob(job, resume?.skills.map((s) => s.skill) ?? [], env.SKILL_MATCH_THRESHOLD);
  const skills = ev.matchedGroups.map((g) => g.label).slice(0, 5);
  const name = user.name?.trim() || user.email.split("@")[0]!;
  const company = job.company?.trim();

  const lines = [
    `Dear ${company ? `${company} ` : ""}Hiring Team,`,
    "",
    `I'm writing to apply for the ${job.title} role${company ? ` at ${company}` : ""}.`,
  ];
  // Only use the summary when it is a real analysis (mock summaries say so).
  if (analysis?.summary && !/mock mode/i.test(analysis.summary)) lines.push("", analysis.summary);
  if (skills.length > 0) {
    lines.push("", `My experience includes ${joinList(skills)}, which match the requirements for this position.`);
  }
  const closing = "I'd welcome the chance to discuss how I can contribute to your team.";
  lines.push("", resume ? `My resume is attached. ${closing}` : closing, "", "Best regards,", name, user.email);

  return {
    to: job.applyEmail ?? "",
    subject: `Application for ${job.title} – ${name}`,
    body: lines.join("\n"),
    attachmentName: resume?.fileName ?? null,
  };
}

function joinList(xs: string[]): string {
  return xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

/** Send an approved application email, enforce the daily cap, and record it. */
export async function sendApplicationEmail(
  userId: string,
  jobId: string,
  input: { to: string; subject: string; body: string; attachResume: boolean },
): Promise<{ messageId: string }> {
  const to = input.to.trim();
  const subject = input.subject.trim();
  const body = input.body.trim();
  if (!isValidEmail(to)) throw new Error("Enter a valid recipient email address.");
  if (subject.length < 3 || subject.length > 200) throw new Error("Subject must be 3–200 characters.");
  if (body.length < 20 || body.length > 10_000) throw new Error("Message must be 20–10,000 characters.");

  const job = await db.jobTarget.findFirst({ where: { id: jobId, userId }, select: { id: true } });
  if (!job) throw new Error("Job not found.");
  await assertCanApply(userId); // free-plan monthly cap, checked BEFORE anything is sent

  // Daily cap on outgoing application emails (protects the user's Gmail reputation).
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  const sentToday = await db.application.count({
    where: { userId, portal: "EMAIL", submittedAt: { gte: since } },
  });
  if (sentToday >= env.EMAIL_APPLY_DAILY_LIMIT) {
    throw new Error(`Daily email limit reached (${env.EMAIL_APPLY_DAILY_LIMIT}). It resets at 00:00 UTC.`);
  }

  let attachment: { filename: string; mimeType: string; data: Buffer } | undefined;
  if (input.attachResume) {
    const resume = await latestAnalyzedResume(userId);
    const key = resume?.fileUrl?.startsWith("local://") ? resume.fileUrl.slice("local://".length) : null;
    const data = key ? await storage.get(key) : null;
    if (!resume || !data) throw new Error("Couldn't find your resume file to attach. Re-upload it or untick 'Attach resume'.");
    attachment = {
      filename: resume.fileName ?? "resume.pdf",
      mimeType: resume.mimeType ?? "application/pdf",
      data,
    };
  }

  const messageId = await sendFromGmail(userId, { to, subject, body, attachment });
  await db.jobTarget.update({ where: { id: job.id }, data: { applyEmail: to } });
  await markApplied(userId, job.id, "EMAIL", `gmail:${messageId}`);
  logger.info("Application email sent", { userId, jobId: job.id });
  return { messageId };
}
