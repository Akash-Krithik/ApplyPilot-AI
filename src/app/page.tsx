import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-8 px-6 py-16">
      <div className="space-y-4">
        <span className="inline-block rounded-full border border-current/20 px-3 py-1 text-xs font-medium tracking-wide uppercase opacity-70">
          Scaffold · v0.1
        </span>
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          ApplyPilot&nbsp;AI
        </h1>
        <p className="max-w-xl text-lg opacity-80">
          Upload your resume, get an AI role-fit analysis, see exactly which
          skills you match (and miss), and generate a tailored resume for any
          role. Go Pro to unlock assisted auto-apply.
        </p>
      </div>

      <ol className="space-y-3 text-sm opacity-90">
        <li>
          <strong>1. Analyze</strong> — parse your resume and extract skills,
          seniority, strengths, and gaps.
        </li>
        <li>
          <strong>2. Match</strong> — score your fit against a role; we gate at
          a 40% skill match.
        </li>
        <li>
          <strong>3. Tailor</strong> — generate a role-specific resume variant.
        </li>
        <li>
          <strong>4. Apply</strong> — Pro users get assisted auto-apply across
          supported portals.
        </li>
      </ol>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/dashboard/resumes"
          className="rounded-lg bg-[var(--foreground)] px-5 py-2.5 text-sm font-semibold text-[var(--background)] hover:opacity-90"
        >
          Upload your resume
        </Link>
        <Link
          href="/register"
          className="rounded-lg border border-current/30 px-5 py-2.5 text-sm font-semibold hover:bg-current/10"
        >
          Create account
        </Link>
        <Link
          href="/login"
          className="rounded-lg px-5 py-2.5 text-sm font-semibold opacity-80 hover:opacity-100"
        >
          Sign in
        </Link>
      </div>

      <p className="text-xs opacity-50">
        This is the initial architecture scaffold. See{" "}
        <code>docs/ARCHITECTURE.md</code> and <code>docs/ROADMAP.md</code>.
      </p>
    </main>
  );
}
