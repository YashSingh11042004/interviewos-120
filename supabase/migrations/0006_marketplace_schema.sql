-- Marketplace schema: freelance recruiters, client project bidding, admin audit and disputes.
-- Contract: docs/marketplace.md. Runs after 0001-0005 on a clean database.
-- Existing hiring tables are reused where the meaning is the same (companies, company_members,
-- profiles, notifications, interviews). Marketplace-only concepts get their own tables.

-- ---------------------------------------------------------------------------
-- 1. Roles: two new account types. 'admin' is still never self-assignable.
-- ---------------------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('candidate', 'hr', 'freelance', 'client', 'admin'));

-- Interviews can now belong to a freelance submission as well as a company submission.
alter table public.interviews alter column submission_id drop not null;
alter table public.interviews add column if not exists recruiter_submission_id uuid;

-- ---------------------------------------------------------------------------
-- 2. Freelance recruiters
-- ---------------------------------------------------------------------------
create table public.freelance_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  headline text check (char_length(headline) <= 140),
  summary text check (char_length(summary) <= 2000),
  location text check (char_length(location) <= 120),
  years_experience numeric(4, 1) check (years_experience between 0 and 60),
  languages text[] not null default '{}',
  linkedin_url text check (linkedin_url is null or linkedin_url ~* '^https?://\S+$'),
  specializations text[] not null default '{}',
  industries text[] not null default '{}',
  hiring_categories text[] not null default '{}'
    check (hiring_categories <@ array['technical', 'non_technical']::text[]),
  geo_coverage text[] not null default '{}',
  fee_expectation text check (char_length(fee_expectation) <= 500),
  bonus_structure text not null default 'either' check (bonus_structure in ('fixed', 'percentage', 'either')),
  availability text not null default 'available' check (availability in ('available', 'limited', 'unavailable')),
  -- Set only by admin_set_recruiter_verification. Clients cannot write these (column grants in 0007).
  verification text not null default 'pending' check (verification in ('pending', 'verified', 'rejected')),
  placements_count int not null default 0 check (placements_count >= 0),
  photo_path text,
  updated_at timestamptz not null default now()
);

-- Private talent pool. Contact details and resume paths are visible to the owning recruiter only,
-- plus company members for a submission whose candidate has granted consent (see 0007).
create table public.recruiter_candidates (
  id uuid primary key default gen_random_uuid(),
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (char_length(phone) <= 30),
  headline text check (char_length(headline) <= 140),
  summary text check (char_length(summary) <= 2000),
  location text check (char_length(location) <= 120),
  years_experience numeric(4, 1) check (years_experience between 0 and 60),
  skills text[] not null default '{}',
  role_category text check (role_category in ('technical', 'non_technical')),
  specialization text check (char_length(specialization) <= 120),
  current_ctc_lpa numeric(6, 2) check (current_ctc_lpa >= 0),
  expected_ctc_lpa numeric(6, 2) check (expected_ctc_lpa >= 0),
  notice_period_days int check (notice_period_days between 0 and 365),
  availability text not null default 'available'
    check (availability in ('immediate', 'available', 'notice_period', 'not_available')),
  resume_path text,
  -- Consent. Written only by request_candidate_consent / respond_candidate_consent (no client writes).
  linked_user_id uuid references public.profiles(id) on delete set null,
  consent_status text not null default 'none'
    check (consent_status in ('none', 'pending', 'granted', 'declined', 'withdrawn')),
  consent_token_hash text unique,
  consent_requested_at timestamptz,
  consent_expires_at timestamptz,
  consent_responded_at timestamptz,
  pool_status text not null default 'active' check (pool_status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (consent_status <> 'granted' or consent_responded_at is not null)
);
create index recruiter_candidates_recruiter_idx on public.recruiter_candidates(recruiter_id);
create index recruiter_candidates_skills_idx on public.recruiter_candidates using gin (skills);

-- Hiring requirements published by a company to verified freelance recruiters.
create table public.hiring_requirements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description) <= 8000),
  required_skills text[] not null default '{}',
  min_years numeric(4, 1) check (min_years between 0 and 60),
  max_years numeric(4, 1) check (max_years between 0 and 60),
  salary_min_lpa numeric(6, 2) check (salary_min_lpa >= 0),
  salary_max_lpa numeric(6, 2) check (salary_max_lpa >= 0),
  location text check (char_length(location) <= 120),
  work_mode text check (work_mode in ('onsite', 'hybrid', 'remote')),
  employment_type text check (employment_type in ('full_time', 'part_time', 'contract', 'intern')),
  vacancies int not null default 1 check (vacancies between 1 and 500),
  urgency text not null default 'normal' check (urgency in ('low', 'normal', 'high', 'critical')),
  interview_process text not null default '' check (char_length(interview_process) <= 2000),
  bonus_type text not null check (bonus_type in ('fixed', 'percentage')),
  bonus_fixed_inr int check (bonus_fixed_inr >= 0),
  bonus_percent numeric(5, 2) check (bonus_percent between 0 and 100),
  bonus_eligibility text not null default '' check (char_length(bonus_eligibility) <= 2000),
  bonus_retention_days int not null default 0 check (bonus_retention_days between 0 and 365),
  payment_terms text not null default '' check (char_length(payment_terms) <= 1000),
  deadline timestamptz,
  status text not null default 'draft' check (status in ('draft', 'published', 'paused', 'closed', 'filled')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((bonus_type = 'fixed' and bonus_fixed_inr is not null)
         or (bonus_type = 'percentage' and bonus_percent is not null)),
  check (max_years is null or min_years is null or max_years >= min_years),
  check (salary_max_lpa is null or salary_min_lpa is null or salary_max_lpa >= salary_min_lpa)
);
create index hiring_requirements_company_idx on public.hiring_requirements(company_id);
create index hiring_requirements_status_idx on public.hiring_requirements(status);

-- A recruiter accepts the bonus terms of a requirement once; submissions reference this row.
create table public.recruiter_agreements (
  id uuid primary key default gen_random_uuid(),
  requirement_id uuid not null references public.hiring_requirements(id) on delete cascade,
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  bonus_snapshot jsonb not null check (jsonb_typeof(bonus_snapshot) = 'object'),
  accepted_at timestamptz not null default now(),
  unique (requirement_id, recruiter_id)
);

create table public.recruiter_submissions (
  id uuid primary key default gen_random_uuid(),
  requirement_id uuid not null references public.hiring_requirements(id) on delete cascade,
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  recruiter_candidate_id uuid not null references public.recruiter_candidates(id) on delete restrict,
  agreement_id uuid not null references public.recruiter_agreements(id) on delete restrict,
  -- Identity used for duplicate prevention across recruiters: linked account id, else the email.
  candidate_key text not null,
  stage text not null default 'submitted'
    check (stage in ('submitted', 'shortlisted', 'interview', 'selected', 'offer_accepted', 'joined', 'rejected', 'withdrawn')),
  offer_ctc_lpa numeric(6, 2) check (offer_ctc_lpa >= 0),
  recruiter_note text not null default '' check (char_length(recruiter_note) <= 2000),
  submitted_at timestamptz not null default now(),
  stage_changed_at timestamptz not null default now(),
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- First valid submission for a (requirement, candidate) pair owns it. Rejections do not release it.
  unique (requirement_id, candidate_key),
  check (stage <> 'joined' or joined_at is not null)
);
create index recruiter_submissions_recruiter_idx on public.recruiter_submissions(recruiter_id);
create index recruiter_submissions_requirement_idx on public.recruiter_submissions(requirement_id);

create table public.recruiter_submission_events (
  id bigint generated always as identity primary key,
  recruiter_submission_id uuid not null references public.recruiter_submissions(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('created', 'stage', 'note')),
  from_stage text check (from_stage in ('submitted', 'shortlisted', 'interview', 'selected', 'offer_accepted', 'joined', 'rejected', 'withdrawn')),
  to_stage text check (to_stage in ('submitted', 'shortlisted', 'interview', 'selected', 'offer_accepted', 'joined', 'rejected', 'withdrawn')),
  body text check (char_length(body) <= 2000),
  created_at timestamptz not null default now(),
  check (kind <> 'note' or body is not null),
  check (kind <> 'stage' or to_stage is not null)
);
create index recruiter_submission_events_idx on public.recruiter_submission_events(recruiter_submission_id, created_at);

-- Bonus ledger. Pending on submission; eligible only after joining (and any retention period);
-- approved and paid only by the company owner, with a payment reference recorded manually.
create table public.recruiter_bonus_records (
  id uuid primary key default gen_random_uuid(),
  recruiter_submission_id uuid not null unique references public.recruiter_submissions(id) on delete cascade,
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  requirement_id uuid not null references public.hiring_requirements(id) on delete cascade,
  bonus_type text not null check (bonus_type in ('fixed', 'percentage')),
  basis_ctc_lpa numeric(6, 2) check (basis_ctc_lpa >= 0),
  amount_inr bigint not null default 0 check (amount_inr >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'eligible', 'approved', 'paid', 'disputed', 'void')),
  eligible_after timestamptz,
  eligible_at timestamptz,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  payout_reference text check (char_length(payout_reference) <= 120),
  paid_by uuid references public.profiles(id) on delete set null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'paid' or (payout_reference is not null and paid_at is not null)),
  check (status <> 'approved' or approved_at is not null)
);
create index recruiter_bonus_records_recruiter_idx on public.recruiter_bonus_records(recruiter_id);
create index recruiter_bonus_records_company_idx on public.recruiter_bonus_records(company_id);

create table public.recruiter_bonus_events (
  id bigint generated always as identity primary key,
  bonus_id uuid not null references public.recruiter_bonus_records(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  from_status text,
  to_status text not null,
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
create index recruiter_bonus_events_idx on public.recruiter_bonus_events(bonus_id, created_at);

-- Company rating of a recruiter, allowed once per joined submission.
create table public.recruiter_reviews (
  id uuid primary key default gen_random_uuid(),
  recruiter_submission_id uuid not null unique references public.recruiter_submissions(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index recruiter_reviews_recruiter_idx on public.recruiter_reviews(recruiter_id);

-- ---------------------------------------------------------------------------
-- 3. Client-side profiles and project bidding
-- ---------------------------------------------------------------------------
create table public.client_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  client_type text not null default 'individual' check (client_type in ('individual', 'business')),
  display_name text not null check (char_length(display_name) between 2 and 120),
  company_name text check (char_length(company_name) <= 120),
  website text check (website is null or website ~* '^https?://\S+$'),
  industry text check (char_length(industry) <= 80),
  location text check (char_length(location) <= 120),
  -- Private: visible to the client only (see 0007). Never shown on public pages.
  contact_name text check (char_length(contact_name) <= 120),
  contact_email text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_phone text check (char_length(contact_phone) <= 30),
  updated_at timestamptz not null default now(),
  check (client_type = 'individual' or company_name is not null)
);

-- Service-provider profile, extending the existing companies row (verification, name, about, website).
create table public.company_service_profiles (
  company_id uuid primary key references public.companies(id) on delete cascade,
  years_in_business int check (years_in_business between 0 and 300),
  team_size int check (team_size between 1 and 1000000),
  services text[] not null default '{}',
  technologies text[] not null default '{}',
  certifications text[] not null default '{}',
  portfolio jsonb not null default '[]' check (jsonb_typeof(portfolio) = 'array'),
  case_studies jsonb not null default '[]' check (jsonb_typeof(case_studies) = 'array'),
  availability text not null default 'available' check (availability in ('available', 'limited', 'unavailable')),
  contact_name text check (char_length(contact_name) <= 120),
  contact_role text check (char_length(contact_role) <= 120),
  logo_path text,
  updated_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  client_name text not null check (char_length(client_name) between 2 and 120),
  title text not null check (char_length(title) between 3 and 140),
  overview text not null check (char_length(overview) between 10 and 3000),
  requirements text not null default '' check (char_length(requirements) <= 10000),
  category text not null check (category in ('web_app', 'mobile_app', 'data_ai', 'ml_model', 'devops_cloud', 'integration', 'consulting', 'other')),
  industry text check (char_length(industry) <= 80),
  technologies text[] not null default '{}',
  deliverables text not null default '' check (char_length(deliverables) <= 3000),
  scope text not null default '' check (char_length(scope) <= 5000),
  budget_min numeric(14, 2) check (budget_min >= 0),
  budget_max numeric(14, 2) check (budget_max >= 0),
  currency text not null default 'INR' check (currency in ('INR', 'USD', 'EUR', 'GBP')),
  start_date date,
  end_date date,
  duration_weeks int check (duration_weeks between 1 and 260),
  team_size int check (team_size between 1 and 500),
  location text check (char_length(location) <= 120),
  work_mode text not null default 'remote' check (work_mode in ('remote', 'onsite', 'hybrid')),
  nda_required boolean not null default false,
  proposal_deadline timestamptz,
  visibility text not null default 'public' check (visibility in ('public', 'unlisted')),
  status text not null default 'draft' check (status in (
    'draft', 'published', 'paused', 'closed', 'awarded', 'accepted', 'in_progress',
    'in_review', 'completed', 'cancelled', 'disputed')),
  published_at timestamptz,
  awarded_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (budget_max is null or budget_min is null or budget_max >= budget_min),
  check (end_date is null or start_date is null or end_date >= start_date),
  check (status <> 'completed' or completed_at is not null)
);
create index projects_client_idx on public.projects(client_id);
create index projects_status_idx on public.projects(status, visibility);

create table public.project_attachments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  uploaded_by uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('reference', 'attachment', 'workspace')),
  file_name text not null check (char_length(file_name) between 1 and 255),
  storage_path text not null unique,
  mime_type text check (char_length(mime_type) <= 120),
  size_bytes bigint not null check (size_bytes between 0 and 26214400),
  is_confidential boolean not null default false,
  created_at timestamptz not null default now()
);
create index project_attachments_project_idx on public.project_attachments(project_id);

create table public.project_interests (
  project_id uuid not null references public.projects(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, company_id)
);

create table public.project_saves (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  -- Exactly one proposal per company per project. Revisions are kept in proposal_revisions.
  status text not null default 'draft' check (status in (
    'draft', 'submitted', 'shortlisted', 'rejected', 'withdrawn', 'awarded', 'not_selected')),
  revision int not null default 0 check (revision between 0 and 50),
  price numeric(14, 2) check (price >= 0),
  currency text check (currency in ('INR', 'USD', 'EUR', 'GBP')),
  timeline_weeks int check (timeline_weeks between 1 and 260),
  proposed_start date,
  understanding text not null default '' check (char_length(understanding) <= 3000),
  solution text not null default '' check (char_length(solution) <= 5000),
  technical_approach text not null default '' check (char_length(technical_approach) <= 5000),
  scope text not null default '' check (char_length(scope) <= 5000),
  deliverables text not null default '' check (char_length(deliverables) <= 3000),
  team_composition jsonb not null default '[]' check (jsonb_typeof(team_composition) = 'array'),
  relevant_experience text not null default '' check (char_length(relevant_experience) <= 3000),
  portfolio_refs text[] not null default '{}',
  milestones jsonb not null default '[]' check (jsonb_typeof(milestones) = 'array'),
  payment_schedule text not null default '' check (char_length(payment_schedule) <= 2000),
  assumptions text not null default '' check (char_length(assumptions) <= 3000),
  exclusions text not null default '' check (char_length(exclusions) <= 3000),
  valid_until date,
  client_saved boolean not null default false,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, company_id),
  check (status = 'draft' or (price is not null and currency is not null and timeline_weeks is not null))
);
create index proposals_project_idx on public.proposals(project_id, status);
create index proposals_company_idx on public.proposals(company_id);

create table public.proposal_revisions (
  id bigint generated always as identity primary key,
  proposal_id uuid not null references public.proposals(id) on delete cascade,
  revision int not null check (revision >= 1),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (proposal_id, revision)
);

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  proposal_id uuid not null references public.proposals(id) on delete cascade,
  requested_by uuid references public.profiles(id) on delete set null,
  status text not null default 'requested'
    check (status in ('requested', 'proposed', 'scheduled', 'declined', 'cancelled', 'completed')),
  scheduled_at timestamptz not null,
  proposed_by text not null default 'client' check (proposed_by in ('client', 'company')),
  time_zone text not null default 'UTC' check (char_length(time_zone) between 1 and 64),
  meeting_link text check (meeting_link is null or meeting_link ~* '^https://\S+$'),
  agenda text not null default '' check (char_length(agenda) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index meetings_project_idx on public.meetings(project_id);

create table public.meeting_events (
  id bigint generated always as identity primary key,
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  from_status text,
  to_status text not null,
  scheduled_at timestamptz,
  created_at timestamptz not null default now()
);

-- Conversations are scoped to one proposal, so one company never sees another company's thread.
create table public.project_messages (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  proposal_id uuid not null references public.proposals(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  kind text not null default 'message' check (kind in ('message', 'clarification', 'revision_request', 'system')),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index project_messages_proposal_idx on public.project_messages(proposal_id, created_at);

-- At most one active award (offered or accepted) per project. Multi-vendor projects are not supported.
create table public.project_awards (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  proposal_id uuid not null references public.proposals(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  status text not null default 'offered' check (status in ('offered', 'accepted', 'declined', 'withdrawn')),
  agreed_price numeric(14, 2) not null check (agreed_price >= 0),
  currency text not null check (currency in ('INR', 'USD', 'EUR', 'GBP')),
  agreed_timeline_weeks int not null check (agreed_timeline_weeks between 1 and 260),
  offered_by uuid references public.profiles(id) on delete set null,
  offered_at timestamptz not null default now(),
  responded_by uuid references public.profiles(id) on delete set null,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  check (status = 'offered' or responded_at is not null)
);
create unique index project_awards_one_active on public.project_awards(project_id)
  where status in ('offered', 'accepted');
create index project_awards_company_idx on public.project_awards(company_id);

create table public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  award_id uuid not null references public.project_awards(id) on delete cascade,
  position int not null check (position >= 0),
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '' check (char_length(description) <= 2000),
  amount numeric(14, 2) not null default 0 check (amount >= 0),
  due_date date,
  status text not null default 'pending' check (status in ('pending', 'submitted', 'approved', 'rejected')),
  submission_note text not null default '' check (char_length(submission_note) <= 2000),
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text not null default '' check (char_length(review_note) <= 1000),
  unique (award_id, position),
  check (status not in ('approved', 'rejected') or reviewed_at is not null)
);

create table public.project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  body text not null check (char_length(body) between 1 and 3000),
  created_at timestamptz not null default now()
);
create index project_updates_project_idx on public.project_updates(project_id, created_at);

create table public.project_change_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  requested_by uuid references public.profiles(id) on delete set null,
  body text not null check (char_length(body) between 1 and 3000),
  status text not null default 'open' check (status in ('open', 'accepted', 'rejected')),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  decision_note text not null default '' check (char_length(decision_note) <= 1000),
  created_at timestamptz not null default now(),
  check (status = 'open' or decided_at is not null)
);

-- Reviews are allowed only after a project is completed, by a participant, once per reviewer.
create table public.project_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewer_side text not null check (reviewer_side in ('client', 'company')),
  reviewed_company_id uuid references public.companies(id) on delete cascade,
  reviewed_profile_id uuid references public.profiles(id) on delete cascade,
  scores jsonb not null check (jsonb_typeof(scores) = 'object'),
  overall smallint not null check (overall between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 2000),
  moderation text not null default 'published' check (moderation in ('published', 'hidden')),
  created_at timestamptz not null default now(),
  unique (project_id, reviewer_id),
  check ((reviewer_side = 'client' and reviewed_company_id is not null)
         or (reviewer_side = 'company' and reviewed_profile_id is not null))
);

-- ---------------------------------------------------------------------------
-- 4. Disputes, audit log
-- ---------------------------------------------------------------------------
create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  subject_type text not null check (subject_type in ('bonus', 'project')),
  subject_id uuid not null,
  opened_by uuid references public.profiles(id) on delete set null,
  reason text not null check (char_length(reason) between 10 and 2000),
  prior_status text not null,
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolution text check (char_length(resolution) <= 2000),
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check (status = 'open' or resolved_at is not null)
);
create unique index disputes_one_open_per_subject on public.disputes(subject_type, subject_id)
  where status = 'open';

create table public.audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null check (char_length(action) between 1 and 120),
  entity text not null check (char_length(entity) between 1 and 60),
  entity_id uuid,
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now()
);
create index audit_events_entity_idx on public.audit_events(entity, entity_id);

-- ---------------------------------------------------------------------------
-- 5. Triggers that keep the new tables consistent
-- ---------------------------------------------------------------------------
create trigger touch_freelance_profiles before update on public.freelance_profiles
  for each row execute function public.touch_updated_at();
create trigger touch_recruiter_candidates before update on public.recruiter_candidates
  for each row execute function public.touch_updated_at();
create trigger touch_hiring_requirements before update on public.hiring_requirements
  for each row execute function public.touch_updated_at();
create trigger touch_recruiter_submissions before update on public.recruiter_submissions
  for each row execute function public.touch_updated_at();
create trigger touch_recruiter_bonus_records before update on public.recruiter_bonus_records
  for each row execute function public.touch_updated_at();
create trigger touch_client_profiles before update on public.client_profiles
  for each row execute function public.touch_updated_at();
create trigger touch_company_service_profiles before update on public.company_service_profiles
  for each row execute function public.touch_updated_at();
create trigger touch_projects before update on public.projects
  for each row execute function public.touch_updated_at();
create trigger touch_proposals before update on public.proposals
  for each row execute function public.touch_updated_at();
create trigger touch_meetings before update on public.meetings
  for each row execute function public.touch_updated_at();

-- Skills on recruiter candidates and freelance specialisations: lower-cased, trimmed, de-duplicated.
create or replace function public.recruiter_candidates_normalize() returns trigger
language plpgsql set search_path = public as $$
begin
  new.skills := array(select distinct lower(trim(s)) from unnest(new.skills) s where trim(s) <> '' order by 1);
  return new;
end $$;
create trigger recruiter_candidates_normalize before insert or update on public.recruiter_candidates
  for each row execute function public.recruiter_candidates_normalize();

-- Hiring requirements can be published only by a verified company (same rule as job openings).
create or replace function public.hiring_requirements_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'published'
     and (tg_op = 'INSERT' or old.status is distinct from 'published' or old.company_id is distinct from new.company_id)
     and not public.company_is_verified(new.company_id) then
    raise exception 'Company must be verified before a requirement can be published';
  end if;
  return new;
end $$;
create trigger hiring_requirements_guard before insert or update on public.hiring_requirements
  for each row execute function public.hiring_requirements_guard();

-- Projects: a client may only edit draft or paused projects; status moves happen in RPCs.
-- Proposals: a company must be verified to submit.

-- ---------------------------------------------------------------------------
-- 6. Signup: extend handle_new_user with freelance and client accounts.
-- Existing behaviour for candidate, hr and admin is unchanged.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_role text := coalesce(new.raw_user_meta_data->>'role', 'candidate');
  v_name text := nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', '')), '');
  v_invite text := nullif(lower(trim(coalesce(new.raw_user_meta_data->>'invite_code', ''))), '');
  v_company_name text := trim(coalesce(new.raw_user_meta_data->>'company_name', ''));
  v_client_type text := coalesce(new.raw_user_meta_data->>'client_type', 'individual');
  v_company uuid;
begin
  -- 'admin' is never self-assignable; anything unknown becomes a candidate.
  if v_role not in ('hr', 'candidate', 'freelance', 'client') then
    v_role := 'candidate';
  end if;

  insert into profiles (id, role, full_name) values (new.id, v_role, v_name);

  if v_role = 'hr' then
    if v_invite is not null then
      select i.company_id into v_company from company_invites i where i.code = v_invite;
      if v_company is null then
        raise exception 'Invalid company invite code';
      end if;
      insert into company_members (company_id, user_id, role) values (v_company, new.id, 'recruiter');
    else
      if char_length(v_company_name) < 2 then
        raise exception 'Company name is required for recruiter accounts';
      end if;
      if char_length(v_company_name) > 120 then
        raise exception 'Company name must be at most 120 characters';
      end if;
      insert into companies (name, created_by) values (v_company_name, new.id) returning id into v_company;
      insert into company_invites (company_id, code) values (v_company, substr(md5(gen_random_uuid()::text), 1, 8));
      insert into company_members (company_id, user_id, role) values (v_company, new.id, 'owner');
    end if;
  elsif v_role = 'freelance' then
    insert into freelance_profiles (user_id) values (new.id);
  elsif v_role = 'client' then
    if v_client_type not in ('individual', 'business') then
      v_client_type := 'individual';
    end if;
    insert into client_profiles (user_id, client_type, display_name, company_name)
    values (new.id, v_client_type, coalesce(v_name, 'Client'),
            case when v_client_type = 'business' then nullif(v_company_name, '') else null end);
  else
    insert into candidate_profiles (user_id) values (new.id);
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- 7. Ratings: aggregates only (views run as the owner, so raw review text stays protected).
-- ---------------------------------------------------------------------------
create view public.recruiter_rating_summary as
select r.recruiter_id,
       round(avg(r.rating)::numeric, 2) as avg_rating,
       count(*)::int as review_count
from public.recruiter_reviews r
group by r.recruiter_id;

create view public.company_project_stats as
select c.id as company_id,
       (select count(*)::int from public.project_awards a
          where a.company_id = c.id and a.status = 'accepted'
            and exists (select 1 from public.projects p where p.id = a.project_id and p.status = 'completed')) as completed_projects,
       (select round(avg(pr.overall)::numeric, 2) from public.project_reviews pr
          where pr.reviewed_company_id = c.id and pr.moderation = 'published') as avg_rating,
       (select count(*)::int from public.project_reviews pr
          where pr.reviewed_company_id = c.id and pr.moderation = 'published') as review_count
from public.companies c;

create view public.client_rating_summary as
select pr.reviewed_profile_id as client_id,
       round(avg(pr.overall)::numeric, 2) as avg_rating,
       count(*)::int as review_count
from public.project_reviews pr
where pr.reviewer_side = 'company' and pr.moderation = 'published'
group by pr.reviewed_profile_id;
