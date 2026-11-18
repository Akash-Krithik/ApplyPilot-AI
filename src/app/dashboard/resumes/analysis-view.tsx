import type { ResumeAnalysisResult } from "@/modules/resume/resume.types";

/**
 * Presentational view of a resume analysis. Server-component friendly (no
 * client hooks) so it can render in both the list result and the detail page.
 */
export function AnalysisView({ analysis }: { analysis: ResumeAnalysisResult }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 text-xs">
        <Badge label={`Seniority: ${analysis.seniority}`} />
        <Badge label={`${analysis.yearsExperience} yrs experience`} />
        <Badge label={`${analysis.skills.length} skills`} />
      </div>

      <section>
        <h3 className="text-sm font-semibold opacity-60">Summary</h3>
        <p className="mt-1 text-sm">{analysis.summary}</p>
      </section>

      <section>
        <h3 className="text-sm font-semibold opacity-60">Suggested roles</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {analysis.suggestedRoles.map((r) => (
            <Badge key={r} label={r} />
          ))}
        </div>
      </section>

      <section>
        <h3 className="text-sm font-semibold opacity-60">Skills</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {analysis.skills.map((s) => (
            <span
              key={s.skill}
              title={s.category}
              className="rounded-md border border-current/15 px-2 py-1 text-xs"
            >
              {s.skill}
              <span className="ml-1 opacity-40">{s.category}</span>
            </span>
          ))}
        </div>
      </section>

      <div className="grid gap-6 sm:grid-cols-2">
        <List title="Strengths" items={analysis.strengths} tone="pos" />
        <List title="Gaps to address" items={analysis.gaps} tone="neg" />
      </div>
    </div>
  );
}

function Badge({ label }: { label: string }) {
  return (
    <span className="rounded-full border border-current/20 px-2.5 py-0.5 text-xs opacity-80">
      {label}
    </span>
  );
}

function List({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  tone: "pos" | "neg";
}) {
  const dot = tone === "pos" ? "text-green-500" : "text-amber-500";
  return (
    <section>
      <h3 className="text-sm font-semibold opacity-60">{title}</h3>
      <ul className="mt-2 space-y-1.5 text-sm">
        {items.map((it, i) => (
          <li key={i} className="flex gap-2">
            <span className={dot}>•</span>
            <span>{it}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
