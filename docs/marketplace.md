# Marketplace: freelance recruiters and client project bidding

This document is the contract for the marketplace added on top of the hiring portal. The SQL in
`supabase/migrations/0006`–`0009` is authoritative; `src/lib/marketplace/domain.ts` mirrors the rules for instant
UI feedback. If a rule changes, change the migration first, then the domain file, then this document.

## 1. Roles

| Role | Created by | Can |
| --- | --- | --- |
| `candidate` | Sign-up | Existing hiring-portal candidate features |
| `hr` | Sign-up (new company or invite code) | Company hiring; company bidding on projects (members of a verified company) |
| `freelance` | Sign-up | Private talent pool, consent requests, submit consenting candidates to published requirements, bonus earnings |
| `client` | Sign-up (individual or business) | Create and manage projects, compare proposals, award, approve milestones, review |
| `admin` | SQL only, never self-assignable | Verify companies and recruiters, resolve disputes, moderate reviews, read the audit log and metrics |

Company membership is unchanged: a company has owners and recruiters (`company_members`). Owners approve and pay
recruiter bonuses and accept or decline project awards. Recruiters and owners both submit proposals and run the
project workspace. Freelance recruiters are not company members.

## 2. Module 1: freelance recruiting

### Flow

1. Company publishes a hiring requirement (`set_requirement_status(…, 'published')`). The company must be verified.
   Publishing notifies verified freelance recruiters.
2. Freelance recruiter adds a candidate to the private talent pool (`recruiter_candidates`).
3. Recruiter requests consent (`request_candidate_consent`). The one-time link `/consent/<token>` is shown once.
   The candidate opens it, with or without an account, and accepts or declines (`respond_candidate_consent`).
4. Recruiter submits the candidate (`submit_candidate`) and accepts the bonus terms in the same call. The bonus terms
   are stored as a snapshot in `recruiter_agreements`.
5. Company moves the submission: submitted → shortlisted → interview → selected → offer_accepted → joined, or
   rejected (`move_recruiter_submission`). Offer acceptance needs the agreed annual CTC (LPA).
6. Joining makes the bonus eligible (after any retention period). The owner approves and then records a payment
   reference (`confirm_bonus`). The app records payments; it does not transfer money.

### Rules

- **Consent.** Only `granted` consent allows submission. Consent is recorded through a token; the token is
  random, stored only as a SHA-256 hash, and expires after 14 days. The candidate can withdraw a granted consent
  with the same link. Withdrawal closes every open submission for that candidate and voids pending bonuses.
- **Visibility of candidates.** Companies never query `recruiter_candidates`. They read the
  `company_submission_candidates` view, which shows only consented candidates with a submission to that company,
  and never email or phone. The resume is opened through a signed URL; storage rules check the same conditions.
- **Duplicates and attribution.** `unique (requirement_id, candidate_key)` where the key is the normalized email.
  The first valid submission owns the candidate for that requirement. Rejections and withdrawals do not release it.
  A second submission (by any recruiter, or by the same recruiter) is refused with a generic message.
- **Bonus.** Created as `pending` at submission. Percentage bonuses are calculated when the offer is accepted, from
  the agreed CTC: `percent × CTC × 100000` INR. Fixed bonuses are set at submission. An interview or a shortlist never
  makes a bonus payable. States: pending → eligible (on joining, or after `bonus_retention_days`, via
  `refresh_due_bonuses`) → approved (owner) → paid (owner, reference required). Disputed is reachable from pending,
  eligible or approved. Void happens when a pending submission is rejected or withdrawn.
- **Frozen terms.** Bonus terms on a requirement cannot change once any candidate has been submitted.
- **Ratings.** The company rates a recruiter once, after joining. Recruiter rating is an aggregate view.

## 3. Module 2: client project bidding

### Lifecycle

`draft` → `published` → (`paused` ↔ `published`) → `awarded` (offer pending) → `accepted` → `in_progress` →
`in_review` (a milestone is waiting for approval) → `completed`. Also `closed`, `cancelled`, `disputed`.

Proposal stages shown to the client are derived, not stored: Receiving proposals → Under review → Shortlisted →
Meeting → Negotiation → Awarded.

### Rules

- **Publishing** needs a future proposal deadline and a budget range. Public projects are visible to members of
  verified companies. Unlisted projects are visible only to the client and to companies that bid.
- **One proposal per company per project.** Saving again updates the same proposal. Drafts are visible only to the
  company. Submitted proposals are visible to the company and to the client. Competitors never see each other's rows.
- **Revisions.** Allowed while the project is published or paused, before the deadline, for submitted or shortlisted
  proposals. Maximum 10 revisions. Each submission or revision is stored in `proposal_revisions`.
- **Currency.** A proposal must use the project's currency.
- **Milestones.** When present, milestone amounts must add up to the price.
- **Shortlisting** is a deliberate client action. Nothing selects the cheapest bid automatically.
- **Meetings.** Requested by the client for a shortlisted company, with time zone, agenda and an https link. The
  company accepts (adding a link if needed) or proposes another time. The client answers a counter-proposal. Meetings
  can be completed after their time. The app stores links and schedules only; it does not sync calendars.
- **Conversations** are per proposal. Clarifications and revision requests are messages in that thread.
- **Award.** The client offers the award to one shortlisted company. Only one active award (offered or accepted) per
  project is allowed; a unique partial index enforces it. Multi-vendor projects are not supported.
- **Acceptance** is done by the company owner. It creates the milestones from the proposal and marks competing
  proposals `not_selected`. Declining or withdrawing an offer returns the project to published.
- **Workspace.** Company updates, milestone submissions (client approves or rejects with a reason), change requests
  (the other side decides), and project documents. Workspace documents are visible only to the client and the
  awarded company.
- **Confidential attachments** are visible to the client and to companies with a shortlisted or awarded proposal.
- **Completion** requires every milestone approved. Reviews open only after completion, once per reviewer, from the
  client (company rated on quality, communication, technical capability, timeliness, professionalism) and from the
  awarded company (client rated on requirement clarity, communication, cooperation, payment reliability). Each
  dimension and the overall rating are 1 to 5. Reviews are `published` unless an admin hides them.
- **Disputes** freeze the project. An admin restores the previous status or cancels the project.

## 4. Module 3: administration

- Recruiter verification queue; company verification (existing).
- Live metrics from `admin_marketplace_metrics()`. Every number is a query, not a constant.
- Disputes (bonus and project) with resolution notes.
- Review moderation (hide and publish again).
- Audit log: every state change writes an `audit_events` row. Only admins can read it; clients cannot write to it.

## 5. Security model

- Every new table has row-level security. Default grants are revoked; columns that affect status, money, consent,
  verification, reviews or awards are never granted to clients. They change only through RPCs.
- RPCs are `security definer` with fixed `search_path`. Each one checks the caller, the allowed transition and
  ownership. Execution is granted to `authenticated` only, except `respond_candidate_consent`, which also runs for
  anonymous callers because the token is the credential.
- Internal functions (`record_audit`, `notify_user`, `notify_company`) are not callable by clients.
- Storage bucket `marketplace-private` is private. Object names carry the owner: `resumes/<candidate>/…`,
  `projects/<project>/…`, `avatars/<user>/…`, `logos/<company>/…`. Read rules repeat the table rules; uploads are
  allowed only into the caller's own folder. Clients cannot delete objects (no delete policy).
- Privacy fix (also in this change): a discoverable candidate's name is no longer readable by every signed-in user.
  Only recruiters can read it.

## 6. Migrations

| File | Contents |
| --- | --- |
| `0006_marketplace_schema.sql` | Roles, freelance profiles, recruiter candidates, requirements, agreements, submissions and events, bonus records and events, recruiter reviews, client profiles, company service profiles, projects, attachments, interests, saves, proposals and revisions, meetings and events, messages, awards, milestones, updates, change requests, project reviews, disputes, audit events, rating views, signup extension |
| `0007_marketplace_rls.sql` | Helper functions, policies, column grants, consent-aware company view, interest-count view, privacy fix for profile visibility |
| `0008_marketplace_rpc.sql` | All state-changing RPCs for both modules and admin; metrics; grants |
| `0009_marketplace_storage.sql` | Private bucket, read and upload rules for storage objects |

Apply in order on a clean database. The test database stubs (`supabase/tests/stubs.sql`) include a minimal storage schema.

## 7. Routes

Recruiter (freelance): `/portal/recruiter` (dashboard), `/portal/recruiter/profile`, `/portal/recruiter/talent`,
`/portal/recruiter/talent/[id]`, `/portal/recruiter/requirements`, `/portal/recruiter/requirements/[id]`,
`/portal/recruiter/pipeline`, `/portal/recruiter/pipeline/[id]`, `/portal/recruiter/bonuses`.
Public: `/consent/[token]`.
Company: `/portal/hr/requirements`, `/portal/hr/requirements/[id]`, `/portal/projects` (bid marketplace),
`/portal/projects/[id]` (details, interest, proposal), `/portal/hr/projects`, `/portal/hr/projects/[id]` (workspace),
`/portal/hr/services`, `/portal/companies/[id]` (public profile).
Client: `/portal/client`, `/portal/client/profile`, `/portal/client/projects`, `/portal/client/projects/new`,
`/portal/client/projects/[id]`, `/portal/client/projects/[id]/proposals`,
`/portal/client/projects/[id]/proposals/[proposalId]`.
Admin: `/portal/admin` (company verification), `/portal/admin/recruiters`, `/portal/admin/marketplace`,
`/portal/admin/disputes`, `/portal/admin/reviews`, `/portal/admin/audit`.
Shared: `/portal/register` (four account types), `/portal/notifications`.

## 8. Environment

No new secrets. The same two public variables are used: `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_ANON_KEY`. Storage uses the bucket `marketplace-private`, created by migration `0009`.
Resume and file uploads are limited to 10 MB (resumes) and 25 MB (project files) by the bucket; the app also checks
the size before uploading.

## 9. Testing

- `npm run test:db`: runs every database test file against a real Postgres 16 (CI uses a service container). The
  marketplace suite (`supabase/tests/marketplace.test.mjs`) covers both acceptance workflows, role permissions,
  cross-company isolation, consent, duplicate submissions, proposal privacy and revisions, award conflicts, bonus
  eligibility, unauthorized reviews, invalid transitions and admin/audit behaviour.
- `npm test`: unit tests for the domain rules (`src/lib/marketplace/domain.test.ts`) and the existing engine tests.
- `npm run typecheck`, `npm run lint`, `npm run build`.

## 10. Known limitations

- No payment transfer. Bonus and milestone payments are recorded by reference only.
- No email, SMS or push. Notifications appear in the portal's notification list.
- No calendar sync. Meetings store links and times.
- No file deletion by clients. Removing an uploaded file is a support task.
- One company per company account membership (unchanged); a recruiter belongs to no company.
- Lists are paged on the server for proposal comparison and the bid marketplace; other lists are not yet paged.
- The bid marketplace notifies verified company members when a project is published. At large scale this should
  become a queued job.
