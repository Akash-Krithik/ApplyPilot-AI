import { NextRequest, NextResponse } from "next/server";
import { ingestAndAnalyzeResume } from "@/modules/resume/resume.service";
import { getUserId } from "@/modules/auth/session";
import { logger } from "@/lib/logger";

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
    const message = err instanceof Error ? err.message : "Analysis failed";
    logger.error("POST /api/resume/analyze failed", { error: message });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
