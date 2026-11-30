import Link from "next/link";

const STEPS = [
  ["Upload your resume", "AI reads it and lists your skills, level, strengths and gaps."],
  ["Follow companies", "ApplyPilot checks their official job boards for roles you want, every morning."],
  ["See if you qualify", "Each job shows which required skills you have. You need at least 40% to go ahead."],
  ["Get a tailored resume", "Your resume reworded for that job. Every change is fact-checked against your real experience."],
  ["Apply in one click", "Open the company's official application page, or send an email from your own Gmail."],
  ["Track replies", "Mark interviews and offers and see which channels work for you."],
] as const;

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string }>;
}) {
  const { deleted } = await searchParams;

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-10 px-6 py-16">
      {deleted && (
        <p className="rounded-md bg-current/5 px-4 py-3 text-sm">
          Your account and all its data have been deleted.
        </p>
      )}

      <div className="space-y-4">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">ApplyPilot&nbsp;AI</h1>
        <p className="max-w-xl text-lg opacity-80">
          Your job search co-pilot. It finds jobs that fit your resume, tells you honestly whether you
          qualify, tailors your resume for each one, and gets you to the application in one click.
        </p>
      </div>

      <ol className="grid gap-4 sm:grid-cols-2">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="flex gap-3">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current/30 text-xs font-semibold">
              {i + 1}
            </span>
            <div>
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-sm opacity-70">{text}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/register"
          className="rounded-lg bg-[var(--foreground)] px-5 py-2.5 text-sm font-semibold text-[var(--background)] hover:opacity-90"
        >
          Get started free
        </Link>
        <Link
          href="/login"
          className="rounded-lg border border-current/30 px-5 py-2.5 text-sm font-semibold hover:bg-current/10"
        >
          Sign in
        </Link>
      </div>

      <p className="text-xs opacity-50">
        ApplyPilot never applies on your behalf with bots. You stay in control of every application,
        and your accounts on job sites stay safe.
      </p>
    </main>
  );
}
