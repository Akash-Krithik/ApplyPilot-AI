# ApplyPilot AI

AI resume analysis, role-fit scoring, resume tailoring, and (compliant)
assisted auto-apply.

> **Status: v0.1 — architecture scaffold.** The foundation is in place
> (data model, core services, module boundaries, API stubs). Features are built
> out per [`docs/ROADMAP.md`](docs/ROADMAP.md).

## What it does

1. **Analyze** — parse a resume (PDF/DOCX) and extract skills, seniority,
   strengths, and gaps using Claude.
2. **Match** — score fit against a role; gated at a **40% skill match**.
3. **Tailor** — generate a role-specific resume variant.
4. **Apply** — Pro subscribers unlock **assisted auto-apply** across supported
   portals.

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

### Installing Node.js (Windows)

This machine doesn't have Node yet. Install it, then reopen the terminal:

```powershell
winget install OpenJS.NodeJS.LTS
```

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
