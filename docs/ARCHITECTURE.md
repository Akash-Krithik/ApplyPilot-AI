# ApplyPilot AI — Architecture

> Status: **v0.1 scaffold.** This document describes the intended production
> architecture and how the current scaffold maps to it.

## 1. Product in one paragraph

ApplyPilot AI analyzes a user's resume with Claude, extracts skills and
seniority, suggests fitting roles, scores the user's fit against a role (gated
at a **40% skill match**), and generates a **tailored resume** per role. Pro
subscribers can enable **assisted auto-apply**, which prepares and (where
compliant) submits applications across supported job portals.

## 2. Tech stack

| Concern        | Choice                                             |
| -------------- | -------------------------------------------------- |
| Framework      | Next.js 15 (App Router) + TypeScript (strict)      |
| UI             | React 19 + Tailwind CSS v4                          |
| Database       | PostgreSQL via Prisma ORM                           |
| AI             | Claude (Anthropic SDK), tiered: Haiku 5.5 / Sonnet 5.5, metered via `src/lib/ai` |
| Auth           | Auth.js (NextAuth v5) — _to be wired (M1)_          |
| Billing        | Stripe (subscriptions + webhooks)                  |
| Jobs/queue     | BullMQ + Redis                                      |
| Automation     | Playwright (per-portal, assisted-first)            |
| Validation     | Zod (env + all external boundaries)                |
| Tests          | Vitest                                             |

## 3. Module map

```
src/
├── app/                      # Next.js routes (UI + API)
│   ├── page.tsx              # landing
│   └── api/
│       ├── health/           # DB liveness probe
│       ├── resume/analyze/   # upload -> parse -> analyze
│       └── webhooks/stripe/  # subscription sync
├── lib/                      # cross-cutting infra (no domain logic)
│   ├── env.ts                # zod-validated env (fail-fast)
│   ├── db.ts                 # Prisma singleton
│   ├── ai/anthropic.ts       # Claude client + structured-output helper
│   ├── stripe.ts             # Stripe client (optional in dev)
│   └── logger.ts             # structured logger
└── modules/                  # domain features (own their types + services)
    ├── resume/               # parse, analyze (Claude), persist
    ├── matching/             # skill-match scoring + 40% gate (pure + persisted)
    ├── billing/              # Stripe checkout + subscription sync
    └── applications/
        └── autoapply/        # queue, worker, pluggable portal adapters
            └── portals/      # portal.interface + adapters (Naukri stub) + registry
```

**Boundaries:** `app/` is thin (HTTP + rendering). Domain logic lives in
`modules/`. Infra lives in `lib/`. The web app **never** touches portals — only
the auto-apply worker does.

## 4. Data model (Prisma)

Core entities and relationships:

- **User** 1—* **Resume** 1—* **ResumeAnalysis** / **ResumeSkill** / **TailoredResume**
- **User** 1—* **JobTarget** 1—* **SkillMatch** / **Application** / **TailoredResume**
- **User** 1—1 **Subscription** (Stripe) and 1—1 **AutoApplyPreference**

`Application` carries a full audit trail (status, mode, attempts,
`failureReason`, `externalRef`, `submittedAt`) — essential for debugging and
compliance. See `prisma/schema.prisma`.

## 5. Key flows

### Resume analysis

`POST /api/resume/analyze` → `resume.service.ingestAndAnalyzeResume`:
parse (pdf-parse/mammoth) → `resume.analyzer.analyzeResume` (Claude structured
output, validated by Zod) → persist analysis + normalized skills; `Resume.status`
tracks each transition (`PARSED → ANALYZING → ANALYZED | FAILED`).

### Skill matching (40% gate)

`matching.service.scoreMatch` is a **pure function** (fully unit-tested):
normalized set intersection of resume skills vs. role required skills →
`score` (0–100) and `meetsThreshold` (≥ `SKILL_MATCH_THRESHOLD`, default 40).
`computeAndStoreMatch` persists the result as a `SkillMatch`.

### Auto-apply (Pro)

Web app enqueues a BullMQ job → `autoapply.worker` runs out-of-band:
1. Gate on active Pro subscription + auto-apply enabled.
2. Recompute match; **skip** if below the user's minimum (never below 40%).
3. Resolve a **portal adapter** and delegate.
4. Record the outcome (submitted / awaiting_user / failed).

## 6. Auto-apply compliance model ⚠️

Automating submissions on portals like Naukri/LinkedIn/Indeed generally
**violates their Terms of Service** and risks user account bans and legal
exposure. The architecture makes compliance a first-class, per-portal decision
via `IntegrationMode`:

- **`official_api`** — portal offers a sanctioned API/partner program.
- **`assisted`** (default) — we tailor + pre-fill; the user reviews and submits.
- **`automated`** — full automation; enable only where explicitly permitted.

The included `NaukriAdapter` is an **assisted-mode stub**: it returns a handoff
link rather than submitting. New adapters default to `assisted`.

## 7. Security & configuration

- All env vars validated at boot (`lib/env.ts`); missing/invalid config fails fast.
- Secrets never committed (`.gitignore` covers all `.env*`).
- Stripe webhooks verify signatures against the raw body.
- Security headers set in `next.config.ts`.

## 8. Not yet built (see ROADMAP.md)

Auth wiring, object storage for uploaded files, resume tailoring generator,
job ingestion, dashboard UI, real portal integrations, rate limiting, and
observability.
