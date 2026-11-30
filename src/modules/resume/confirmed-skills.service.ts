import { db } from "@/lib/db";
import { canonicalSkill } from "@/modules/matching/matching.logic";

/**
 * One-question recovery: when a job lists a skill the resume doesn't show, the
 * user can confirm they have it with a short description. The skill is stored
 * on their latest resume with source "user" and counts toward matching.
 * The note is kept as evidence; nothing is added to the resume text itself.
 */
export async function confirmSkill(userId: string, skill: string, note: string) {
  const name = skill.trim();
  const evidence = note.trim();
  if (!name || name.length > 80) throw new Error("Invalid skill.");
  if (evidence.length < 15) throw new Error("Add a sentence about where you used it (at least 15 characters).");
  if (evidence.length > 500) throw new Error("Keep the description under 500 characters.");

  const resume = await db.resume.findFirst({
    where: { userId, status: "ANALYZED" },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!resume) throw new Error("Upload and analyze a resume first.");

  const key = canonicalSkill(name) || name.toLowerCase();
  return db.resumeSkill.upsert({
    where: { resumeId_skill: { resumeId: resume.id, skill: key } },
    create: { resumeId: resume.id, skill: key, category: "other", source: "user", evidence: `Confirmed by you: ${evidence}` },
    update: { source: "user", evidence: `Confirmed by you: ${evidence}` },
  });
}

/** Remove a user-confirmed skill (AI-extracted skills are not removable here). */
export async function removeConfirmedSkill(userId: string, skill: string) {
  const resume = await db.resume.findFirst({
    where: { userId, status: "ANALYZED" },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!resume) return;
  await db.resumeSkill.deleteMany({
    where: { resumeId: resume.id, skill: canonicalSkill(skill) || skill.toLowerCase(), source: "user" },
  });
}
