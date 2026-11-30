import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { PrintButton, CopyButton } from "./buttons";

/** Clean, printable view of the tailored resume ("Save as PDF" via the browser). */
export default async function TailoredResumePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  const userId = session!.user.id;

  const t = await db.tailoredResume.findFirst({
    where: { jobTargetId: id, resume: { userId } },
    orderBy: { createdAt: "desc" },
    include: { jobTarget: { select: { title: true, company: true } } },
  });
  if (!t) notFound();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/dashboard/jobs/${id}`} className="text-sm underline opacity-70 hover:opacity-100">
          ← Back to job
        </Link>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={t.content} />
          <a
            href={`/api/tailored/${id}/docx`}
            className="rounded-md border border-current/20 px-3 py-1.5 text-sm hover:bg-current/10"
          >
            Download Word (.docx)
          </a>
          <PrintButton />
        </div>
      </div>
      <p className="text-xs opacity-60 print:hidden">
        Tailored for {t.jobTarget?.title}
        {t.jobTarget?.company ? ` at ${t.jobTarget.company}` : ""}. Tip: in the print dialog choose
        &quot;Save as PDF&quot;.
      </p>
      <article className="rounded-lg border border-current/10 bg-white p-8 text-black print:border-0 print:p-0">
        <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed">{t.content}</pre>
      </article>
    </div>
  );
}
