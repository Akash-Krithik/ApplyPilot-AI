import Link from "next/link";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { UploadForm } from "./upload-form";
import { ResumeActions } from "./resume-actions";

export default async function ResumesPage() {
  const session = await auth();
  const userId = session!.user.id;

  const resumes = await db.resume.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { skills: true } },
      analyses: { orderBy: { createdAt: "desc" }, take: 1, select: { seniority: true } },
    },
  });

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl font-semibold">Resumes</h1>
        <p className="mt-1 text-sm opacity-70">
          Upload a resume to get an AI analysis of your skills, strengths, and gaps.
        </p>
      </div>

      <UploadForm />

      <section className="space-y-3">
        <h2 className="text-sm font-semibold opacity-60">Your resumes</h2>
        {resumes.length === 0 ? (
          <p className="text-sm opacity-60">Nothing yet — upload your first resume above.</p>
        ) : (
          <ul className="divide-y divide-current/10 rounded-lg border border-current/10">
            {resumes.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-3 hover:bg-current/5">
                <Link
                  href={`/dashboard/resumes/${r.id}`}
                  className="flex min-w-0 flex-1 items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{r.fileName ?? r.title}</p>
                    <p className="text-xs opacity-60">
                      {r._count.skills} skills
                      {r.analyses[0]?.seniority ? ` · ${r.analyses[0].seniority}` : ""} ·{" "}
                      {r.createdAt.toLocaleDateString()}
                    </p>
                  </div>
                  <StatusPill status={r.status} />
                </Link>
                <ResumeActions resumeId={r.id} canRetry={r.status === "FAILED"} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const ok = status === "ANALYZED";
  const bad = status === "FAILED";
  const cls = ok
    ? "text-green-600 dark:text-green-400 bg-green-500/10"
    : bad
      ? "text-red-600 dark:text-red-400 bg-red-500/10"
      : "opacity-70 bg-current/10";
  return <span className={`rounded-full px-2 py-0.5 text-xs ${cls}`}>{status.toLowerCase()}</span>;
}
