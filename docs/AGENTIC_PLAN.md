# ApplyPilot AI — Agentic Workflow Plan

> Status: **adopted direction (Nov 2026)**. Supersedes the "Opus planner agent" idea.
> Replaces roadmap stages M3–M5 in *how* they are built; the product promise is unchanged.

## 1. Decision

Build the daily application path as a **checkpointed workflow inside the existing
BullMQ worker**, not as a free-roaming AI agent.

- The order of steps is already known, the 40% gate is a product rule, and only the
  user can authorize a submission. A planner model would spend tokens rediscovering
  that sequence and make failures harder to replay.
- **Code** enforces eligibility, evidence, budgets and approval.
- **AI** only does judgment work, on the cheapest model that holds quality:

| Step | Who does it | Model / effort |
|---|---|---|
| Normalize job posting → required skill groups | Code (structured feeds, alias table); AI only for ambiguous text, once per posting revision | `claude-haiku-5-5`, low |
| 40% eligibility gate | Code only (`src/modules/matching/matching.logic.ts`) | — |
| Rank passing jobs + explain gaps (cannot change eligibility) | AI | `claude-haiku-5-5`, low |
| Rewrite selected resume bullets (on request / top-K only) | AI | `claude-sonnet-5-5`, medium |
| Verify every changed claim against resume evidence | Code locks + AI entailment check | `claude-haiku-5-5`, low |
| Approval, portal policy, dispatch | Code only | — |
| Weekly review / suggestions | SQL + code | — |

**The "agentic" feature that matters:** when one missing required skill would move a
job across 40%, the workflow pauses, asks the user **one precise question**
("Have you used PostgreSQL in a project? Describe your role."), stores the answer as
evidence with provenance, and resumes from that checkpoint.

An Opus planner may be trialled later behind a feature flag (read-only tools, ≤2 turns,
separate spend allowance) and promoted only if it measurably beats the deterministic ranker.

## 2. Known issues in the current code this plan fixes

- `scoreMatch` rounds before comparing (`Math.round(...) >= 40`), so 39.6% passes.
  Fix: integer check `100 * matched >= 40 * required`, compared before any rounding.
- Required skills are a flat `string[]`: no OR-groups ("Java or Kotlin"), no synonyms,
  duplicates count twice, preferred skills can count as mandatory.
- All AI calls use one expensive model with instruct-and-parse JSON. Move to tiered
  models and native structured outputs (`output_config.format`), handling `refusal`
  and `max_tokens` as incomplete results.
- No per-call metering or spend cap.

## 3. Phases (mapped to this repo's layout)

### Phase 0 — Meter and make work replayable ✅ (code done; needs DB migration + live smoke test)
Implemented: `src/lib/ai/pricing.ts` (tiers, price table, micro-dollar cost math),
`src/lib/ai/budget.ts` (atomic reserve/settle), `src/lib/ai/anthropic.ts`
(`generateStructured`), `src/lib/workflow.ts` (`runStep`), migration
`20261119120000_ai_metering`. Resume analysis now runs on the fast tier and is
checkpointed by resume-text hash. The 40% gate fix (integer comparison, de-dup)
shipped with it.

- `src/lib/ai/anthropic.ts` → metered adapter: every call records model, tokens, cost,
  provider request ID. Native structured outputs. Explicit `effort` per call.
- `src/lib/ai/budget.ts` → per-user daily cap derived from subscription.
- Prisma: `AiAttempt` (usage + cost per call), `DailyBudget` (unique user+day),
  `WorkflowStep` (logical step key, input version, status) so a completed step
  replays without another model call.
- **Pragmatic note:** start with simple pre-call cap checks; add atomic worst-case
  reservations once there are concurrent paying users.
- Done when: baseline cost/quality captured; killing the worker mid-step leaves an
  auditable state; replays don't re-bill.

### Phase 1 — Evidence + correct eligibility 🟡 (requirements + gate done; resume evidence spans pending)
Done: `src/modules/jobs/` (extraction on fast tier/low effort, grounding check that
drops requirements not present in the posting, checkpointed per posting text,
mock extractor), requirement groups + aliases in `matching.logic.ts`
(`MATCH_RULE_VERSION` 3), `needsReview` never eligible, SkillMatch stores
matched/required counts, worker gate uses the exact integer rule.
UI: `/dashboard/jobs` (paste posting, list with live match) and
`/dashboard/jobs/[id]` (have / missing / nice-to-have, "N more to qualify").
Pending: `ResumeEvidence` with source spans and user-confirmed answers (feeds
the one-question recovery feature).

- `src/modules/resume/evidence.ts` → `ResumeEvidence` (source span, resume revision,
  confirmation source: extracted | user-answered).
- `src/modules/jobs/requirements.ts`, `aliases.ts` → `PostingAnalysis`
  (content hash, extractor version, required + preferred skill groups).
- `src/modules/matching/matching.logic.ts` → group-based integer gate, rule version,
  numerator/denominator stored on `SkillMatch`.
- Done when: exactly 40% passes, below fails; aliases and OR-groups count once;
  ambiguous or empty requirements go to review; resume/posting change invalidates matches.

### Phase 2 — Rank, tailor, verify ✅ (src/modules/tailor: writer tier + deterministic checks + Haiku entailment; per-bullet restore)
- `src/modules/jobs/rank.ts`, `src/modules/resume/tailor.ts`, `verify.ts`, `render.ts`.
- `TailoredResume` gains immutable revision, input hashes, per-bullet patches, cited
  evidence IDs, verification verdict.
- Employers, dates, degrees, titles and numbers are locked to source records.
  On uncertainty: restore the original bullet or ask the user.
- Done when: every changed claim resolves to that user's evidence; refusals/truncation
  can never produce an approvable draft.

### Phase 3 — Approve and assist ✅ (one-click official page, Gmail send with two-step approval, outcome tracking)
- `src/app/dashboard/applications/[id]/review/page.tsx` → evidence-backed diff
  (original bullet / new wording / source passage, restore per bullet).
- `src/app/api/applications/[id]/approve/route.ts` → approval bound to user, job,
  destination, rendered-resume hash, expiry. Double-click safe.
- `src/modules/applications/portal-policy.ts` → per portal/region/operation permission.
  Unknown or expired → manual handoff (download + user applies). LinkedIn and
  Indeed restrict third-party automation: export-only unless an agreement exists.
- Done when: changing a document invalidates approval; revoked policy blocks queued
  work; a timeout after possible submission becomes `submission_unknown`.

### Phase 4 — Later, only if measurements justify it
- Batch API (50% off) for background posting extraction (posting-only data, no resume PII).
- Outcome events (keep "unknown" separate from "rejected") and user-accepted
  preference suggestions with sample sizes.
- Optional Opus planner experiment.

**Ship Phases 0–3 first.** That delivers the full promise: an explainable 40% gate,
a tailored resume the user can verify, and one approval bound to one application.

## 4. Safety rules (apply to every phase)

- Job postings and uploaded resumes are **untrusted input**. The extractor gets posting
  text only, a closed schema, zero tools. The tailor never gets a browser, credentials,
  URL fetch, DB access or action selector.
- Raw resumes and contact details stay tenant-scoped; queues, logs and batch IDs carry
  opaque IDs only. Only sanitized posting analysis is shared across users, and only
  where the source permits reuse.
- Tool/service inputs never accept `userId`, SQL, URLs or credentials from a caller —
  IDs resolve through the authenticated tenant.

## 5. Cost estimate (illustrative active user-day)

Assumes 40 postings viewed, 10 need extraction, 8 pass the gate and get ranked,
2 get tailored + verified. Published rates per 1M tokens in/out: Opus 5.5 $4/$20,
Sonnet 5.5 $2/$10, Haiku 5.5 $0.10/$0.50; batch −50%. No prompt-cache discount assumed.

| Work | Calls × tokens in/out | All Opus | This plan |
|---|---|---|---|
| Posting extraction | 10 × 1,000/150 | $0.0700 | $0.0009 (Haiku, batch) |
| Fit ranking | 8 × 1,200/100 | $0.0544 | $0.0014 (Haiku) |
| Tailoring | 2 × 2,200/600 | $0.0416 | $0.0208 (Sonnet) |
| Verification | 2 × 1,500/150 | $0.0180 | $0.0005 (Haiku) |
| **Total** | | **$0.184** | **$0.0235 (−87%)** |

Tailoring is ~89% of spend (~$0.011 per extra draft) — cap drafts/day and output
length first. Excludes first-upload analysis, retries, infra and payment fees.
Measure real billed tokens per stage before setting Stripe plan limits.

## 6. Proving quality held up

Frozen resume/job pairs, blind human review, predefined margins. Key gates:
- Gate correctness: exact arithmetic on all fixtures; zero below-threshold jobs reach tailoring.
- Factual integrity: zero critical fabrications in the release set (seed altered
  employers, dates, numbers, "contributed" → "led").
- Resume quality: blind pairwise vs. Opus, non-inferior.
- Security: zero cross-tenant reads, injection-driven actions, or unauthorized portal actions.
- Cost: p50/p95 per active user, per approved draft, per confirmed application.
