# InterviewOS 120

**A 120-day interview-prep operating system for AI Engineer, GenAI, and Software Engineer roles.**
It plans your day around a strict 4-hour budget, adapts when a hard problem runs long, and tracks evidence (not feelings) of readiness.

![CI](https://github.com/YashSingh11042004/interviewos-120/actions/workflows/ci.yml/badge.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Python](https://img.shields.io/badge/Python-3.12-3776ab)
![License](https://img.shields.io/badge/cost-100%25%20free%20to%20run-brightgreen)

> This app does not promise jobs, salaries, or outcomes. It gives you a structured plan and honest signals.

## Highlights

| Area | What it does |
| --- | --- |
| **120-day curriculum** | Six phases, every day with objectives, a lesson, four 60-minute blocks, a coding task, interview questions, a real-world exercise, revision, completion criteria and a fallback task |
| **Smart scheduling** | 4-hour daily cap; unfinished blocks are deferred (never lost), coding is protected, enrichment is trimmed first; checkpoint days absorb catch-up |
| **DSA bank** | 140 problems across 17 patterns; hints reveal one at a time; the solution stays locked until you attempt; attempts feed spaced repetition |
| **Spaced repetition** | 1 / 3 / 7 / 14 / 30-day reviews; weak items step back and repeat sooner |
| **Interview simulator** | 90 questions, 15 categories, timer, Monaco editor, 7-dimension rubric with anti-inflation caps (deterministic, no LLM) |
| **Job search from day 1** | Tracker, company research cards (with source + date fields), ATS keyword checker, message and negotiation templates |
| **Projects** | 3 portfolio projects with 36 milestones and truthful resume-bullet templates |
| **Analytics** | Study hours, consistency, phase progress, mock trend, weak topics, evidence-based readiness score |
| **Extras** | Keyboard shortcuts, opt-in reminders, print/PDF export, JSON backup, optional Supabase sync |

## Hiring portal (`/portal`)

A multi-role hiring workspace that sits next to the prep app. It needs real accounts, so it runs on Supabase (Postgres + Auth + row-level security).

| Role | What they do |
| --- | --- |
| **Candidate** | Build a profile, opt in to discovery (consent), browse verified open roles and apply, track stages and interviews, withdraw, complete onboarding forms |
| **Recruiter (HR)** | Register a company or join with an invite code, post roles, browse the talent pool and nominate candidates, run the pipeline (submitted → screening → interview → selected → joined), schedule interviews with feedback, manage onboarding templates and review onboarding items |
| **Company owner** | Everything a recruiter does, plus approve and pay referral bonuses (pending → payable → approved → paid) |
| **Platform admin** | Verify or reject companies before their roles go live |

Key rules are enforced in Postgres, not only in the UI: candidates see only verified, open roles; discovery is opt-in; stage transitions go through `move_submission`; selecting a candidate creates an onboarding checklist and, for nominated candidates, a pending referral bonus; a candidate cannot join until onboarding is complete. The full contract is in [`docs/hiring-platform.md`](docs/hiring-platform.md).

Setup: create a free Supabase project, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (see `.env.example`), and apply `supabase/migrations/` in order (SQL editor or `supabase db push`). Without these variables the portal shows a setup notice and the prep app works as before. To make a platform admin, set `profiles.role = 'admin'` for that user in SQL; the app never allows self-assignment.

## Marketplace (`/portal`)

Two marketplace workflows share the same portal, database and access rules. The full contract is in
[`docs/marketplace.md`](docs/marketplace.md).

- **Freelance recruiters.** Independent recruiters keep a private talent pool. Candidates consent through a one-time
  link (no account needed), recruiters submit consenting candidates to published company requirements, and bonuses
  move from pending to eligible (after joining or a retention period) to approved and paid. Payments are recorded by
  reference; the app does not move money.
- **Client project bidding.** Clients publish projects, companies submit one proposal each (with revisions), clients
  compare proposals with server-side paging, shortlist, request meetings, award one company, approve milestones and
  both sides review each other after completion.
- **Administration.** Recruiter and company verification, live metrics, disputes, review moderation and an audit log.

Apply migrations `0006`–`0009` after the earlier ones. Storage uses one private bucket, `marketplace-private`.

## Architecture

```mermaid
flowchart LR
  UI[Next.js App Router UI] --> S[(localStorage)]
  UI --> E[TS engine: scheduler / SRS / readiness]
  UI -. optional .-> SB[(Supabase Postgres + RLS)]
  PORTAL[/portal hiring UI/] -- supabase-js + RPC --> SB
  API[FastAPI service] --> PE[Python engine port]
  E <-. same rules, tested in both .-> PE
```

- **Web (TypeScript):** Next.js 16 App Router, strict TS, Tailwind v4, Recharts, Motion, Monaco. The prep app is local-first: everything works offline with no account.
- **Hiring portal:** `src/app/portal/` pages, `src/lib/hiring/` (types, pure domain rules, zod schemas, typed API layer, session provider). Business rules live in SQL (`supabase/migrations/0003`–`0005`) and are mirrored in `domain.ts` for instant UI feedback.
- **API (Python):** `api/` is a FastAPI port of the scheduling, spaced-repetition and readiness engine, with pydantic validation and pytest. It lets other tools (bots, scripts, notebooks) reuse the same logic.
- **Database tests:** `supabase/tests/` runs every migration on a real Postgres and asserts RLS, column grants and RPC behavior for each role (`npm run test:db`).

## Run it

```bash
# web app
npm install
npm run dev            # http://localhost:3000
npm test               # unit tests (curriculum, engine, interview, videos, hiring rules)
npm run test:db       # RLS and RPC tests; needs TEST_DATABASE_URL (see below)
npm run build

# python engine API
python -m venv .venv-api && .venv-api/Scripts/activate   # Windows; use bin/activate on macOS/Linux
pip install -r api/requirements.txt
python -m pytest api -q
uvicorn api.main:app --reload                              # docs at http://localhost:8000/docs
```

Optional cloud sync and the hiring portal: copy `.env.example` to `.env.local`, add your free Supabase project URL and anon key, then apply the SQL in `supabase/migrations/` in order.

Database tests against a throwaway Postgres (Docker):

```bash
docker run -d --name ios-pg -e POSTGRES_PASSWORD=postgres -p 55432:5432 postgres:16-alpine
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/postgres npm run test:db
```

## Keyboard shortcuts

`g` then `o` overview · `t` today · `r` roadmap · `d` DSA · `i` interview · `j` jobs · `v` videos · `a` analytics · `?` help

## Design decisions

- **Evidence over vibes:** the readiness score weights mock interviews at 30% and is flagged "insufficient evidence" until 3+ mocks exist.
- **No backlog spiral:** carried work competes for the same 4-hour cap; the lowest-priority blocks are deferred rather than stacking up.
- **No fabricated data:** job tracker, company research and video library start empty; no invented openings, salaries or video IDs.
- **Safe by default:** learner code is never executed on a server; no keys in the client; Supabase tables use RLS.

## Known limitations

- LeetCode slugs and numbers were written from memory and are not verified; docs links were checked (4 dead links fixed) with `scripts/check-links.mjs`.
- Video Library ships empty (paste your own YouTube links).
- Prep-app Supabase sync is manual push/pull of the whole local state (no merge). It has not been tested against a live project.
- Hiring portal: resumes and onboarding documents are links you paste (for example a Drive or LinkedIn URL); there is no file upload yet. Recruiters can only nominate candidates who opted in. Referral bonuses are tracked, not paid: the owner records the payment reference after paying outside the app. Email notifications are not sent; notifications appear in the portal.
- Database tests cover SQL rules; the portal UI is verified by type checks, lint, unit tests and a production build, not a live end-to-end browser run.

## Project layout

```
src/app/(app)/     prep-app pages (today, roadmap, dsa, interview, jobs, ...)
src/app/portal/    hiring portal pages (candidate, hr, admin, onboarding)
src/lib/curriculum 120 days across 6 phase files
src/lib/engine     scheduler, spaced repetition, readiness (+ tests)
src/lib/hiring     portal types, pure rules, zod schemas, API layer, session
api/               FastAPI engine service (+ pytest)
supabase/          SQL migrations with RLS, RLS/RPC tests
docs/              design notes (hiring platform contract, review notes)
scripts/           link checker, database test runner
```
