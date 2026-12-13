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

## Architecture

```mermaid
flowchart LR
  UI[Next.js App Router UI] --> S[(localStorage)]
  UI --> E[TS engine: scheduler / SRS / readiness]
  UI -. optional .-> SB[(Supabase Postgres + RLS)]
  API[FastAPI service] --> PE[Python engine port]
  E <-. same rules, tested in both .-> PE
```

- **Web (TypeScript):** Next.js 16 App Router, strict TS, Tailwind v4, Recharts, Motion, Monaco. Local-first: everything works offline with no account.
- **API (Python):** `api/` is a FastAPI port of the scheduling, spaced-repetition and readiness engine, with pydantic validation and pytest. It lets other tools (bots, scripts, notebooks) reuse the same logic.
- **Cloud (optional):** `supabase/migrations/` defines tables with row-level security; sync is manual push/pull and only active when env vars are set.

## Run it

```bash
# web app
npm install
npm run dev            # http://localhost:3000
npm test               # 34 unit tests
npm run build

# python engine API
python -m venv .venv-api && .venv-api/Scripts/activate   # Windows; use bin/activate on macOS/Linux
pip install -r api/requirements.txt
python -m pytest api -q
uvicorn api.main:app --reload                              # docs at http://localhost:8000/docs
```

Optional cloud sync: copy `.env.example` to `.env.local`, add your free Supabase project URL and anon key, then run the SQL in `supabase/migrations/`.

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
- Supabase sync has not been tested against a live project and is manual, not automatic.
- Tested via lint, type checks, unit tests and a production build, not by a full manual browser pass.

## Project layout

```
src/app/(app)/     pages (today, roadmap, dsa, interview, jobs, ...)
src/lib/curriculum 120 days across 6 phase files
src/lib/engine     scheduler, spaced repetition, readiness (+ tests)
api/               FastAPI engine service (+ pytest)
supabase/          SQL migrations with RLS
scripts/           link checker
```
