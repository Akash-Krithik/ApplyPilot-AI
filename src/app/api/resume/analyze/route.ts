import { NextRequest, NextResponse } from "next/server";
import { ingestAndAnalyzeResume } from "@/modules/resume/resume.service";
import { logger } from "@/lib/logger";

export const runtime = "nodejs"; // pdf-parse/mammoth need the Node runtime
export const maxDuration = 60;

/**
 * POST /api/resume/analyze
 * multipart/form-data with a `file` field (PDF/DOCX/TXT).
 *
 * TODO(auth): replace the placeholder userId with the authenticated session
 * user once Auth.js is wired (see docs/ROADMAP.md — M1).
 */
export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing 'file' field" }, { status: 400 });
    }

    // Placeholder until auth is wired.
    const userId = "demo-user";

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
