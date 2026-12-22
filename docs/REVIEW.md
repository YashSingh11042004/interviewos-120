# Engineering review (branch `feature/hiring-platform`)

Scope: the whole repo as it stood before the hiring portal work (commit `f9276f2`). Each finding has a status: **fixed**, **addressed by the portal design**, or **open** with a reason.

## Security and data

| # | Finding | Status |
| --- | --- | --- |
| 1 | No multi-user model at all. All data lives in one browser's localStorage, so HR and candidate roles cannot share anything. | Addressed: portal uses Supabase Auth with roles (`docs/hiring-platform.md`). |
| 2 | `0001_init.sql` creates six RLS tables that the app never reads or writes. Schema and app drifted apart. | Open for the prep app (see #9). The portal uses new tables. |
| 3 | `profiles` had a blanket "own rows" policy, so any user could update any column, including a future `role`. | Fixed: `0004` revokes update and grants only `display_name, full_name, start_date`. The DB tests assert `set role = 'admin'` is denied. |
| 4 | Sign-up on `/login` created accounts with no role or profile. | Fixed: sign-up moved to `/portal/register`; the role is read in a trigger, `admin` is never accepted from metadata. |
| 5 | Company verification and invite codes had no owner. A company name alone could go live. | Fixed: companies start `pending`; only `admin_set_company_verification` (admin-only RPC) changes it; roles cannot go `open` until verified (trigger). Invite code is in a table candidates cannot read. |
| 6 | Pipeline state could be edited directly. | Fixed: `submissions`, `incentives`, `onboarding_cases` and `onboarding_items` accept no direct client writes; transitions go through `move_submission` and review RPCs. |
| 7 | Candidate contact data could leak to any recruiter. | Fixed: candidate profiles are visible only when `discoverable` (consent) or after the candidate applied to that recruiter's company. Contact email is optional and candidate-controlled. |
| 8 | Prep-app cloud sync pushes the whole localStorage blob and overwrites the cloud copy (no merge, no conflict check). | Open. The sync card asks for confirmation and the README documents it. A versioned merge would be the next step. |

## Code quality

| # | Finding | Status |
| --- | --- | --- |
| 9 | Two persistence layers in the prep app: `store.ts` (`interviewos120:v1`) and `useLocal.ts` (`interviewos120:<key>`), plus the Supabase blob. Hard to reason about. | Open. Consolidating is a refactor with migration risk; deferred. |
| 10 | Two baseline lint warnings in `(app)/page.tsx` (unused `H`, unused `todayMinutes`). | Fixed. |
| 11 | README said `.env.example` exists; the file was missing. | Fixed: added. |
| 12 | README claimed "34 unit tests" for the whole app. Count changes with each feature. | Fixed: README no longer hard-codes a count. |
| 13 | Python API duplicates the TS engine. The "same rules" claim relies on manual sync. | Open. Only the TS engine is used by the UI. Sharing one implementation would need a wasm or service boundary. |
| 14 | Portal code had no tests. | Fixed: `domain.test.ts` covers transitions, incentives, onboarding validation and zod schemas. DB tests cover RLS and RPCs. |
| 15 | No DB tests and no CI for SQL. | Fixed: `npm run test:db` plus a `db` CI job with a Postgres service container. |
| 16 | Dependency audit: `dompurify` (high, via `monaco-editor`) in production; `vitest`/`tinypool` (critical) in dev. | See the "Dependencies" section below. |

## Architecture notes

- `cacheComponents` is on, so portal and prep pages are client-rendered behind `ClientOnly`. That is fine for a signed-in tool, and it avoids build-time reads of browser storage. It also means no SEO content.
- Next.js 16 uses `proxy.ts` instead of `middleware.ts`. The portal does not need a proxy because the browser Supabase client refreshes sessions and RLS is the real boundary.
- Client-side role guards (`RoleGate`) are UX only. Every table and RPC enforces the same rule in Postgres.

## Dependencies

See the final report in the pull request for the audit result after the upgrade attempt.
