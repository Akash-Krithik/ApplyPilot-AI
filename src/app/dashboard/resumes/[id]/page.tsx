import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { resumeAnalysisSchema } from "@/modules/resume/resume.types";
import { AnalysisView } from "../analysis-view";
import { ResumeActions } from "../resume-actions";

export default async function ResumeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();
  const userId = session!.user.id;

  const resume = await db.resume.findFirst({
    where: { id, userId }, // ownership scoping — a user can't read others' resumes
    include: { analyses: { orderBy: { createdAt: "desc" }, take: 1 } },
  });

  if (!resume) notFound();

  const latest = resume.analyses[0];
  // rawJson holds the full analysis; validate before rendering.
  const parsed = latest ? resumeAnalysisSchema.safeParse(latest.rawJson) : null;

  return (
    <div className="space-y-8">
      <div>
        <Link href="/dashboard/resumes" className="text-sm underline opacity-70 hover:opacity-100">
          ← Back to resumes
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold">{resume.fileName ?? resume.title}</h1>
            <p className="mt-1 text-xs opacity-60">
              Uploaded {resume.createdAt.toLocaleString()} · status {resume.status.toLowerCase()}
              {latest ? ` · analyzed with ${latest.modelUsed}` : ""}
            </p>
          </div>
          <ResumeActions
            resumeId={resume.id}
            canRetry={resume.status === "FAILED"}
            redirectAfterDelete="/dashboard/resumes"
          />
        </div>
      </div>

      {parsed?.success ? (
        <div className="rounded-lg border border-current/10 p-6">
          <AnalysisView analysis={parsed.data} />
        </div>
      ) : resume.status === "FAILED" ? (
        <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
          Analysis failed for this resume. Use Retry above to try again without re-uploading.
        </p>
      ) : (
        <p className="text-sm opacity-60">No analysis available yet.</p>
      )}
    </div>
  );
}
