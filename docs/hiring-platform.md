# Hiring Platform (`/portal`): design contract

This document is the source of truth for the hiring portal. The SQL in `supabase/migrations/0003-0005`, the TypeScript in `src/lib/hiring/`, and every page under `src/app/portal/` must match it. If you need to change a name, change this file first.

The portal is **separate from the personal prep app** (`/`, `/dsa`, ...). The prep app stays local-first with no account. The portal needs real accounts, roles and row-level security, so it runs on Supabase (Postgres + Auth + RLS). Without `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` the portal shows a setup notice and nothing else breaks.

## 1. Actors and roles

| Role | Who | Can |
| --- | --- | --- |
| `candidate` | Job seeker | Maintain profile, opt in to discovery, browse open roles and apply, withdraw, see own applications, fill onboarding forms |
| `hr` | Recruiter at one company (`company_members`) | Manage company profile, post and edit openings, browse the discoverable talent pool, nominate candidates, run the pipeline, schedule interviews and record feedback, see referral incentives it earned, manage onboarding templates and review onboarding items |
| `owner` (an `hr` with `company_members.role = 'owner'`) | Company admin | Everything an `hr` can do, plus approve / pay referral incentives |
| `admin` | Platform operator | Verify or reject companies. Set manually in SQL. Never self-assignable |

A user has exactly one role in `profiles.role`. Clients can never change it (column grants, see §4).

## 2. Tables

All tables live in `public`, use `snake_case`, and have RLS enabled. `user_id`-style columns reference `public.profiles(id)` (not `auth.users`) so PostgREST can embed names, e.g. `candidate:profiles!submissions_candidate_id_fkey(full_name)`.

- **profiles** (existing from 0001, altered): `id` PK → `auth.users`, `role` (`candidate|hr|admin`, default `candidate`), `full_name`, existing `display_name`, `start_date`, `created_at`, `updated_at`. No email column (contact details live in `candidate_profiles.contact_email`, shared only by the candidate's choice).
- **companies**: `id`, `name` (2–120), `website` (http(s) or null), `industry`, `location`, `about` (≤2000), `verification` (`pending|verified|rejected`, default `pending`), `created_by`, `created_at`, `updated_at`.
- **company_invites**: `company_id` PK → companies, `code` unique (8 hex chars). Readable by members only, so candidates never see it.
- **company_members**: `(company_id, user_id)` PK, `user_id` unique (one company per recruiter), `role` (`owner|recruiter`), `created_at`.
- **candidate_profiles**: `user_id` PK → profiles, `headline` (≤140), `summary` (≤2000), `location`, `years_experience` numeric(4,1) 0–60, `expected_ctc_lpa` numeric(6,2), `skills text[]` (lower-cased, trimmed, de-duplicated by trigger), `resume_url`, `linkedin_url`, `github_url` (http(s) or null), `contact_email` (optional), `open_to_work` bool default true, `discoverable` bool default false (**consent**: HR can see and nominate the candidate only when true), `updated_at`.
- **job_openings**: `id`, `company_id`, `created_by`, `title` (3–120), `description` (≤8000), `location`, `employment_type` (`full_time|part_time|contract|intern`), `work_mode` (`onsite|hybrid|remote`), `min_years`, `max_years`, `salary_min_lpa`, `salary_max_lpa`, `skills text[]`, `referral_bonus_inr` int ≥0 default 0, `openings_count` int ≥1 default 1, `status` (`draft|open|paused|closed`, default `draft`), `created_at`, `updated_at`.
- **onboarding_templates**: `id`, `company_id`, `name`, `is_default` bool. At most one default per company (partial unique index), `created_at`, `updated_at`.
- **onboarding_template_items**: `id`, `template_id`, `position` int, `kind` (`form|document|acknowledgement|task`), `title`, `description`, `required` bool default true, `due_days` int 0–365 null, `fields jsonb` (array, see §6).
- **submissions** (one row per candidate per opening): `id`, `opening_id`, `candidate_id` → profiles, `source` (`applied|nominated`), `referrer_id` → profiles (the nominating recruiter, null when applied), `stage` (see §5, default `submitted`), `note` (≤1000), `match_score` int 0–100 null, `created_by`, `created_at`, `updated_at`, `stage_changed_at`. Unique `(opening_id, candidate_id)`.
- **submission_events** (timeline): `id` bigint identity, `submission_id`, `actor_id`, `kind` (`created|stage|note`), `from_stage`, `to_stage`, `body` (≤2000), `created_at`. `note` events are HR-internal.
- **interviews**: `id`, `submission_id`, `scheduled_at` timestamptz, `mode` (`video|phone|onsite|take_home`), `interviewer`, `meeting_url` (http(s) or null), `status` (`scheduled|completed|cancelled|no_show`, default `scheduled`), `rating` int 1–5 null, `recommendation` (`strong_yes|yes|no|strong_no`) null, `feedback` (≤4000), `created_by`, `created_at`, `updated_at`.
- **incentives** (referral bonus ledger): `id`, `submission_id` unique, `referrer_id` → profiles, `company_id`, `amount_inr` int ≥0, `status` (`pending|payable|approved|paid|void`), `payment_reference`, `paid_at`, `approved_by`, `approved_at`, `created_at`, `updated_at`.
- **onboarding_cases**: one per selected submission. `id`, `submission_id` unique, `company_id`, `candidate_id`, `template_id` null, `status` (`active|completed|cancelled`), `target_join_date` date null, `completed_at`, `created_at`, `updated_at`.
- **onboarding_items**: copies of template items for a case. `id`, `case_id`, `position`, `kind`, `title`, `description`, `required`, `due_on` date null, `fields jsonb`, `status` (`pending|submitted|approved|rejected`, default `pending`), `response jsonb` (default `{}`), `submitted_at`, `reviewed_by`, `reviewed_at`, `review_note` (≤1000).
- **notifications**: `id`, `user_id`, `title`, `body`, `link` (internal path or null), `read_at`, `created_at`.
- **Views**: `my_interviews` (security-invoker = false, filtered to `auth.uid()` inside the view): `interview_id`, `opening_title`, `company_name`, `scheduled_at`, `mode`, `meeting_url`, `status`. It hides `rating`, `recommendation`, `feedback`, `interviewer`.

## 3. Helper functions (SQL, `security definer`, `stable`, `set search_path = public`)

Helpers exist so RLS policies never recurse into the table they protect.

- `is_company_member(cid uuid) → bool`
- `is_company_owner(cid uuid) → bool`
- `is_admin() → bool`
- `has_role(r text) → bool` (role of `auth.uid()`)
- `company_is_verified(cid uuid) → bool`
- `opening_company(oid uuid) → uuid`
- `submission_company(sid uuid) → uuid` (via the opening)
- `template_company(tid uuid) → uuid`
- `case_company(cid uuid) → uuid`, `case_candidate(cid uuid) → uuid`
- `can_view_profile(uid uuid) → bool`: self, or `uid` is a candidate with `discoverable`, or the caller is `hr` and the candidate has a submission to one of the caller's companies, or both are members of the same company
- `can_view_candidate(uid uuid) → bool` (for `candidate_profiles`): same rule as above, but `discoverable` only counts for `hr` callers

## 4. Grants and RLS

Do not rely on default grants. Revoke, then grant columns.

- `profiles`: `revoke update on profiles from authenticated`, then `grant update (display_name, full_name, start_date)`. Insert and delete come only from the auth trigger. Select: `id = auth.uid() or can_view_profile(id)`.
- `companies`: select when `verification = 'verified'`, or caller is a member, or caller is admin. Update: members only, columns `name, website, industry, location, about`. `verification` changes only through `admin_set_company_verification`.
- `company_invites`: select members only. No client writes.
- `company_members`: select own row, or members of the same company. No client writes.
- `candidate_profiles`: select `can_view_candidate(user_id)`. Insert and update own row, and only when `has_role('candidate')`. No delete.
- `job_openings`: select when member, or (`status = 'open'` and company verified). Insert: member, with `created_by = auth.uid()`. Update: member. Delete: member and `status = 'draft'`. Trigger `job_openings_guard` raises if `status` moves to `open` while the company is not verified.
- `onboarding_templates`: all operations for members of `company_id`. Writes should go through `save_onboarding_template` (§7); direct delete is allowed for members.
- `onboarding_template_items`: all operations via `template_company(template_id)` membership.
- `submissions`: select for members of `submission_company(id)` or for `candidate_id = auth.uid()`. **No client writes.** Everything goes through RPCs.
- `submission_events`: select for members (all kinds), or for the candidate on `kind in ('created','stage')`. Insert from clients only as `kind = 'note'`, `actor_id = auth.uid()`, caller is a member.
- `interviews`: all operations for members of `submission_company(submission_id)`. Candidates read through `my_interviews` only.
- `incentives`: select when `referrer_id = auth.uid()` or caller is owner of `company_id`. **No client writes.**
- `onboarding_cases`: select for members of `company_id` or `candidate_id = auth.uid()`. **No client writes.**
- `onboarding_items`: select for members of `case_company` or the case's candidate. **No client writes.**
- `notifications`: select own. Update own, columns `read_at` only. Inserts only via `notify_user` / `notify_company` (security definer).

Every RPC does `if auth.uid() is null then raise exception 'not authenticated'`, grants execute to `authenticated` only (revoke from `public` and `anon`), and raises readable messages (`raise exception 'Invalid transition: selected → screening'`). The UI shows `error.message` as-is.

## 5. Pipeline stages and transitions

Stages: `submitted, screening, interview, selected, joined, rejected, withdrawn`.

| From | To | Actor |
| --- | --- | --- |
| submitted | screening, rejected | recruiter |
| submitted | withdrawn | candidate or recruiter |
| screening | interview, rejected | recruiter |
| screening | withdrawn | candidate |
| interview | selected, rejected | recruiter |
| interview | withdrawn | candidate |
| selected | joined, rejected | recruiter (`joined` also requires the onboarding case to be `completed`) |
| selected | withdrawn | candidate (declined offer) |

`joined`, `rejected` and `withdrawn` are terminal. Only the table above is allowed. Keep `domain.ts` (TS) in sync; SQL is authoritative and tests cover both.

`move_submission(p_submission, p_to_stage, p_note)` is the only way to change stage. It:

1. Checks the transition and the actor (candidate → own submission only; recruiter → member of the opening's company).
2. Updates `stage`, `stage_changed_at`, and inserts a `stage` event.
3. Side effects:
   - **→ selected:** create the onboarding case from the company's default template (`due_on = today + due_days`; case is `completed` immediately if there are zero items). If `referrer_id` is set and the opening has `referral_bonus_inr > 0`, create an incentive with `status = 'pending'`. Notify the candidate. Notify the referrer.
   - **→ joined:** incentive `pending → payable`. Notify referrer and candidate.
   - **→ rejected / withdrawn:** incentive `pending|payable → void`. Onboarding case (if any, still active) → `cancelled`. Notify the other side.

## 6. Onboarding item rules

`fields` is a JSON array: `{ "key": "blood_group", "label": "Blood group", "type": "text|textarea|number|date|select|checkbox|url", "required": true, "options": ["A+","B+"] }` (`options` only for `select`).

`submit_onboarding_item` validation (SQL, mirrored in `domain.ts`):

- `form`: every required field must be present and non-empty (checkbox must be `true`).
- `document`: `response.url` must be an http(s) URL.
- `acknowledgement`: `response.acknowledged` must be `true`.
- `task`: no extra fields required.

Status flow: `pending|rejected → submitted` (candidate) → `approved|rejected` (recruiter). Rejection requires a note. When every required item is `approved`, the case becomes `completed` and every member of the company is notified.

## 7. RPC surface (names and signatures are the contract)

| Function | Params | Returns | Caller |
| --- | --- | --- | --- |
| `apply_to_opening` | `p_opening uuid, p_note text default ''` | `uuid` (submission id) | candidate |
| `nominate_candidate` | `p_opening uuid, p_candidate uuid, p_note text default ''` | `uuid` | recruiter; candidate must be `discoverable`; opening must be `open` |
| `move_submission` | `p_submission uuid, p_to_stage text, p_note text default ''` | `void` | candidate or recruiter |
| `submit_onboarding_item` | `p_item uuid, p_response jsonb` | `void` | candidate of the case |
| `review_onboarding_item` | `p_item uuid, p_approve boolean, p_note text default ''` | `void` | recruiter |
| `set_incentive_status` | `p_incentive uuid, p_status text, p_reference text default null` | `void` | owner only. `payable→approved`, `approved→paid` (needs reference), `pending|payable|approved→void` |
| `save_onboarding_template` | `p_template uuid, p_name text, p_is_default boolean, p_items jsonb` | `uuid` | recruiter. `p_template` null = create. Replaces all items atomically |
| `admin_set_company_verification` | `p_company uuid, p_status text` | `void` | admin (`verified|rejected|pending`) |
| `notify_user` / `notify_company` | `(uuid, text, text, text)` / `(uuid, text, text, text)` | `void` | internal, not granted to clients |

Duplicate application or nomination raises `'already submitted to this opening'`.

Other writes are direct table operations under RLS: profile name, `candidate_profiles` upsert, companies update, `job_openings` CRUD, `onboarding_templates` delete, `interviews` CRUD, `submission_events` note insert, notification read flag.

## 8. Triggers

- `on_auth_user_created` (after insert on `auth.users`) → `handle_new_user()`. Reads `raw_user_meta_data`:
  - `role`: `hr` or `candidate` (anything else → `candidate`; `admin` is never accepted).
  - `full_name`.
  - `hr` with `invite_code` → join that company as `recruiter`. Invalid code raises `'Invalid company invite code'`.
  - `hr` without invite code → `company_name` (≥2 chars, else raises `'Company name is required for recruiter accounts'`) creates a `pending` company, invite row, and `owner` membership.
  - `candidate` → empty `candidate_profiles` row.
- `touch_updated_at` on `companies, candidate_profiles, job_openings, onboarding_templates, submissions, interviews, incentives, onboarding_cases`.
- `candidate_profiles_normalize`: lower-cases, trims and de-duplicates `skills`.
- `job_openings_guard`: see §4.

## 9. Match score

`skill_match_pct(candidate text[], opening text[]) → int|null`: `null` if the opening has no skills. Otherwise `round(100 * count(opening skills present in candidate skills) / count(opening skills))`. Stored on the submission when it is created.

## 10. Frontend contract

- `src/lib/hiring/types.ts`: row types and enums, snake_case, same names as the columns.
- `src/lib/hiring/domain.ts`: `STAGES`, `canTransition(from, to, actor)`, `nextIncentiveStatus`, `onboardingProgress(items)`, `validateFormResponse(item, response)`, `formatINR`, `formatLPA`, `stageLabel`.
- `src/lib/hiring/schemas.ts`: zod schemas for candidate profile, opening, company, template items, interview, nomination.
- `src/lib/hiring/api.ts`: typed wrappers over the browser client (`getSupabase()`). Every function throws `Error(message)` on failure. Pages never call `supabase` directly.
- `src/lib/hiring/session.tsx`: `PortalSessionProvider` and `usePortalSession()` returning `{ user, profile, role, company, membership, loading, refresh, signOut }`.
- `src/lib/portal/nav.ts`: nav items per role (owned by the lead).
- Routes: see §11.
- Shared UI: `src/components/ui.tsx` (existing). Portal-only components live under `src/components/portal/<area>/`.

## 11. Routes and ownership

| Route | Owner area |
| --- | --- |
| `/login` (rewritten: sign-in only, link to register) | candidate |
| `/portal` (router by role) | lead |
| `/portal/register` (candidate or recruiter; recruiter picks new company or invite code) | candidate |
| `/portal/candidate`, `/portal/candidate/profile`, `/portal/candidate/openings`, `/portal/candidate/applications` | candidate |
| `/portal/candidate/onboarding` | onboarding |
| `/portal/hr`, `/portal/hr/company`, `/portal/hr/openings`, `/portal/hr/openings/[id]`, `/portal/hr/talent`, `/portal/hr/incentives` | hr |
| `/portal/hr/onboarding` (templates), `/portal/hr/onboarding/cases`, `/portal/hr/onboarding/cases/[id]` | onboarding |
| `/portal/admin` (company verification queue) | onboarding |
| `/portal/notifications` | lead |

Pages are client components (`"use client"`) that read `usePortalSession()` and call `api.ts`. Each page guards its role. The layout (`src/app/portal/layout.tsx`) owns session loading and the nav shell. RLS is the real security boundary; client guards only improve UX.

## 12. Verification bar

- `npm run typecheck`, `npm run lint` (0 errors, no new warnings), `npm test` (unit tests for `domain.ts`, `schemas.ts`).
- `npm run test:db`: applies `supabase/migrations` to a real Postgres (Docker in CI) with stub `auth` schema and roles, then asserts RLS and RPC behavior from `supabase/tests/`.
- `npm run build` passes with every portal route prerendered.
