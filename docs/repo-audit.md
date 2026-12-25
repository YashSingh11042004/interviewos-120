# Repository audit

Snapshot: `main` at `18833b1` (marketplace merged), plus the Resume Vault change on `feature/resume-vault`. Audit date: 25 December 2026.

## Instructions and conventions found
- `AGENTS.md`: the Next.js version in use has breaking changes; the agent is told to read `node_modules/next/dist/docs/` before writing code. This change followed the existing patterns (client components, RoleGate, typed API modules) instead of new framework features.
- `docs/hiring-platform.md` and `docs/marketplace.md` are design contracts. The SQL is authoritative; TypeScript mirrors the rules for UI feedback.
- Git: default branch `main`. Feature branches are merged through pull requests; CI runs typecheck, lint, unit tests and build (`web`), pytest (`api`) and the database suite on Postgres 16 (`db`).

## Stack in use
- Web: Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS 4, zod 4, Recharts, Motion, Monaco.
- Data: Supabase (Postgres, Auth, RLS, Storage, PostgREST RPC). Local-first browser storage for the preparation app.
- Engine service: FastAPI with pytest (not used by the UI).
- Tests: Vitest (unit), `node --test` against Postgres 16 (database, RLS and RPC behaviour), pytest.

## Existing functionality (verified by reading code and running tests)
- Preparation app: curriculum, scheduler, DSA bank, interview simulator, revision, analytics, job tracker, export, reminders, backup. Unit tests cover the engine and evaluator.
- Hiring portal: companies with verification, openings, pipeline, interviews, incentives, onboarding templates and cases, candidate profiles with discoverability, notifications. Database tests cover RLS and RPCs.
- Marketplace (merged in PR #3): freelance recruiters, requirements, consent tokens, submissions, bonus ledger, ratings; client projects, proposals, comparison, awards, milestones, reviews; admin verification, metrics, disputes, moderation, audit.

## Gaps and risks found during the audit
- Only one company per user account (`company_members.user_id` is unique). Multi-company membership would need a schema change.
- No plans, entitlements or billing of any kind. Entitlement enforcement does not exist.
- Interview scorecards, offers, public careers pages, invoices, automation and global search do not exist.
- Hiring-side candidates were previously only user accounts or links; the Resume Vault adds company-owned candidate records (this change).
- Storage objects cannot be deleted by clients; removing a resume is a support task.
- Several list queries are not paged (talent pool, openings, pipeline, candidate search is paged).
- Profile visibility fix (from the marketplace) must be preserved when editing policies.
- The web app has no end-to-end browser tests. UI behaviour is checked by typecheck, lint, unit tests and the production build only.
- Docker and a local Postgres are needed to run `npm run test:db`.

## Uncommitted work
At the start of this change the working tree held only the untracked `docs/product-overview/` folder from an earlier task. It was left untouched and is not part of the commit.
