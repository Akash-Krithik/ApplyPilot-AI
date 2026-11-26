import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { storage, resumeObjectKey } from "@/lib/storage";
import { extractResumeText, isSupportedMime } from "./resume.parser";
import { runStep, sha256 } from "@/lib/workflow";
import { analyzeResume, analyzerModelId, ANALYZER_VERSION } from "./resume.analyzer";
import { resumeAnalysisSchema } from "./resume.types";

/**
 * Orchestrates the resume pipeline: persist upload -> parse -> analyze ->
 * store normalized skills + analysis. Each transition updates `Resume.status`
 * so the UI can reflect progress and failures.
 *
 * NOTE: file storage (S3/R2) is not wired yet — for now we persist extracted
 * text and keep `fileUrl` as a pointer the storage layer will fill in later.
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

  try {
    await db.resume.update({
      where: { id: resume.id },
      data: { status: "ANALYZING" },
    });

    // Checkpointed: the same resume text analyzed with the same model + prompt
    // version is replayed from the stored step instead of billing the AI again.
    const textHash = sha256(rawText);
    const { output, replayed } = await runStep(
      {
        userId: params.userId,
        stepKey: `resume.analyze:${textHash}`,
        inputHash: sha256(`${ANALYZER_VERSION}|${analyzerModelId()}|${textHash}`),
      },
      (stepId) => analyzeResume(rawText, { userId: params.userId, stepId }),
    );
    // Re-validate replayed JSON in case it was stored by an older schema.
    const result = resumeAnalysisSchema.parse(output.result);
    const { modelUsed } = output;
    if (replayed) logger.info("Resume analysis replayed from checkpoint", { resumeId: resume.id });

    // Persist analysis + normalized skills in one transaction.
    await db.$transaction([
      db.resumeAnalysis.create({
        data: {
          resumeId: resume.id,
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
          resumeId: resume.id,
          skill: s.skill.toLowerCase().trim(),
          category: s.category,
          evidence: s.evidence,
        })),
        skipDuplicates: true,
      }),
      db.resume.update({
        where: { id: resume.id },
        data: { status: "ANALYZED" },
      }),
    ]);

    logger.info("Resume analyzed", { resumeId: resume.id, skills: result.skills.length });
    return { resumeId: resume.id, analysis: result };
  } catch (err) {
    await db.resume.update({
      where: { id: resume.id },
      data: { status: "FAILED" },
    });
    logger.error("Resume analysis failed", {
      resumeId: resume.id,
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}
