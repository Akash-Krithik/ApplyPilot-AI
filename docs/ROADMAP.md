# ApplyPilot AI — Roadmap

Milestones are ordered by dependency. Each builds on the v0.1 scaffold.

> **How M3–M5 are built** is defined in [`AGENTIC_PLAN.md`](AGENTIC_PLAN.md):
> a checkpointed workflow with tiered models (Haiku/Sonnet), code-enforced
> 40% gate and approval, and no Opus in the daily path.

## ✅ M0 — Architecture & scaffold (done)

- Project structure, tooling (ESLint, Prettier, Vitest), strict TypeScript.
- Prisma data model (users, resumes, analyses, skills, jobs, matches,
  applications, subscriptions, auto-apply prefs).
- Core lib: env validation, DB/AI/Stripe clients, logger.
- Feature modules with typed interfaces: resume, matching (40% gate), billing,
  auto-apply (queue + worker + pluggable portals).
- API stubs: health, resume analyze, Stripe webhook. Landing page.

## ✅ M1 — Auth & accounts (done)

- Wire Auth.js (NextAuth v5) with the Prisma adapter (tables already in schema).
- Replace the `demo-user` placeholder in API routes with the session user.
- Protected dashboard layout; sign-in/up pages.

## ✅ M2 — Resume upload & analysis UX (done; S3/R2 storage still pending)

- Object storage (S3/R2) for uploaded files; store `fileUrl`.
- Upload UI with drag-and-drop, progress, and error states.
- Analysis results view: summary, seniority, skills, strengths, gaps.
- Background analysis via a queue (reuse BullMQ) for large files.

## ✅ M3 — Role fit & tailoring (done; DOCX export pending, PDF via print)

- Job target creation (free-text + paste a JD → extract required skills w/ Claude).
- Match view: score, matched vs. missing skills, 40% gate messaging.
- **Tailored resume generator** (`TailoredResume`): Claude rewrites the resume
  for a target role; diff/preview + export (PDF/DOCX).

## 🟡 M4 — Billing & Pro (built; needs Stripe keys to test)

- Stripe Checkout flow (`billing.service.createProCheckout`) + billing page.
- Gate auto-apply features behind `canUseAutoApply`.
- Customer portal for plan management; dunning on `PAST_DUE`.

## ✅ M5 — Auto-apply (assisted-first) (done: auto-find, one-click apply, Gmail apply, tracker)

- Auto-apply preferences UI (portals, roles, locations, daily limit, min match).
- Scheduler that finds eligible jobs and enqueues assisted applications.
- **Assisted flow first** for each portal (compliant): pre-fill + handoff link.
- Application tracker (statuses, audit trail) in the dashboard.

## 🟡 M6 — Portal integrations (Greenhouse/Lever/Ashby listing done; LinkedIn/Naukri/Indeed: no free official apply API, so paste-in only)

- Evaluate each portal's ToS/official API before any automation.
- Implement `official_api` adapters where sanctioned partner programs exist.
- Playwright-based assisted helpers where only manual submission is allowed.
- **No `automated` mode ships without a documented legal basis.**

## 🟡 M7 — Hardening & scale (done: rate limiting, AI budgets, CI, data export/delete; pending: hosting, error tracking, tracing)

- Rate limiting (per-user, per-IP) on AI + upload endpoints.
- Observability: structured logs shipping, error tracking, tracing.
- Prompt caching for repeated system prompts; cost monitoring.
- CI (typecheck, lint, test), preview deploys, DB migrations in pipeline.
- Data retention & privacy (resume PII): deletion, export, consent.

## Cross-cutting backlog

- E2E tests (Playwright) for the core funnel.
- Accessibility pass on all UI.
- i18n if targeting non-English markets.
