# ApplyPilot AI

AI resume analysis, role-fit scoring, resume tailoring, and (compliant)
assisted auto-apply.

> **Status: v0.5 — working MVP.** Resume analysis, job matching, tailored resumes,
> auto-find from official job boards, one-click and email applying, and application
> tracking all work. See [`docs/ROADMAP.md`](docs/ROADMAP.md) for what is left.

## What it does

1. **Analyze** — parse a resume (PDF/DOCX/TXT) and extract skills, seniority,
   strengths and gaps (cheap "fast" model tier).
2. **Find** — follow companies on Greenhouse / Lever / Ashby (official, free,
   public listing APIs); new matching jobs are found on demand or every morning.
   Any other posting (LinkedIn, Naukri, Indeed…) can be pasted in.
3. **Match** — exact **40% skill-match gate** with requirement groups
   ("Java or Kotlin" counts once) and aliases; "I have this" lets users confirm
   a missing skill with a short description.
4. **Tailor** — rewrite resume bullets for one job; every change is fact-checked
   (no new numbers, skills or bigger titles) and can be restored; print to PDF.
5. **Apply** — open the official application page in one click, or send an
   approved email from the user's own Gmail; track outcomes (interview, offer…).
6. **Assistant** — a tool-using AI agent in the app and on WhatsApp (kept inside
   Meta's free tier) that finds jobs, tailors resumes and tracks applications.
7. **Plans** — Free (monthly caps), Pro, VIP pass (pays own usage) and VIP+ (free);
   see [`docs/GROWTH_PLAN.md`](docs/GROWTH_PLAN.md).

ApplyPilot never submits applications by bot: LinkedIn, Naukri and Indeed offer
no free official apply API, and automating them breaks their terms.

## Tech stack

Next.js 15 · TypeScript · Tailwind v4 · PostgreSQL/Prisma · Claude
(Haiku / Sonnet tiers, metered) · Stripe · BullMQ/Redis · Zod · Vitest.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the full design and
[`docs/ROADMAP.md`](docs/ROADMAP.md) for milestones.

## Getting started

### Prerequisites

- **Node.js ≥ 20.11** (not currently installed on this machine — see below)
- **PostgreSQL** and **Redis** running locally (or via Docker)
- An **Anthropic API key**

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env   # then fill in DATABASE_URL, ANTHROPIC_API_KEY, etc.

# 3. Set up the database
npm run db:migrate     # create tables
npm run db:seed        # optional: demo data

# 4. Run
npm run dev            # web app at http://localhost:3000
npm run worker:autoapply   # (separate terminal) auto-apply worker
```

### Local tips

- Postgres runs on host port **5433** (see docker-compose.yml) to avoid
  clashing with a locally installed Postgres.
- Set `AI_MODE="mock"` in `.env` to use the whole app without an Anthropic key.
- Gmail "apply by email" needs a free Google OAuth client; the in-app settings
  page (Jobs → Auto-find settings) has step-by-step instructions.

## Scripts

| Command                     | Description                          |
| --------------------------- | ------------------------------------ |
| `npm run dev`               | Start the Next.js dev server         |
| `npm run build` / `start`   | Production build / serve             |
| `npm run typecheck`         | TypeScript, no emit                  |
| `npm run lint`              | ESLint                               |
| `npm run test`              | Vitest                               |
| `npm run db:migrate`        | Prisma dev migration                 |
| `npm run db:studio`         | Prisma Studio                        |
| `npm run worker:autoapply`  | Run the auto-apply queue worker      |
| `npm run worker:discovery`  | Nightly auto-find scheduler          |
| `npm run billing:vip-invoices` | Bill VIP users for last month's AI usage (Stripe) |
| `npm run test:e2e`          | Browser test of the full funnel (run against a server with `AI_MODE=mock`; set `E2E_BASE_URL`) |

## ⚠️ A note on auto-apply & compliance

Automatically submitting applications on third-party portals (Naukri, LinkedIn,
Indeed, …) generally **violates their Terms of Service** and can get users'
accounts banned. This project treats compliance as a first-class, per-portal
decision (`official_api` / `assisted` / `automated`) and **defaults to
assisted mode**, where the user reviews and submits. See
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) §6.

## Project layout

```
src/app        Next.js routes (UI + API)
src/lib        Infra: env, db, ai, stripe, logger
src/modules    Domain features: resume, matching, billing, applications/autoapply
prisma         Schema + seed
docs           ARCHITECTURE.md, ROADMAP.md
```
