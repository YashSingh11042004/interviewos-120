-- Resume Vault: company-owned candidate records, private resume versions, consent, duplicate checks, merge.
-- Scope: features F13, F14, F16, F17 and the deterministic part of F19 (see docs/feature-matrix.md).
-- Tenant rule: every record carries company_id. Only members of that company can read it.
-- Writes go through security-definer RPCs; clients have no direct insert/update on these tables.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.company_candidates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  assigned_recruiter_id uuid references public.profiles(id) on delete set null,
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text check (email is null or (char_length(email) <= 254 and email ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$')),
  phone_digits text check (phone_digits is null or phone_digits ~ '^[0-9]{7,15}$'),
  current_city text check (char_length(current_city) <= 120),
  preferred_locations text[] not null default '{}',
  current_title text check (char_length(current_title) <= 120),
  desired_titles text[] not null default '{}',
  total_experience_years numeric(4, 1) check (total_experience_years between 0 and 60),
  relevant_experience_years numeric(4, 1) check (relevant_experience_years between 0 and 60),
  current_company text check (char_length(current_company) <= 120),
  education text check (char_length(education) <= 500),
  certifications text[] not null default '{}',
  skills text[] not null default '{}',
  notice_period_days int check (notice_period_days between 0 and 365),
  availability text not null default 'unknown'
    check (availability in ('immediate', '2_weeks', '1_month', 'not_available', 'unknown')),
  linkedin_url text check (linkedin_url is null or linkedin_url ~* '^https://\S+$'),
  github_url text check (github_url is null or github_url ~* '^https://\S+$'),
  portfolio_url text check (portfolio_url is null or portfolio_url ~* '^https://\S+$'),
  source text not null default 'manual' check (char_length(source) between 1 and 80),
  tags text[] not null default '{}',
  internal_notes text not null default '' check (char_length(internal_notes) <= 4000),
  consent_status text not null default 'not_recorded' check (consent_status in ('not_recorded', 'granted', 'withdrawn')),
  consent_basis text check (char_length(consent_basis) <= 200),
  consent_recorded_at timestamptz,
  status text not null default 'active' check (status in ('active', 'merged')),
  merged_into_id uuid references public.company_candidates(id) on delete set null,
  profile_completeness smallint not null default 0 check (profile_completeness between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'merged' or merged_into_id is not null),
  check (consent_status = 'not_recorded' or consent_recorded_at is not null),
  check (merged_into_id is null or merged_into_id <> id)
);
create index company_candidates_company_idx on public.company_candidates(company_id, status);
create index company_candidates_email_idx on public.company_candidates(company_id, email);
create index company_candidates_phone_idx on public.company_candidates(company_id, phone_digits);
create index company_candidates_skills_idx on public.company_candidates using gin (skills);
create index company_candidates_tags_idx on public.company_candidates using gin (tags);

-- Compensation is held apart from the profile so it can be restricted (owner and assigned recruiter only).
create table public.company_candidate_compensation (
  candidate_id uuid primary key references public.company_candidates(id) on delete cascade,
  current_ctc_lpa numeric(6, 2) check (current_ctc_lpa between 0 and 1000),
  expected_ctc_lpa numeric(6, 2) check (expected_ctc_lpa between 0 and 1000),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.resume_documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  candidate_id uuid not null references public.company_candidates(id) on delete cascade,
  uploaded_by uuid references public.profiles(id) on delete set null,
  source text not null default 'upload' check (char_length(source) between 1 and 80),
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null check (mime_type in (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  version int not null check (version >= 1),
  is_latest boolean not null default false,
  created_at timestamptz not null default now(),
  unique (candidate_id, version)
);
create index resume_documents_candidate_idx on public.resume_documents(candidate_id, version);
create unique index resume_documents_one_latest on public.resume_documents(candidate_id) where is_latest;

create table public.candidate_events (
  id bigint generated always as identity primary key,
  candidate_id uuid not null references public.company_candidates(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in (
    'created', 'updated', 'resume_added', 'consent_granted', 'consent_withdrawn',
    'duplicate_kept_separate', 'merged_into', 'merged_from')),
  body text not null default '' check (char_length(body) <= 1000),
  created_at timestamptz not null default now()
);
create index candidate_events_candidate_idx on public.candidate_events(candidate_id, created_at);

-- ---------------------------------------------------------------------------
-- Timestamps
-- ---------------------------------------------------------------------------
create trigger touch_company_candidates before update on public.company_candidates
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Helpers (security definer, so policies can check membership without recursion)
-- ---------------------------------------------------------------------------
-- Compensation is visible to the company owner and to the recruiter the candidate is assigned to.
create or replace function public.can_see_compensation(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from company_candidates c
    where c.id = cid and (
      c.assigned_recruiter_id = auth.uid()
      or public.is_company_owner(c.company_id)
    )
  );
$$;

-- A file path must be vault/<company id>/<candidate id>/<name>, the caller must be a member of that
-- company, and the candidate must belong to that company.
create or replace function public.vault_upload_allowed(p_name text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_parts text[] := string_to_array(p_name, '/');
  v_company text;
  v_candidate text;
begin
  if auth.uid() is null or array_length(v_parts, 1) < 4 or v_parts[1] <> 'vault' then return false; end if;
  v_company := v_parts[2];
  v_candidate := v_parts[3];
  if v_company !~* '^[0-9a-f-]{36}$' or v_candidate !~* '^[0-9a-f-]{36}$' then return false; end if;
  return public.is_company_member(v_company::uuid) and exists (
    select 1 from company_candidates c
    where c.id = v_candidate::uuid and c.company_id = v_company::uuid and c.status = 'active'
  );
end $$;

-- ---------------------------------------------------------------------------
-- Row-level security: members read their company's records; nothing is written directly.
-- ---------------------------------------------------------------------------
alter table public.company_candidates enable row level security;
alter table public.company_candidate_compensation enable row level security;
alter table public.resume_documents enable row level security;
alter table public.candidate_events enable row level security;

revoke all on public.company_candidates, public.company_candidate_compensation,
  public.resume_documents, public.candidate_events from anon, authenticated;

create policy company_candidates_select on public.company_candidates for select to authenticated
  using (public.is_company_member(company_id) or public.is_admin());
grant select on public.company_candidates to authenticated;

create policy company_candidate_compensation_select on public.company_candidate_compensation for select to authenticated
  using (public.can_see_compensation(candidate_id));
grant select on public.company_candidate_compensation to authenticated;

create policy resume_documents_select on public.resume_documents for select to authenticated
  using (public.is_company_member(company_id) or public.is_admin());
grant select on public.resume_documents to authenticated;

create policy candidate_events_select on public.candidate_events for select to authenticated
  using (public.is_company_member(company_id) or public.is_admin());
grant select on public.candidate_events to authenticated;

-- ---------------------------------------------------------------------------
-- Duplicate check: same normalized email or phone within the caller's company only.
-- ---------------------------------------------------------------------------
create or replace function public.find_company_duplicates(p_email text, p_phone text)
returns table (candidate_id uuid, full_name text, current_title text, matched_on text, status text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_company uuid := public.caller_company();
  v_email text := lower(nullif(trim(coalesce(p_email, '')), ''));
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), '');
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if v_company is null then raise exception 'Only company members can search the vault'; end if;
  return query
  select c.id, c.full_name, c.current_title,
         case when v_email is not null and c.email = v_email then 'email' else 'phone' end as matched_on,
         c.status
  from company_candidates c
  where c.company_id = v_company
    and ((v_email is not null and c.email = v_email) or (v_phone is not null and c.phone_digits = v_phone))
  order by c.created_at
  limit 20;
end $$;

-- ---------------------------------------------------------------------------
-- Create or update a candidate. Compensation is accepted only from the owner or the assigned recruiter.
-- If another active candidate shares the email or phone, the save is refused unless the reason for keeping
-- the new record separate is given (and that decision is recorded in the timeline).
-- ---------------------------------------------------------------------------
create or replace function public.save_company_candidate(p_candidate uuid, p jsonb, p_keep_separate_reason text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_company uuid := public.caller_company();
  v_id uuid := p_candidate;
  v_cur company_candidates%rowtype;
  v_email text := lower(nullif(trim(coalesce(p->>'email', '')), ''));
  v_phone text := nullif(regexp_replace(coalesce(p->>'phone', ''), '[^0-9]', '', 'g'), '');
  v_name text := trim(coalesce(p->>'full_name', ''));
  v_reason text := nullif(trim(coalesce(p_keep_separate_reason, '')), '');
  v_dups int;
  v_comp_given boolean := p ? 'current_ctc_lpa' or p ? 'expected_ctc_lpa';
  v_completeness int;
  v_can_comp boolean;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if v_company is null then raise exception 'Only company members can manage candidates'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 120 then raise exception 'Enter the candidate''s full name'; end if;
  if v_email is not null and v_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then raise exception 'Enter a valid email address'; end if;
  if v_phone is not null and v_phone !~ '^[0-9]{7,15}$' then raise exception 'Enter a phone number with 7 to 15 digits'; end if;
  if coalesce(p->>'linkedin_url', '') <> '' and (p->>'linkedin_url') !~* '^https://\S+$' then raise exception 'LinkedIn must be an https link'; end if;
  if coalesce(p->>'github_url', '') <> '' and (p->>'github_url') !~* '^https://\S+$' then raise exception 'GitHub must be an https link'; end if;
  if coalesce(p->>'portfolio_url', '') <> '' and (p->>'portfolio_url') !~* '^https://\S+$' then raise exception 'Portfolio must be an https link'; end if;

  if p_candidate is null then
    -- Duplicate check on create: refuse unless the reviewer chose to keep the record separate and said why.
    select count(*) into v_dups from company_candidates c
    where c.company_id = v_company and c.status = 'active'
      and ((v_email is not null and c.email = v_email) or (v_phone is not null and c.phone_digits = v_phone));
    if v_dups > 0 and v_reason is null then
      raise exception 'Possible duplicate: % existing candidate(s) share this email or phone. Review them before saving, or give a reason to keep this record separate', v_dups;
    end if;
    insert into company_candidates (company_id, created_by, assigned_recruiter_id, full_name, email, phone_digits,
      current_city, preferred_locations, current_title, desired_titles, total_experience_years, relevant_experience_years,
      current_company, education, certifications, skills, notice_period_days, availability, linkedin_url, github_url,
      portfolio_url, source, tags, internal_notes)
    values (v_company, v_uid, v_uid, v_name, v_email, v_phone,
      nullif(trim(coalesce(p->>'current_city', '')), ''),
      coalesce(array(select jsonb_array_elements_text(coalesce(p->'preferred_locations', '[]'))), '{}'),
      nullif(trim(coalesce(p->>'current_title', '')), ''),
      coalesce(array(select jsonb_array_elements_text(coalesce(p->'desired_titles', '[]'))), '{}'),
      nullif(p->>'total_experience_years', '')::numeric, nullif(p->>'relevant_experience_years', '')::numeric,
      nullif(trim(coalesce(p->>'current_company', '')), ''), nullif(trim(coalesce(p->>'education', '')), ''),
      coalesce(array(select jsonb_array_elements_text(coalesce(p->'certifications', '[]'))), '{}'),
      coalesce(array(select distinct lower(trim(x)) from jsonb_array_elements_text(coalesce(p->'skills', '[]')) x where trim(x) <> '' order by 1), '{}'),
      nullif(p->>'notice_period_days', '')::int, coalesce(nullif(p->>'availability', ''), 'unknown'),
      nullif(p->>'linkedin_url', ''), nullif(p->>'github_url', ''), nullif(p->>'portfolio_url', ''),
      coalesce(nullif(trim(coalesce(p->>'source', '')), ''), 'manual'),
      coalesce(array(select distinct lower(trim(x)) from jsonb_array_elements_text(coalesce(p->'tags', '[]')) x where trim(x) <> '' order by 1), '{}'),
      coalesce(p->>'internal_notes', ''))
    returning id into v_id;
    if v_dups > 0 then
      insert into candidate_events (candidate_id, company_id, actor_id, kind, body)
      values (v_id, v_company, v_uid, 'duplicate_kept_separate', v_reason);
    end if;
    insert into candidate_events (candidate_id, company_id, actor_id, kind, body)
    values (v_id, v_company, v_uid, 'created', 'Candidate record created');
  else
    select * into v_cur from company_candidates where id = p_candidate for update;
    if not found or v_cur.company_id <> v_company then raise exception 'Candidate not found'; end if;
    if v_cur.status <> 'active' then raise exception 'This record was merged and can no longer be edited'; end if;
    if (v_email is not null and v_email is distinct from v_cur.email) or (v_phone is not null and v_phone is distinct from v_cur.phone_digits) then
      select count(*) into v_dups from company_candidates c
      where c.company_id = v_company and c.status = 'active' and c.id <> p_candidate
        and ((v_email is not null and c.email = v_email) or (v_phone is not null and c.phone_digits = v_phone));
      if v_dups > 0 and v_reason is null then
        raise exception 'Possible duplicate: % other candidate(s) share this email or phone. Review them before saving', v_dups;
      end if;
    end if;
    update company_candidates set
      full_name = v_name, email = v_email, phone_digits = v_phone,
      current_city = nullif(trim(coalesce(p->>'current_city', '')), ''),
      preferred_locations = coalesce(array(select jsonb_array_elements_text(coalesce(p->'preferred_locations', '[]'))), '{}'),
      current_title = nullif(trim(coalesce(p->>'current_title', '')), ''),
      desired_titles = coalesce(array(select jsonb_array_elements_text(coalesce(p->'desired_titles', '[]'))), '{}'),
      total_experience_years = nullif(p->>'total_experience_years', '')::numeric,
      relevant_experience_years = nullif(p->>'relevant_experience_years', '')::numeric,
      current_company = nullif(trim(coalesce(p->>'current_company', '')), ''),
      education = nullif(trim(coalesce(p->>'education', '')), ''),
      certifications = coalesce(array(select jsonb_array_elements_text(coalesce(p->'certifications', '[]'))), '{}'),
      skills = coalesce(array(select distinct lower(trim(x)) from jsonb_array_elements_text(coalesce(p->'skills', '[]')) x where trim(x) <> '' order by 1), '{}'),
      notice_period_days = nullif(p->>'notice_period_days', '')::int,
      availability = coalesce(nullif(p->>'availability', ''), 'unknown'),
      linkedin_url = nullif(p->>'linkedin_url', ''), github_url = nullif(p->>'github_url', ''),
      portfolio_url = nullif(p->>'portfolio_url', ''),
      source = coalesce(nullif(trim(coalesce(p->>'source', '')), ''), source),
      tags = coalesce(array(select distinct lower(trim(x)) from jsonb_array_elements_text(coalesce(p->'tags', '[]')) x where trim(x) <> '' order by 1), '{}'),
      internal_notes = coalesce(p->>'internal_notes', internal_notes)
    where id = p_candidate;
    insert into candidate_events (candidate_id, company_id, actor_id, kind, body) values (p_candidate, v_company, v_uid, 'updated', 'Profile updated');
  end if;

  -- Compensation: only the owner or the assigned recruiter may set it.
  if v_comp_given then
    v_can_comp := exists (select 1 from company_candidates c where c.id = v_id and (c.assigned_recruiter_id = v_uid or public.is_company_owner(c.company_id)));
    if not v_can_comp then raise exception 'Only the owner or the assigned recruiter can change compensation'; end if;
    insert into company_candidate_compensation (candidate_id, current_ctc_lpa, expected_ctc_lpa, updated_by)
    values (v_id, nullif(p->>'current_ctc_lpa', '')::numeric, nullif(p->>'expected_ctc_lpa', '')::numeric, v_uid)
    on conflict (candidate_id) do update set current_ctc_lpa = excluded.current_ctc_lpa,
      expected_ctc_lpa = excluded.expected_ctc_lpa, updated_by = excluded.updated_by, updated_at = now();
  end if;

  -- Profile completeness: 10 signals, each worth 10 points.
  select (
    (char_length(full_name) >= 2)::int + (email is not null)::int + (phone_digits is not null)::int
    + (current_city is not null)::int + (current_title is not null)::int + (total_experience_years is not null)::int
    + (cardinality(skills) > 0)::int + (education is not null)::int
    + exists (select 1 from resume_documents r where r.candidate_id = v_id)::int
    + (consent_status = 'granted')::int
  ) * 10 into v_completeness from company_candidates where id = v_id;
  update company_candidates set profile_completeness = v_completeness where id = v_id;

  perform public.record_audit('candidate.saved', 'company_candidate', v_id, jsonb_build_object('company', v_company));
  return v_id;
end $$;

-- Records a new resume version for a candidate after the file is in the private bucket.
create or replace function public.register_resume_version(p_candidate uuid, p_path text, p_name text, p_mime text,
  p_size bigint, p_sha256 text)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_company uuid := public.caller_company();
  v_cand company_candidates%rowtype;
  v_version int;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if v_company is null then raise exception 'Only company members can add resumes'; end if;
  select * into v_cand from company_candidates where id = p_candidate for update;
  if not found or v_cand.company_id <> v_company then raise exception 'Candidate not found'; end if;
  if v_cand.status <> 'active' then raise exception 'This record was merged; add the resume to the kept record'; end if;
  if p_path not like ('vault/' || v_company::text || '/' || p_candidate::text || '/%') then raise exception 'Invalid file location'; end if;
  if exists (select 1 from resume_documents where candidate_id = p_candidate and sha256 = lower(p_sha256)) then
    raise exception 'This exact file is already stored for this candidate';
  end if;

  select coalesce(max(version), 0) + 1 into v_version from resume_documents where candidate_id = p_candidate;
  update resume_documents set is_latest = false where candidate_id = p_candidate and is_latest;
  insert into resume_documents (company_id, candidate_id, uploaded_by, storage_path, file_name, mime_type, size_bytes, sha256, version, is_latest)
  values (v_company, p_candidate, v_uid, p_path, trim(p_name), p_mime, p_size, lower(p_sha256), v_version, true);
  insert into candidate_events (candidate_id, company_id, actor_id, kind, body)
  values (p_candidate, v_company, v_uid, 'resume_added', 'Resume version ' || v_version || ': ' || trim(p_name));
  update company_candidates set profile_completeness = least(100, profile_completeness + 10)
   where id = p_candidate and not exists (select 1 from resume_documents r where r.candidate_id = p_candidate and r.version < v_version);
  perform public.record_audit('resume.added', 'company_candidate', p_candidate, jsonb_build_object('version', v_version));
  return v_version;
end $$;

-- Consent is recorded with a basis, and every change is in the timeline.
create or replace function public.set_candidate_consent(p_candidate uuid, p_status text, p_basis text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_company uuid := public.caller_company();
  v_cand company_candidates%rowtype;
  v_basis text := nullif(trim(coalesce(p_basis, '')), '');
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if v_company is null then raise exception 'Only company members can record consent'; end if;
  if p_status not in ('granted', 'withdrawn') then raise exception 'Consent status must be granted or withdrawn'; end if;
  if v_basis is null or char_length(v_basis) < 3 then raise exception 'Record how consent was obtained (for example: email from candidate, dated 12 Dec)'; end if;
  select * into v_cand from company_candidates where id = p_candidate for update;
  if not found or v_cand.company_id <> v_company then raise exception 'Candidate not found'; end if;
  if v_cand.status <> 'active' then raise exception 'This record was merged'; end if;
  if v_cand.consent_status = p_status then raise exception 'Consent is already %', p_status; end if;

  update company_candidates set consent_status = p_status, consent_basis = v_basis, consent_recorded_at = now()
   where id = p_candidate;
  insert into candidate_events (candidate_id, company_id, actor_id, kind, body)
  values (p_candidate, v_company, v_uid, 'consent_' || p_status, v_basis);
  perform public.record_audit('consent.' || p_status, 'company_candidate', p_candidate, '{}');
end $$;

-- Merges a duplicate into the kept record. Nothing is deleted: the merged record keeps its history and points
-- to the kept one. Blank fields on the kept record are filled from the other; filled fields are never overwritten.
-- Compensation is never merged automatically.
create or replace function public.merge_company_candidates(p_keep uuid, p_merge uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_company uuid := public.caller_company();
  v_keep company_candidates%rowtype;
  v_drop company_candidates%rowtype;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_offset int;
  v_filled text[] := '{}';
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if v_company is null then raise exception 'Only company members can merge candidates'; end if;
  if p_keep = p_merge then raise exception 'Choose two different candidates to merge'; end if;
  if v_reason is null or char_length(v_reason) < 10 then raise exception 'Give a reason for the merge (at least 10 characters)'; end if;

  select * into v_keep from company_candidates where id = p_keep for update;
  select * into v_drop from company_candidates where id = p_merge for update;
  if not found or v_keep.company_id <> v_company or v_drop.company_id <> v_company then raise exception 'Candidate not found'; end if;
  if v_keep.status <> 'active' or v_drop.status <> 'active' then raise exception 'Only active candidates can be merged'; end if;

  -- Fill blanks on the kept record only.
  update company_candidates k set
    email = coalesce(k.email, v_drop.email),
    phone_digits = coalesce(k.phone_digits, v_drop.phone_digits),
    current_city = coalesce(k.current_city, v_drop.current_city),
    current_title = coalesce(k.current_title, v_drop.current_title),
    total_experience_years = coalesce(k.total_experience_years, v_drop.total_experience_years),
    current_company = coalesce(k.current_company, v_drop.current_company),
    education = coalesce(k.education, v_drop.education),
    linkedin_url = coalesce(k.linkedin_url, v_drop.linkedin_url),
    github_url = coalesce(k.github_url, v_drop.github_url),
    portfolio_url = coalesce(k.portfolio_url, v_drop.portfolio_url),
    skills = array(select distinct unnest(k.skills || v_drop.skills)),
    tags = array(select distinct unnest(k.tags || v_drop.tags)),
    internal_notes = case when v_drop.internal_notes = '' then k.internal_notes
                          else k.internal_notes || E'\n\n[Merged from another record] ' || v_drop.internal_notes end
  where k.id = p_keep;
  if v_keep.email is null and v_drop.email is not null then v_filled := v_filled || 'email'; end if;
  if v_keep.phone_digits is null and v_drop.phone_digits is not null then v_filled := v_filled || 'phone'; end if;

  -- Move the resume versions, keeping their order after the kept record's own versions.
  select coalesce(max(version), 0) into v_offset from resume_documents where candidate_id = p_keep;
  update resume_documents set candidate_id = p_keep, version = version + v_offset, is_latest = false
   where candidate_id = p_merge;
  update resume_documents set is_latest = (version = (select max(version) from resume_documents where candidate_id = p_keep))
   where candidate_id = p_keep;
  update candidate_events set candidate_id = p_keep where candidate_id = p_merge;

  update company_candidates set status = 'merged', merged_into_id = p_keep, skills = '{}', tags = '{}'
   where id = p_merge;

  insert into candidate_events (candidate_id, company_id, actor_id, kind, body)
  values (p_keep, v_company, v_uid, 'merged_from', v_reason);
  insert into candidate_events (candidate_id, company_id, actor_id, kind, body)
  values (p_merge, v_company, v_uid, 'merged_into', v_reason);
  perform public.record_audit('candidate.merged', 'company_candidate', p_keep,
    jsonb_build_object('merged', p_merge, 'filled_blanks', v_filled, 'reason', v_reason));
end $$;

-- Permission-aware search with AND-combined filters. Compensation is never returned by search.
create or replace function public.search_company_candidates(p_filters jsonb default '{}', p_sort text default 'updated_desc',
  p_page int default 1, p_page_size int default 20)
returns table (
  id uuid, full_name text, current_title text, current_city text, total_experience_years numeric,
  skills text[], availability text, consent_status text, tags text[], profile_completeness smallint,
  source text, updated_at timestamptz, total_count bigint)
language plpgsql stable security definer set search_path = public as $$
declare
  v_company uuid := public.caller_company();
  v_size int := least(greatest(coalesce(p_page_size, 20), 1), 50);
  v_page int := greatest(coalesce(p_page, 1), 1);
  v_q text := lower(nullif(trim(coalesce(p_filters->>'q', '')), ''));
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if v_company is null then raise exception 'Only company members can search the vault'; end if;

  return query
  select b.* from (
    select c.id, c.full_name::text, c.current_title::text, c.current_city::text, c.total_experience_years,
           c.skills, c.availability::text, c.consent_status::text, c.tags, c.profile_completeness, c.source::text,
           c.updated_at, count(*) over () as total_count
    from company_candidates c
    where c.company_id = v_company and c.status = 'active'
      and (v_q is null or lower(c.full_name) like '%' || v_q || '%' or lower(coalesce(c.current_title, '')) like '%' || v_q || '%'
           or lower(coalesce(c.current_company, '')) like '%' || v_q || '%' or lower(coalesce(c.education, '')) like '%' || v_q || '%')
      and (p_filters->'skills_all' is null or c.skills @> array(select lower(jsonb_array_elements_text(p_filters->'skills_all'))))
      and (p_filters->'skills_any' is null or c.skills && array(select lower(jsonb_array_elements_text(p_filters->'skills_any'))))
      and (p_filters->>'min_years' is null or c.total_experience_years >= (p_filters->>'min_years')::numeric)
      and (p_filters->>'max_years' is null or c.total_experience_years <= (p_filters->>'max_years')::numeric)
      and (p_filters->>'location' is null or lower(coalesce(c.current_city, '')) like '%' || lower(p_filters->>'location') || '%'
           or exists (select 1 from unnest(c.preferred_locations) l where lower(l) like '%' || lower(p_filters->>'location') || '%'))
      and (p_filters->>'availability' is null or c.availability = p_filters->>'availability')
      and (p_filters->>'tag' is null or lower(p_filters->>'tag') = any (c.tags))
      and (p_filters->>'consent' is null or c.consent_status = p_filters->>'consent')
      and (p_filters->>'source' is null or c.source = p_filters->>'source')
  ) b
  order by
    case when p_sort = 'name_asc' then b.full_name end asc,
    case when p_sort = 'experience_desc' then b.total_experience_years end desc nulls last,
    case when p_sort = 'completeness_desc' then b.profile_completeness end desc,
    b.updated_at desc, b.id
  limit v_size offset (v_page - 1) * v_size;
end $$;

-- ---------------------------------------------------------------------------
-- Storage: vault files are private. Only members of the owning company can read or upload them.
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists vault_objects_select on storage.objects';
    execute 'drop policy if exists vault_objects_insert on storage.objects';
    execute $p$create policy vault_objects_select on storage.objects for select to authenticated
      using (bucket_id = 'marketplace-private' and split_part(name, '/', 1) = 'vault' and exists (
        select 1 from public.resume_documents rd where rd.storage_path = objects.name and public.is_company_member(rd.company_id)))$p$;
    execute $p$create policy vault_objects_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'marketplace-private' and split_part(name, '/', 1) = 'vault'
                  and public.vault_upload_allowed(name))$p$;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function public.find_company_duplicates(text, text), public.save_company_candidate(uuid, jsonb, text),
  public.register_resume_version(uuid, text, text, text, bigint, text), public.set_candidate_consent(uuid, text, text),
  public.merge_company_candidates(uuid, uuid, text), public.search_company_candidates(jsonb, text, int, int),
  public.can_see_compensation(uuid), public.vault_upload_allowed(text)
from public, anon;
grant execute on function public.find_company_duplicates(text, text), public.save_company_candidate(uuid, jsonb, text),
  public.register_resume_version(uuid, text, text, text, bigint, text), public.set_candidate_consent(uuid, text, text),
  public.merge_company_candidates(uuid, uuid, text), public.search_company_candidates(jsonb, text, int, int),
  public.can_see_compensation(uuid), public.vault_upload_allowed(text)
to authenticated;
