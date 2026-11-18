import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { extractResumeText, isSupportedMime } from "./resume.parser";
import { analyzeResume } from "./resume.analyzer";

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

  try {
    await db.resume.update({
      where: { id: resume.id },
      data: { status: "ANALYZING" },
    });

    const { result, modelUsed } = await analyzeResume(rawText);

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
