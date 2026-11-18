import { completeStructured, CLAUDE_MODEL } from "@/lib/ai/anthropic";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import {
  resumeAnalysisSchema,
  resumeAnalysisJsonSchema,
  type ResumeAnalysisResult,
} from "./resume.types";
import { buildMockAnalysis } from "./resume.mock";

const SYSTEM_PROMPT = `You are an expert technical recruiter and resume analyst.
Analyze the candidate's resume and extract a structured assessment:
- A concise professional summary.
- Seniority level and total years of professional experience.
- Every concrete skill, categorized (language/framework/tool/platform/soft/other),
  with brief evidence from the resume where possible.
- Job titles the candidate is a strong fit for.
- Key strengths and the most important gaps to address.
Be precise and grounded in the resume text. Do not invent skills or experience.`;

/**
 * Run Claude over resume text and return a validated analysis.
 *
 * Uses structured outputs so the model's response conforms to our schema, then
 * re-validates with Zod at the boundary (defense in depth).
 */
export async function analyzeResume(rawText: string): Promise<{
  result: ResumeAnalysisResult;
  modelUsed: string;
}> {
  if (rawText.trim().length < 50) {
    throw new Error("Resume text is too short to analyze");
  }

  // Dev/test mode: skip Claude entirely and return a deterministic sample so the
  // full upload → analyze → results pipeline can be exercised without cost.
  if (env.AI_MODE === "mock") {
    logger.info("Analyzing resume (MOCK mode)", { chars: rawText.length });
    return { result: buildMockAnalysis(rawText), modelUsed: "mock" };
  }

  logger.info("Analyzing resume", { chars: rawText.length });

  const raw = await completeStructured({
    system: SYSTEM_PROMPT,
    prompt: `Resume:\n\n"""\n${rawText}\n"""`,
    schema: resumeAnalysisJsonSchema as unknown as Record<string, unknown>,
    adaptiveThinking: true,
    maxTokens: 8000,
  });

  const result = resumeAnalysisSchema.parse(raw);
  return { result, modelUsed: CLAUDE_MODEL };
}
