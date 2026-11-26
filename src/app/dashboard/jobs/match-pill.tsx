/** Eligibility badge: green when the job passes the 40% gate. */
export function MatchPill({
  matched,
  required,
  eligible,
  needsReview,
  large = false,
}: {
  matched: number;
  required: number;
  eligible: boolean;
  needsReview: boolean;
  large?: boolean;
}) {
  const size = large ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-xs";
  if (needsReview || required === 0) {
    return <span className={`rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 ${size}`}>needs review</span>;
  }
  const pct = Math.round((matched / required) * 100);
  const cls = eligible
    ? "bg-green-500/10 text-green-700 dark:text-green-400"
    : "bg-red-500/10 text-red-700 dark:text-red-400";
  return (
    <span className={`rounded-full tabular-nums ${cls} ${size}`}>
      {matched}/{required} · {pct}% · {eligible ? "eligible" : "below 40%"}
    </span>
  );
}
