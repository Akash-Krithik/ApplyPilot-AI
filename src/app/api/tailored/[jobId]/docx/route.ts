import { NextResponse } from "next/server";
import { getUserId } from "@/modules/auth/session";
import { db } from "@/lib/db";
import { tailoredToDocx } from "@/modules/tailor/docx";

export const runtime = "nodejs";

/** GET /api/tailored/{jobId}/docx — download the tailored resume as a Word file. */
export async function GET(_req: Request, { params }: { params: Promise<{ jobId: string }> }) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { jobId } = await params;

  const t = await db.tailoredResume.findFirst({
    where: { jobTargetId: jobId, resume: { userId } }, // ownership via resume
    orderBy: { createdAt: "desc" },
    include: { jobTarget: { select: { title: true } } },
  });
  if (!t) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const buf = await tailoredToDocx(t.content);
  const safe = (t.jobTarget?.title ?? "role").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="Resume-${safe || "tailored"}.docx"`,
      "Cache-Control": "no-store",
    },
  });
}
