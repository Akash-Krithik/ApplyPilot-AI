import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { storage, resumeObjectKey } from "@/lib/storage";
import { runStep, sha256 } from "@/lib/workflow";
import { extractResumeText, isSupportedMime } from "./resume.parser";
import { analyzeResume, analyzerModelId, ANALYZER_VERSION } from "./resume.analyzer";
import { resumeAnalysisSchema } from "./resume.types";

/**
 * Orchestrates the resume pipeline: persist upload -> parse -> analyze ->
 * store normalized skills + analysis. Each transition updates `Resume.status`
 * so the UI can reflect progress and failures.
 */
export async function ingestAndAnalyzeResume(params: {
  userId: string;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}) {
  if (!isSupportedMime(params.mimeType)) {
    throw new Error(`Unsupported file type: ${params.mimeType}`);
  }

  const rawText = await extractResumeText(params.buffer, params.mimeType);

  const resume = await db.resume.create({
    data: {
      userId: params.userId,
      fileName: params.fileName,
      mimeType: params.mimeType,
      rawText,
      status: "PARSED",
    },
  });

  // Persist the original file to object storage and record the reference.
  try {
    const key = resumeObjectKey(params.userId, resume.id, params.fileName);
    const { ref } = await storage.put(key, params.buffer, params.mimeType);
    await db.resume.update({ where: { id: resume.id }, data: { fileUrl: ref } });
  } catch (err) {
    // Non-fatal: we already have the extracted text; log and continue.
    logger.warn("Failed to store resume file", {
      resumeId: resume.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  const analysis = await analyzeStoredResume(params.userId, resume.id, rawText);
  return { resumeId: resume.id, analysis };
}

/**
 * Re-run analysis for a resume whose previous attempt failed. Uses the stored
 * text, so the user doesn't need to upload the file again.
 */
export async function retryResumeAnalysis(userId: string, resumeId: string) {
  const resume = await db.resume.findFirst({
    where: { id: resumeId, userId }, // ownership scoping
    select: { id: true, rawText: true, status: true },
  });
  if (!resume) throw new Error("Resume not found.");
  if (resume.status === "ANALYZING") throw new Error("This resume is already being analyzed.");
  return analyzeStoredResume(userId, resume.id, resume.rawText);
}

/** Delete a resume, its analysis, skills, matches and stored file. */
export async function deleteResume(userId: string, resumeId: string) {
  const resume = await db.resume.findFirst({
    where: { id: resumeId, userId }, // ownership scoping
    select: { id: true, fileUrl: true },
  });
  if (!resume) throw new Error("Resume not found.");

  await db.$transaction([
    // SkillMatch has no FK to Resume, so clean it up explicitly.
    db.skillMatch.deleteMany({ where: { resumeId: resume.id } }),
    db.resume.delete({ where: { id: resume.id } }), // cascades analyses, skills, tailored
  ]);

  if (resume.fileUrl?.startsWith("local://")) {
    await storage.remove(resume.fileUrl.slice("local://".length));
  }
  logger.info("Resume deleted", { resumeId: resume.id });
}

async function analyzeStoredResume(userId: string, resumeId: string, rawText: string) {
  try {
    await db.resume.update({ where: { id: resumeId }, data: { status: "ANALYZING" } });

    // Checkpointed: the same resume text analyzed with the same model + prompt
    // version is replayed from the stored step instead of billing the AI again.
    const textHash = sha256(rawText);
    const { output, replayed } = await runStep(
      {
        userId,
        stepKey: `resume.analyze:${textHash}`,
        inputHash: sha256(`${ANALYZER_VERSION}|${analyzerModelId()}|${textHash}`),
      },
      (stepId) => analyzeResume(rawText, { userId, stepId }),
    );
    // Re-validate replayed JSON in case it was stored by an older schema.
    const result = resumeAnalysisSchema.parse(output.result);
    const { modelUsed } = output;
    if (replayed) logger.info("Resume analysis replayed from checkpoint", { resumeId });

    // Persist analysis + normalized skills in one transaction.
    await db.$transaction([
      db.resumeSkill.deleteMany({ where: { resumeId } }),
      db.resumeAnalysis.create({
        data: {
          resumeId,
          summary: result.summary,
          seniority: result.seniority,
          yearsExp: result.yearsExperience,
          extractedRoles: result.suggestedRoles,
          strengths: result.strengths,
          gaps: result.gaps,
          rawJson: result,
          modelUsed,
        },
      }),
      db.resumeSkill.createMany({
        data: result.skills.map((s) => ({
          resumeId,
          skill: s.skill.toLowerCase().trim(),
          category: s.category,
          evidence: s.evidence,
        })),
        skipDuplicates: true,
      }),
      db.resume.update({ where: { id: resumeId }, data: { status: "ANALYZED" } }),
    ]);

    logger.info("Resume analyzed", { resumeId, skills: result.skills.length });
    return result;
  } catch (err) {
    await db.resume.update({ where: { id: resumeId }, data: { status: "FAILED" } });
    logger.error("Resume analysis failed", {
      resumeId,
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}
