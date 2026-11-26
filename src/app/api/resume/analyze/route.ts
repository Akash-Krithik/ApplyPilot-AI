import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { ingestAndAnalyzeResume } from "@/modules/resume/resume.service";
import { getUserId } from "@/modules/auth/session";
import { logger } from "@/lib/logger";
import { BudgetExceededError } from "@/lib/ai/budget";
import { StepInProgressError } from "@/lib/workflow";

export const runtime = "nodejs"; // pdf-parse/mammoth need the Node runtime
export const maxDuration = 60;

/**
 * POST /api/resume/analyze
 * multipart/form-data with a `file` field (PDF/DOCX/TXT). Requires auth.
 */
export async function POST(req: NextRequest) {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const form = await req.formData();
    const file = form.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing 'file' field" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await ingestAndAnalyzeResume({
      userId,
      fileName: file.name,
      mimeType: file.type,
      buffer,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const raw = err instanceof Error ? err.message : "Analysis failed";
    logger.error("POST /api/resume/analyze failed", { error: raw });

    // Provider errors carry raw JSON; never show that to users.
    if (err instanceof Anthropic.APIError) {
      const devHint =
        process.env.NODE_ENV !== "production" && err instanceof Anthropic.AuthenticationError
          ? " (Developer: ANTHROPIC_API_KEY in .env is missing or invalid, or set AI_MODE=\"mock\".)"
          : "";
      return NextResponse.json(
        { error: `AI analysis is unavailable right now. Please try again later.${devHint}` },
        { status: 502 },
      );
    }

    const status =
      err instanceof BudgetExceededError ? 429 : err instanceof StepInProgressError ? 409 : 400;
    return NextResponse.json({ error: raw }, { status });
  }
}
