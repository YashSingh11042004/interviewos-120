-- Hiring portal schema. Contract: docs/hiring-platform.md sections 2-3.
-- Runs after 0001/0002 on a clean database.

-- profiles: role drives every policy. Clients can never change it (column grants in 0004).
alter table public.profiles
  add column if not exists role text not null default 'candidate' check (role in ('candidate', 'hr', 'admin')),
  add column if not exists full_name text,
  add column if not exists updated_at timestamptz not null default now();

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  website text check (website is null or website ~* '^https?://\S+$'),
  industry text,
  location text,
  about text check (char_length(about) <= 2000),
  verification text not null default 'pending' check (verification in ('pending', 'verified', 'rejected')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Readable by members only (candidates never see invite codes).
create table public.company_invites (
  company_id uuid primary key references public.companies(id) on delete cascade,
  code text not null unique check (code ~ '^[0-9a-f]{8}$'),
  created_at timestamptz not null default now()
);

create table public.company_members (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null unique references public.profiles(id) on delete cascade, -- one company per recruiter
  role text not null check (role in ('owner', 'recruiter')),
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);

create table public.candidate_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  headline text check (char_length(headline) <= 140),
  summary text check (char_length(summary) <= 2000),
  location text,
  years_experience numeric(4, 1) check (years_experience between 0 and 60),
  expected_ctc_lpa numeric(6, 2) check (expected_ctc_lpa >= 0),
  skills text[] not null default '{}',
  resume_url text check (resume_url is null or resume_url ~* '^https?://\S+$'),
  linkedin_url text check (linkedin_url is null or linkedin_url ~* '^https?://\S+$'),
  github_url text check (github_url is null or github_url ~* '^https?://\S+$'),
  contact_email text,
  open_to_work boolean not null default true,
  discoverable boolean not null default false, -- consent: HR sees/nominates only when true
  updated_at timestamptz not null default now()
);
create index candidate_profiles_skills_idx on public.candidate_profiles using gin (skills);

create table public.job_openings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description) <= 8000),
  location text,
  employment_type text not null check (employment_type in ('full_time', 'part_time', 'contract', 'intern')),
  work_mode text not null check (work_mode in ('onsite', 'hybrid', 'remote')),
  min_years numeric(4, 1) check (min_years between 0 and 60),
  max_years numeric(4, 1) check (max_years between 0 and 60),
  salary_min_lpa numeric(6, 2) check (salary_min_lpa >= 0),
  salary_max_lpa numeric(6, 2) check (salary_max_lpa >= 0),
  skills text[] not null default '{}',
  referral_bonus_inr int not null default 0 check (referral_bonus_inr >= 0),
  openings_count int not null default 1 check (openings_count >= 1),
  status text not null default 'draft' check (status in ('draft', 'open', 'paused', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (max_years is null or min_years is null or max_years >= min_years),
  check (salary_max_lpa is null or salary_min_lpa is null or salary_max_lpa >= salary_min_lpa)
);
create index job_openings_company_idx on public.job_openings(company_id);
create index job_openings_status_idx on public.job_openings(status);

create table public.onboarding_templates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- At most one default template per company.
create unique index onboarding_templates_one_default on public.onboarding_templates(company_id) where is_default;

create table public.onboarding_template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.onboarding_templates(id) on delete cascade,
  position int not null check (position >= 0),
  kind text not null check (kind in ('form', 'document', 'acknowledgement', 'task')),
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '' check (char_length(description) <= 2000),
  required boolean not null default true,
  due_days int check (due_days between 0 and 365),
  fields jsonb not null default '[]' check (jsonb_typeof(fields) = 'array'),
  unique (template_id, position)
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  opening_id uuid not null references public.job_openings(id) on delete cascade,
  candidate_id uuid not null references public.profiles(id) on delete cascade,
  source text not null check (source in ('applied', 'nominated')),
  referrer_id uuid references public.profiles(id) on delete set null, -- nominating recruiter
  stage text not null default 'submitted'
    check (stage in ('submitted', 'screening', 'interview', 'selected', 'joined', 'rejected', 'withdrawn')),
  note text not null default '' check (char_length(note) <= 1000),
  match_score int check (match_score between 0 and 100),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  stage_changed_at timestamptz not null default now(),
  unique (opening_id, candidate_id)
);
create index submissions_candidate_idx on public.submissions(candidate_id);

create table public.submission_events (
  id bigint generated always as identity primary key,
  submission_id uuid not null references public.submissions(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('created', 'stage', 'note')),
  from_stage text check (from_stage in ('submitted', 'screening', 'interview', 'selected', 'joined', 'rejected', 'withdrawn')),
  to_stage text check (to_stage in ('submitted', 'screening', 'interview', 'selected', 'joined', 'rejected', 'withdrawn')),
  body text check (char_length(body) <= 2000),
  created_at timestamptz not null default now(),
  check (kind <> 'note' or body is not null),
  check (kind <> 'stage' or to_stage is not null)
);
create index submission_events_submission_idx on public.submission_events(submission_id, created_at);

create table public.interviews (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  scheduled_at timestamptz not null,
  mode text not null check (mode in ('video', 'phone', 'onsite', 'take_home')),
  interviewer text,
  meeting_url text check (meeting_url is null or meeting_url ~* '^https?://\S+$'),
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled', 'no_show')),
  rating int check (rating between 1 and 5),
  recommendation text check (recommendation in ('strong_yes', 'yes', 'no', 'strong_no')),
  feedback text check (char_length(feedback) <= 4000),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index interviews_submission_idx on public.interviews(submission_id);

create table public.incentives (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.submissions(id) on delete cascade,
  referrer_id uuid not null references public.profiles(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  amount_inr int not null check (amount_inr >= 0),
  status text not null default 'pending' check (status in ('pending', 'payable', 'approved', 'paid', 'void')),
  payment_reference text,
  paid_at timestamptz,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'paid' or (payment_reference is not null and paid_at is not null))
);
create index incentives_referrer_idx on public.incentives(referrer_id);
create index incentives_company_idx on public.incentives(company_id);

create table public.onboarding_cases (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.submissions(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  candidate_id uuid not null references public.profiles(id) on delete cascade,
  template_id uuid references public.onboarding_templates(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  target_join_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'completed' or completed_at is not null)
);
create index onboarding_cases_company_idx on public.onboarding_cases(company_id);
create index onboarding_cases_candidate_idx on public.onboarding_cases(candidate_id);

create table public.onboarding_items (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.onboarding_cases(id) on delete cascade,
  position int not null check (position >= 0),
  kind text not null check (kind in ('form', 'document', 'acknowledgement', 'task')),
  title text not null,
  description text not null default '',
  required boolean not null default true,
  due_on date,
  fields jsonb not null default '[]' check (jsonb_typeof(fields) = 'array'),
  status text not null default 'pending' check (status in ('pending', 'submitted', 'approved', 'rejected')),
  response jsonb not null default '{}' check (jsonb_typeof(response) = 'object'),
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) <= 1000),
  unique (case_id, position)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null default '',
  link text check (link is null or link like '/%'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Helper functions. Security definer so policies never recurse into the table they protect.
-- ---------------------------------------------------------------------------

create or replace function public.is_company_member(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from company_members m where m.company_id = cid and m.user_id = auth.uid());
$$;

create or replace function public.is_company_owner(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from company_members m
                 where m.company_id = cid and m.user_id = auth.uid() and m.role = 'owner');
$$;

create or replace function public.has_role(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id = auth.uid() and p.role = r);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role('admin');
$$;

create or replace function public.company_is_verified(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from companies c where c.id = cid and c.verification = 'verified');
$$;

create or replace function public.opening_company(oid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select o.company_id from job_openings o where o.id = oid;
$$;

create or replace function public.submission_company(sid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select o.company_id from submissions s join job_openings o on o.id = s.opening_id where s.id = sid;
$$;

create or replace function public.submission_candidate(sid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select s.candidate_id from submissions s where s.id = sid;
$$;

create or replace function public.template_company(tid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select t.company_id from onboarding_templates t where t.id = tid;
$$;

create or replace function public.case_company(cid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select c.company_id from onboarding_cases c where c.id = cid;
$$;

create or replace function public.case_candidate(cid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select c.candidate_id from onboarding_cases c where c.id = cid;
$$;

-- Caller is hr and the candidate has a submission to one of the caller's companies.
create or replace function public.hr_has_submission_from(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from submissions s
    join job_openings o on o.id = s.opening_id
    join company_members m on m.company_id = o.company_id
    where s.candidate_id = uid and m.user_id = auth.uid()
  );
$$;

create or replace function public.can_view_profile(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(uid = auth.uid(), false)
    or exists (select 1 from candidate_profiles cp where cp.user_id = uid and cp.discoverable)
    or (public.has_role('hr') and public.hr_has_submission_from(uid))
    or exists (
      select 1 from company_members a join company_members b on b.company_id = a.company_id
      where a.user_id = auth.uid() and b.user_id = uid
    );
$$;

-- Same as can_view_profile, except discoverable only counts for hr callers.
create or replace function public.can_view_candidate(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(uid = auth.uid(), false)
    or (public.has_role('hr') and (
      exists (select 1 from candidate_profiles cp where cp.user_id = uid and cp.discoverable)
      or public.hr_has_submission_from(uid)
    ));
$$;

-- Candidate timeline and interview view. Runs as owner (security_invoker off), filtered to auth.uid().
create view public.my_interviews as
select i.id as interview_id,
       o.title as opening_title,
       c.name as company_name,
       i.scheduled_at,
       i.mode,
       i.meeting_url,
       i.status
from interviews i
join submissions s on s.id = i.submission_id
join job_openings o on o.id = s.opening_id
join companies c on c.id = o.company_id
where s.candidate_id = auth.uid();
