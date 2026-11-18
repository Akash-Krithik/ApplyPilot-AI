import mammoth from "mammoth";
import { logger } from "@/lib/logger";

/**
 * Extract plain text from an uploaded resume (PDF or DOCX).
 *
 * We keep parsing dependency-light and server-only. PDF parsing uses
 * `pdf-parse` (declared in serverExternalPackages so Next doesn't bundle it).
 */
export type SupportedMime =
  | "application/pdf"
  | "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  | "text/plain";

export function isSupportedMime(mime: string): mime is SupportedMime {
  return (
    mime === "application/pdf" ||
    mime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    mime === "text/plain"
  );
}

export async function extractResumeText(
  buffer: Buffer,
  mime: SupportedMime,
): Promise<string> {
  switch (mime) {
    case "application/pdf": {
      // Lazy import: pdf-parse is CJS and heavy; only load when needed.
      const pdfParse = (await import("pdf-parse")).default;
      const parsed = await pdfParse(buffer);
      return normalize(parsed.text);
    }
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
      const { value } = await mammoth.extractRawText({ buffer });
      return normalize(value);
    }
    case "text/plain":
      return normalize(buffer.toString("utf-8"));
    default: {
      // Exhaustiveness guard — TS will flag if a new MIME is added above.
      const _never: never = mime;
      logger.error("Unsupported mime reached parser", { mime: _never });
      throw new Error("Unsupported resume format");
    }
  }
}

/** Collapse excessive whitespace while preserving line breaks. */
function normalize(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
