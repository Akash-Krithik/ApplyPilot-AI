import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";

/**
 * Turn the tailored resume's plain text into a simple, ATS-friendly Word file:
 * ALL-CAPS lines become headings, "-"/"•" lines become bullets, the rest are
 * paragraphs. No tables or columns, which applicant tracking systems parse badly.
 */
export function isHeading(line: string): boolean {
  const t = line.trim();
  return t.length >= 3 && t.length <= 40 && /[A-Z]/.test(t) && t === t.toUpperCase() && !/[.!?]$/.test(t);
}

export async function tailoredToDocx(content: string): Promise<Buffer> {
  const paragraphs: Paragraph[] = [];
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const bullet = line.match(/^[-•*▪●]\s+(.*)$/);
    if (bullet) {
      paragraphs.push(new Paragraph({ text: bullet[1] ?? "", bullet: { level: 0 } }));
    } else if (isHeading(line)) {
      paragraphs.push(new Paragraph({ text: line, heading: HeadingLevel.HEADING_2, spacing: { before: 240 } }));
    } else {
      paragraphs.push(new Paragraph({ children: [new TextRun(line)], spacing: { after: 80 } }));
    }
  }
  const doc = new Document({
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    sections: [{ children: paragraphs }],
  });
  return Packer.toBuffer(doc);
}
