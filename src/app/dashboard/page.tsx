import Link from "next/link";
import { auth } from "@/auth";
import { db } from "@/lib/db";

export default async function DashboardPage() {
  const session = await auth();
  const userId = session!.user.id;

  const [resumeCount, sub] = await Promise.all([
    db.resume.count({ where: { userId } }),
    db.subscription.findUnique({ where: { userId } }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">
          Welcome{session?.user.name ? `, ${session.user.name}` : ""}.
        </h1>
        <p className="mt-1 opacity-70">
          Plan:{" "}
          <span className="font-medium">{sub?.plan ?? "FREE"}</span>
          {sub?.plan !== "PRO" && (
            <>
              {" · "}
              <Link href="/dashboard/billing" className="underline">
                Upgrade to Pro
              </Link>{" "}
              to unlock auto-apply
            </>
          )}
        </p>
      </div>

      <section className="rounded-lg border border-current/10 p-6">
        <h2 className="text-lg font-medium">Your resumes</h2>
        <p className="mt-1 text-sm opacity-70">
          {resumeCount === 0
            ? "You haven't uploaded a resume yet."
            : `${resumeCount} resume${resumeCount === 1 ? "" : "s"} uploaded.`}
        </p>
        <Link
          href="/dashboard/resumes"
          className="mt-4 inline-block rounded-md px-4 py-2 text-sm font-medium"
          style={{ background: "var(--foreground)", color: "var(--background)" }}
        >
          {resumeCount === 0 ? "Upload a resume" : "Manage resumes"}
        </Link>
      </section>

      <section className="rounded-lg border border-current/10 p-6">
        <h2 className="text-lg font-medium">Check a job</h2>
        <p className="mt-1 text-sm opacity-70">
          Paste a job posting to see your skill match and whether you pass the 40% bar.
        </p>
        <Link
          href="/dashboard/jobs"
          className="mt-4 inline-block rounded-md border border-current/30 px-4 py-2 text-sm font-medium hover:bg-current/10"
        >
          Go to jobs
        </Link>
      </section>
    </div>
  );
}
