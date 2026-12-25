-- Marketplace RPCs: every state change for freelance recruiting and project bidding.
-- Contract: docs/marketplace.md. Each function checks the caller, the allowed transition, writes an
-- audit event and notifies the other side. Clients get execute on these only (never on notify_*).

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------
create or replace function public.record_audit(p_action text, p_entity text, p_entity_id uuid, p_details jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into audit_events (actor_id, action, entity, entity_id, details)
  values (auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'));
$$;

create or replace function public.is_company_owner_of(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from company_members m where m.company_id = cid and m.user_id = auth.uid() and m.role = 'owner');
$$;

create or replace function public.caller_company() returns uuid
language sql stable security definer set search_path = public as $$
  select m.company_id from company_members m where m.user_id = auth.uid();
$$;

-- Token hashes use only the server-side sha256 of the random token; the plain token is returned once.
create or replace function public.hash_token(p_token text) returns text
language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
$$;

-- ===========================================================================
-- MODULE 1: FREELANCE RECRUITERS
-- ===========================================================================

-- Company publishes, pauses, closes or fills a requirement. Publishing notifies verified recruiters.
create or replace function public.set_requirement_status(p_requirement uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_req hiring_requirements%rowtype;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_req from hiring_requirements where id = p_requirement for update;
  if not found then raise exception 'Requirement not found'; end if;
  if not public.is_company_member(v_req.company_id) then raise exception 'Not allowed to change this requirement'; end if;

  if not (
       (v_req.status = 'draft' and p_status = 'published')
    or (v_req.status = 'published' and p_status in ('paused', 'closed', 'filled'))
    or (v_req.status = 'paused' and p_status in ('published', 'closed'))
  ) then
    raise exception 'Invalid transition: % → %', v_req.status, p_status;
  end if;
  if p_status = 'published' and v_req.deadline is not null and v_req.deadline <= now() then
    raise exception 'Set a future deadline before publishing';
  end if;

  update hiring_requirements
     set status = p_status,
         published_at = case when p_status = 'published' and published_at is null then now() else published_at end
   where id = p_requirement;

  if p_status = 'published' and v_req.status = 'draft' then
    insert into notifications (user_id, title, body, link)
    select f.user_id, 'New hiring requirement', v_req.title, '/portal/recruiter/requirements/' || p_requirement
    from freelance_profiles f where f.verification = 'verified';
  end if;
  perform public.record_audit('requirement.' || p_status, 'hiring_requirement', p_requirement, jsonb_build_object('from', v_req.status));
end $$;

-- Owner of a candidate record asks for consent. Returns the one-time token the recruiter shares.
create or replace function public.request_candidate_consent(p_candidate uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_rc recruiter_candidates%rowtype;
  v_token text;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_rc from recruiter_candidates where id = p_candidate for update;
  if not found or v_rc.recruiter_id <> v_uid then raise exception 'Candidate not found'; end if;
  if v_rc.consent_status = 'granted' then raise exception 'Consent is already granted'; end if;
  if v_rc.email is null then raise exception 'Add the candidate''s email before requesting consent'; end if;

  v_token := md5(gen_random_uuid()::text) || md5(gen_random_uuid()::text);
  update recruiter_candidates
     set consent_status = 'pending',
         consent_token_hash = public.hash_token(v_token),
         consent_requested_at = now(),
         consent_expires_at = now() + interval '14 days',
         consent_responded_at = null
   where id = p_candidate;
  perform public.record_audit('consent.requested', 'recruiter_candidate', p_candidate, '{}');
  return v_token;
end $$;

-- The candidate answers with the token (works without an account). Accept or decline a pending request;
-- withdraw a granted consent. Withdrawal closes open submissions for that candidate.
create or replace function public.respond_candidate_consent(p_token text, p_accept boolean)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_rc recruiter_candidates%rowtype;
  v_status text;
  v_sub record;
begin
  select * into v_rc from recruiter_candidates
   where consent_token_hash = public.hash_token(coalesce(p_token, '')) for update;
  if not found then raise exception 'This consent link is not valid'; end if;

  if v_rc.consent_status = 'pending' then
    if v_rc.consent_expires_at < now() then raise exception 'This consent link has expired'; end if;
    if p_accept then
      v_status := 'granted';
    else
      v_status := 'declined';
    end if;
  elsif v_rc.consent_status = 'granted' and not p_accept then
    v_status := 'withdrawn';
  else
    raise exception 'This consent request can no longer be answered';
  end if;

  update recruiter_candidates
     set consent_status = v_status,
         consent_responded_at = now(),
         linked_user_id = case when v_status = 'granted' and auth.uid() is not null
                               and public.has_role('candidate') then auth.uid() else linked_user_id end
   where id = v_rc.id;

  if v_status = 'withdrawn' then
    for v_sub in
      select s.id, s.requirement_id, s.stage, s.recruiter_id from recruiter_submissions s
       where s.recruiter_candidate_id = v_rc.id and s.stage not in ('joined', 'rejected', 'withdrawn')
    loop
      update recruiter_submissions set stage = 'withdrawn', stage_changed_at = now() where id = v_sub.id;
      insert into recruiter_submission_events (recruiter_submission_id, actor_id, kind, from_stage, to_stage, body)
      values (v_sub.id, null, 'stage', v_sub.stage, 'withdrawn', 'Candidate withdrew consent');
      update recruiter_bonus_records set status = 'void', updated_at = now()
       where recruiter_submission_id = v_sub.id and status = 'pending';
      perform public.notify_user(v_sub.recruiter_id, 'Candidate withdrew consent',
        'Submission closed', '/portal/recruiter/pipeline/' || v_sub.id);
    end loop;
  elsif v_status = 'granted' then
    perform public.notify_user(v_rc.recruiter_id, 'Candidate consented', v_rc.full_name,
      '/portal/recruiter/talent');
  end if;
  perform public.record_audit('consent.' || v_status, 'recruiter_candidate', v_rc.id, '{}');
  return v_status;
end $$;

-- Recruiter submits a consented candidate to a published requirement. Accepting the bonus terms is part
-- of the same call, so the agreement that governs the bonus is always stored with the submission.
create or replace function public.submit_candidate(p_requirement uuid, p_candidate uuid, p_note text default '', p_accept_terms boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_req hiring_requirements%rowtype;
  v_rc recruiter_candidates%rowtype;
  v_key text;
  v_agreement uuid;
  v_snapshot jsonb;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if not public.has_role('freelance') or not public.is_verified_freelance() then
    raise exception 'Only verified freelance recruiters can submit candidates';
  end if;
  if not p_accept_terms then raise exception 'Accept the bonus terms before submitting'; end if;

  select * into v_req from hiring_requirements where id = p_requirement;
  if not found or v_req.status <> 'published' or not public.company_is_verified(v_req.company_id) then
    raise exception 'This requirement is not open for submissions';
  end if;
  if v_req.deadline is not null and v_req.deadline <= now() then
    raise exception 'The submission deadline for this requirement has passed';
  end if;

  select * into v_rc from recruiter_candidates where id = p_candidate;
  if not found or v_rc.recruiter_id <> v_uid then raise exception 'Candidate not found'; end if;
  if v_rc.consent_status <> 'granted' then raise exception 'The candidate has not consented to be submitted'; end if;
  if v_rc.email is null then raise exception 'Candidate email is required for submission'; end if;

  v_key := 'email:' || lower(v_rc.email);
  -- Duplicate across recruiters: same email, or the same linked platform account.
  if exists (
    select 1 from recruiter_submissions s
    join recruiter_candidates rc on rc.id = s.recruiter_candidate_id
    where s.requirement_id = p_requirement
      and (s.candidate_key = v_key or (v_rc.linked_user_id is not null and rc.linked_user_id = v_rc.linked_user_id))
  ) then
    raise exception 'This candidate is already submitted to this requirement';
  end if;

  v_snapshot := jsonb_build_object(
    'bonus_type', v_req.bonus_type,
    'bonus_fixed_inr', v_req.bonus_fixed_inr,
    'bonus_percent', v_req.bonus_percent,
    'bonus_eligibility', v_req.bonus_eligibility,
    'bonus_retention_days', v_req.bonus_retention_days,
    'payment_terms', v_req.payment_terms,
    'requirement_title', v_req.title);

  insert into recruiter_agreements (requirement_id, recruiter_id, bonus_snapshot)
  values (p_requirement, v_uid, v_snapshot)
  on conflict (requirement_id, recruiter_id)
  do update set bonus_snapshot = excluded.bonus_snapshot, accepted_at = now()
  returning id into v_agreement;

  insert into recruiter_submissions (requirement_id, recruiter_id, recruiter_candidate_id, agreement_id, candidate_key, recruiter_note)
  values (p_requirement, v_uid, p_candidate, v_agreement, v_key, coalesce(trim(p_note), ''))
  returning id into v_id;

  insert into recruiter_submission_events (recruiter_submission_id, actor_id, kind, to_stage)
  values (v_id, v_uid, 'created', 'submitted');

  insert into recruiter_bonus_records (recruiter_submission_id, recruiter_id, company_id, requirement_id, bonus_type, amount_inr)
  values (v_id, v_uid, v_req.company_id, p_requirement, v_req.bonus_type,
          case when v_req.bonus_type = 'fixed' then v_req.bonus_fixed_inr else 0 end);

  insert into notifications (user_id, title, body, link)
  select m.user_id, 'New candidate submitted', v_req.title, '/portal/hr/requirements/' || p_requirement
  from company_members m where m.company_id = v_req.company_id;

  perform public.record_audit('submission.created', 'recruiter_submission', v_id, jsonb_build_object('requirement', p_requirement));
  return v_id;
end $$;

-- Company moves a submission through the pipeline; the recruiter may withdraw it.
create or replace function public.move_recruiter_submission(p_submission uuid, p_to_stage text, p_note text default '', p_offer_ctc_lpa numeric default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_sub recruiter_submissions%rowtype;
  v_req hiring_requirements%rowtype;
  v_bonus recruiter_bonus_records%rowtype;
  v_is_company boolean;
  v_is_recruiter boolean;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_sub from recruiter_submissions where id = p_submission for update;
  if not found then raise exception 'Submission not found'; end if;
  select * into v_req from hiring_requirements where id = v_sub.requirement_id;
  select * into v_bonus from recruiter_bonus_records where recruiter_submission_id = p_submission for update;

  v_is_company := public.is_company_recruiter_of_requirement(v_sub.requirement_id);
  v_is_recruiter := v_sub.recruiter_id = v_uid;
  if not v_is_company and not v_is_recruiter then raise exception 'Not allowed to move this submission'; end if;

  -- Company transitions
  if v_is_company and not (
       (v_sub.stage = 'submitted' and p_to_stage in ('shortlisted', 'rejected'))
    or (v_sub.stage = 'shortlisted' and p_to_stage in ('interview', 'rejected'))
    or (v_sub.stage = 'interview' and p_to_stage in ('selected', 'rejected'))
    or (v_sub.stage = 'selected' and p_to_stage in ('offer_accepted', 'rejected'))
    or (v_sub.stage = 'offer_accepted' and p_to_stage in ('joined', 'rejected'))
  ) and not (v_is_recruiter and p_to_stage = 'withdrawn') then
    raise exception 'Invalid transition: % → %', v_sub.stage, p_to_stage;
  end if;
  -- Recruiter may only withdraw, from any open stage
  if v_is_recruiter and not v_is_company then
    if p_to_stage <> 'withdrawn' or v_sub.stage in ('joined', 'rejected', 'withdrawn') then
      raise exception 'Invalid transition: % → %', v_sub.stage, p_to_stage;
    end if;
  end if;

  if p_to_stage = 'offer_accepted' then
    if p_offer_ctc_lpa is null or p_offer_ctc_lpa <= 0 then raise exception 'Enter the agreed annual CTC (LPA) for the offer'; end if;
    update recruiter_submissions set offer_ctc_lpa = p_offer_ctc_lpa where id = p_submission;
    if v_req.bonus_type = 'percentage' then
      update recruiter_bonus_records
         set basis_ctc_lpa = p_offer_ctc_lpa,
             amount_inr = round(v_req.bonus_percent / 100 * p_offer_ctc_lpa * 100000)::bigint
       where id = v_bonus.id;
    end if;
  end if;

  update recruiter_submissions
     set stage = p_to_stage,
         stage_changed_at = now(),
         joined_at = case when p_to_stage = 'joined' then now() else joined_at end
   where id = p_submission;

  insert into recruiter_submission_events (recruiter_submission_id, actor_id, kind, from_stage, to_stage, body)
  values (p_submission, v_uid, 'stage', v_sub.stage, p_to_stage, v_note);
  if v_note is not null then
    insert into recruiter_submission_events (recruiter_submission_id, actor_id, kind, body)
    values (p_submission, v_uid, 'note', v_note);
  end if;

  if p_to_stage = 'joined' then
    -- Eligibility: joining is required. A retention period, if agreed, delays eligibility.
    update recruiter_bonus_records
       set eligible_after = now() + make_interval(days => v_req.bonus_retention_days),
           status = case when v_req.bonus_retention_days = 0 then 'eligible' else status end,
           eligible_at = case when v_req.bonus_retention_days = 0 then now() else eligible_at end
     where id = v_bonus.id and status = 'pending';
    update freelance_profiles set placements_count = placements_count + 1 where user_id = v_sub.recruiter_id;
    insert into recruiter_bonus_events (bonus_id, actor_id, from_status, to_status, note)
    select v_bonus.id, v_uid, 'pending', b.status, 'Candidate joined' from recruiter_bonus_records b where b.id = v_bonus.id and b.status = 'eligible';
    perform public.notify_user(v_sub.recruiter_id, 'Candidate joined', v_req.title,
      '/portal/recruiter/bonuses');
  elsif p_to_stage in ('rejected', 'withdrawn') then
    if v_bonus.status in ('pending', 'disputed') then
      update recruiter_bonus_records set status = 'void' where id = v_bonus.id;
      insert into recruiter_bonus_events (bonus_id, actor_id, from_status, to_status, note)
      values (v_bonus.id, v_uid, v_bonus.status, 'void', 'Submission ' || p_to_stage);
    end if;
    if v_is_company then
      perform public.notify_user(v_sub.recruiter_id, 'Submission ' || p_to_stage, v_req.title,
        '/portal/recruiter/pipeline/' || p_submission);
    else
      perform public.notify_company(v_req.company_id, 'Recruiter withdrew a candidate', v_req.title,
        '/portal/hr/requirements/' || v_req.id);
    end if;
  else
    perform public.notify_user(v_sub.recruiter_id, 'Candidate moved to ' || replace(p_to_stage, '_', ' '),
      v_req.title, '/portal/recruiter/pipeline/' || p_submission);
  end if;

  perform public.record_audit('submission.' || p_to_stage, 'recruiter_submission', p_submission,
    jsonb_build_object('from', v_sub.stage));
end $$;

-- Moves bonuses whose retention period has ended from pending to eligible. Safe to call from any signed-in page.
create or replace function public.refresh_due_bonuses() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_count int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  with due as (
    update recruiter_bonus_records
       set status = 'eligible', eligible_at = now()
     where status = 'pending' and eligible_after is not null and eligible_after <= now()
    returning id
  ), ev as (
    insert into recruiter_bonus_events (bonus_id, actor_id, from_status, to_status, note)
    select id, null, 'pending', 'eligible', 'Retention period ended' from due
    returning 1
  )
  select count(*) into v_count from due;
  return v_count;
end $$;

-- Company owner approves an eligible bonus and records the manual payment reference.
create or replace function public.confirm_bonus(p_bonus uuid, p_action text, p_reference text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_b recruiter_bonus_records%rowtype;
  v_ref text := nullif(trim(coalesce(p_reference, '')), '');
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_b from recruiter_bonus_records where id = p_bonus for update;
  if not found then raise exception 'Bonus not found'; end if;
  if not public.is_company_owner_of(v_b.company_id) then raise exception 'Only the company owner can confirm bonus payouts'; end if;

  if p_action = 'approve' and v_b.status = 'eligible' then
    update recruiter_bonus_records set status = 'approved', approved_by = v_uid, approved_at = now() where id = p_bonus;
  elsif p_action = 'pay' and v_b.status = 'approved' then
    if v_ref is null then raise exception 'Enter the payment reference you used to pay the recruiter'; end if;
    update recruiter_bonus_records
       set status = 'paid', payout_reference = v_ref, paid_by = v_uid, paid_at = now()
     where id = p_bonus;
  else
    raise exception 'Invalid transition: % → %', v_b.status,
      case p_action when 'approve' then 'approved' when 'pay' then 'paid' else p_action end;
  end if;

  insert into recruiter_bonus_events (bonus_id, actor_id, from_status, to_status, note)
  values (p_bonus, v_uid, v_b.status, case when p_action = 'approve' then 'approved' else 'paid' end,
          case when p_action = 'pay' then 'Manual payment reference recorded' else null end);
  perform public.notify_user(v_b.recruiter_id, 'Recruiter bonus ' || case when p_action = 'approve' then 'approved' else 'paid' end,
    'Your recruitment bonus was updated', '/portal/recruiter/bonuses');
  perform public.record_audit('bonus.' || p_action, 'recruiter_bonus', p_bonus, '{}');
end $$;

-- Either side opens a dispute on a bonus. The bonus is frozen until an admin resolves it.
create or replace function public.raise_bonus_dispute(p_bonus uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_b recruiter_bonus_records%rowtype;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_b from recruiter_bonus_records where id = p_bonus for update;
  if not found then raise exception 'Bonus not found'; end if;
  if not (v_b.recruiter_id = v_uid or public.is_company_member(v_b.company_id)) then
    raise exception 'Not allowed to dispute this bonus';
  end if;
  if v_b.status not in ('pending', 'eligible', 'approved') then
    raise exception 'A % bonus cannot be disputed', v_b.status;
  end if;

  update recruiter_bonus_records set status = 'disputed' where id = p_bonus;
  insert into disputes (subject_type, subject_id, opened_by, reason, prior_status)
  values ('bonus', p_bonus, v_uid, trim(p_reason), v_b.status)
  returning id into v_id;
  insert into recruiter_bonus_events (bonus_id, actor_id, from_status, to_status, note)
  values (p_bonus, v_uid, v_b.status, 'disputed', trim(p_reason));

  if v_b.recruiter_id = v_uid then
    perform public.notify_company(v_b.company_id, 'Bonus disputed', 'A recruiter raised a bonus dispute', '/portal/hr/incentives');
  else
    perform public.notify_user(v_b.recruiter_id, 'Bonus disputed', 'The company raised a bonus dispute', '/portal/recruiter/bonuses');
  end if;
  perform public.record_audit('bonus.disputed', 'recruiter_bonus', p_bonus, '{}');
  return v_id;
end $$;

-- Company rates a recruiter after a joined placement. Once per submission.
create or replace function public.rate_recruiter(p_submission uuid, p_rating int, p_comment text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_sub recruiter_submissions%rowtype;
  v_req hiring_requirements%rowtype;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_sub from recruiter_submissions where id = p_submission;
  if not found then raise exception 'Submission not found'; end if;
  select * into v_req from hiring_requirements where id = v_sub.requirement_id;
  if not public.is_company_recruiter_of_requirement(v_sub.requirement_id) then raise exception 'Not allowed to rate this recruiter'; end if;
  if v_sub.stage <> 'joined' then raise exception 'Recruiters can be rated after a candidate joins'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Rating must be between 1 and 5'; end if;

  insert into recruiter_reviews (recruiter_submission_id, company_id, recruiter_id, rating, comment, created_by)
  values (p_submission, v_req.company_id, v_sub.recruiter_id, p_rating, nullif(trim(coalesce(p_comment, '')), ''), v_uid)
  returning id into v_id;
  perform public.notify_user(v_sub.recruiter_id, 'New rating', v_req.title, '/portal/recruiter/dashboard');
  perform public.record_audit('recruiter.rated', 'recruiter_submission', p_submission, jsonb_build_object('rating', p_rating));
  return v_id;
end $$;

-- ===========================================================================
-- MODULE 2: CLIENT PROJECTS AND BIDDING
-- ===========================================================================

-- Creates or edits a project. Edits are allowed only while the project is draft or paused.
create or replace function public.save_project(p_project uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid := p_project;
  v_status text;
  v_client_name text;
  v_budget_min numeric := nullif(p->>'budget_min', '')::numeric;
  v_budget_max numeric := nullif(p->>'budget_max', '')::numeric;
  v_currency text := coalesce(p->>'currency', 'INR');
  v_start date := nullif(p->>'start_date', '')::date;
  v_end date := nullif(p->>'end_date', '')::date;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if not public.has_role('client') then raise exception 'Only client accounts can create projects'; end if;
  select display_name into v_client_name from client_profiles where user_id = v_uid;
  if v_client_name is null then raise exception 'Complete your client profile before creating a project'; end if;

  if v_budget_min is not null and v_budget_max is not null and v_budget_max < v_budget_min then
    raise exception 'Budget maximum must be at least the minimum';
  end if;
  if v_start is not null and v_end is not null and v_end < v_start then
    raise exception 'End date must be after the start date';
  end if;

  if p_project is null then
    insert into projects (client_id, client_name, title, overview, requirements, category, industry, technologies,
      deliverables, scope, budget_min, budget_max, currency, start_date, end_date, duration_weeks, team_size,
      location, work_mode, nda_required, proposal_deadline, visibility, status)
    values (v_uid, v_client_name, p->>'title', p->>'overview', coalesce(p->>'requirements', ''), p->>'category',
      nullif(p->>'industry', ''), coalesce(array(select jsonb_array_elements_text(coalesce(p->'technologies', '[]'))), '{}'),
      coalesce(p->>'deliverables', ''), coalesce(p->>'scope', ''), v_budget_min, v_budget_max, v_currency,
      v_start, v_end, nullif(p->>'duration_weeks', '')::int, nullif(p->>'team_size', '')::int,
      nullif(p->>'location', ''), coalesce(p->>'work_mode', 'remote'), coalesce((p->>'nda_required')::boolean, false),
      nullif(p->>'proposal_deadline', '')::timestamptz, coalesce(p->>'visibility', 'public'), 'draft')
    returning id into v_id;
    perform public.record_audit('project.created', 'project', v_id, '{}');
    return v_id;
  end if;

  select status into v_status from projects where id = p_project and client_id = v_uid for update;
  if not found then raise exception 'Project not found'; end if;
  if v_status not in ('draft', 'paused') then raise exception 'Only draft or paused projects can be edited'; end if;

  update projects set
    title = p->>'title', overview = p->>'overview', requirements = coalesce(p->>'requirements', ''),
    category = p->>'category', industry = nullif(p->>'industry', ''),
    technologies = coalesce(array(select jsonb_array_elements_text(coalesce(p->'technologies', '[]'))), '{}'),
    deliverables = coalesce(p->>'deliverables', ''), scope = coalesce(p->>'scope', ''),
    budget_min = v_budget_min, budget_max = v_budget_max, currency = v_currency,
    start_date = v_start, end_date = v_end,
    duration_weeks = nullif(p->>'duration_weeks', '')::int, team_size = nullif(p->>'team_size', '')::int,
    location = nullif(p->>'location', ''), work_mode = coalesce(p->>'work_mode', 'remote'),
    nda_required = coalesce((p->>'nda_required')::boolean, false),
    proposal_deadline = nullif(p->>'proposal_deadline', '')::timestamptz,
    visibility = coalesce(p->>'visibility', 'public')
  where id = p_project;
  perform public.record_audit('project.edited', 'project', p_project, '{}');
  return p_project;
end $$;

-- Client moves a project through publish, pause, resume, close or cancel.
create or replace function public.project_transition(p_project uuid, p_action text, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_p projects%rowtype;
  v_award project_awards%rowtype;
  v_to text;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_p from projects where id = p_project for update;
  if not found or v_p.client_id <> v_uid then raise exception 'Project not found'; end if;

  if p_action = 'publish' then
    if v_p.status <> 'draft' then raise exception 'Invalid transition: % → published', v_p.status; end if;
    if v_p.proposal_deadline is null or v_p.proposal_deadline <= now() then
      raise exception 'Set a future proposal deadline before publishing';
    end if;
    if v_p.budget_min is null or v_p.budget_max is null then
      raise exception 'Set the budget range before publishing';
    end if;
    v_to := 'published';
    update projects set status = 'published', published_at = now() where id = p_project;
    insert into notifications (user_id, title, body, link)
    select m.user_id, 'New project to bid on', v_p.title, '/portal/projects/' || p_project
    from company_members m join companies c on c.id = m.company_id
    where c.verification = 'verified' and v_p.visibility = 'public';
  elsif p_action = 'pause' and v_p.status = 'published' then
    v_to := 'paused'; update projects set status = 'paused' where id = p_project;
  elsif p_action = 'resume' and v_p.status = 'paused' then
    v_to := 'published'; update projects set status = 'published' where id = p_project;
  elsif p_action = 'close' and v_p.status in ('published', 'paused') then
    v_to := 'closed'; update projects set status = 'closed' where id = p_project;
    update proposals set status = 'not_selected'
     where project_id = p_project and status in ('submitted', 'shortlisted');
  elsif p_action = 'cancel' and v_p.status in ('draft', 'published', 'paused', 'closed') then
    v_to := 'cancelled'; update projects set status = 'cancelled' where id = p_project;
  elsif p_action = 'cancel' and v_p.status = 'awarded' then
    select * into v_award from project_awards where project_id = p_project and status = 'offered' for update;
    if found then
      update project_awards set status = 'withdrawn', responded_at = now(), responded_by = v_uid where id = v_award.id;
      update proposals set status = 'shortlisted' where id = v_award.proposal_id;
    end if;
    v_to := 'cancelled'; update projects set status = 'cancelled' where id = p_project;
  else
    raise exception 'Invalid transition: % → %', v_p.status, p_action;
  end if;

  perform public.record_audit('project.' || p_action, 'project', p_project, jsonb_build_object('to', v_to, 'note', p_note));
end $$;

-- Client attaches a file that has already been uploaded to the private bucket (see 0009 for the path rules).
create or replace function public.register_project_attachment(p_project uuid, p_kind text, p_path text, p_name text,
  p_mime text, p_size bigint, p_confidential boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if p_path not like ('projects/' || p_project::text || '/%') then raise exception 'Invalid file location'; end if;
  if p_kind = 'workspace' then
    if not (public.is_project_owner(p_project) or public.is_accepted_award_member(p_project)) then
      raise exception 'Only the client or the awarded company can add workspace documents';
    end if;
  elsif not public.is_project_owner(p_project) then
    raise exception 'Only the client can add project attachments';
  end if;
  insert into project_attachments (project_id, uploaded_by, kind, file_name, storage_path, mime_type, size_bytes, is_confidential)
  values (p_project, v_uid, p_kind, p_name, p_path, p_mime, p_size,
          case when p_kind = 'workspace' then true else coalesce(p_confidential, false) end)
  returning id into v_id;
  perform public.record_audit('attachment.added', 'project', p_project, jsonb_build_object('kind', p_kind));
  return v_id;
end $$;

-- Company member expresses interest in a visible project (one per company).
create or replace function public.express_interest(p_project uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_company uuid := public.caller_company();
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if v_company is null then raise exception 'Only company accounts can express interest'; end if;
  if not public.company_is_verified(v_company) then raise exception 'Your company must be verified first'; end if;
  if not public.can_view_project(p_project) then raise exception 'Project not found'; end if;
  insert into project_interests (project_id, company_id, user_id) values (p_project, v_company, v_uid)
  on conflict do nothing;
end $$;

-- Company saves a draft or submits a proposal. One proposal per company per project; later saves are revisions.
create or replace function public.save_proposal(p_project uuid, p jsonb, p_submit boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_company uuid := public.caller_company();
  v_proj projects%rowtype;
  v_prop proposals%rowtype;
  v_id uuid;
  v_price numeric := nullif(p->>'price', '')::numeric;
  v_currency text := coalesce(p->>'currency', '');
  v_weeks int := nullif(p->>'timeline_weeks', '')::int;
  v_milestones jsonb := coalesce(p->'milestones', '[]');
  v_milestone_total numeric;
  v_snapshot jsonb;
  v_max_revisions constant int := 10;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if v_company is null then raise exception 'Only company accounts can submit proposals'; end if;
  if not public.company_is_verified(v_company) then raise exception 'Your company must be verified before bidding'; end if;
  if not public.has_role('hr') then raise exception 'Only company recruiters and owners can submit proposals'; end if;

  select * into v_proj from projects where id = p_project;
  if not found or not public.can_view_project(p_project) or v_proj.client_id = v_uid then
    raise exception 'Project not found';
  end if;
  if v_proj.status not in ('published', 'paused') then raise exception 'This project is not accepting proposals'; end if;

  if v_price is not null and v_price < 0 then raise exception 'Price cannot be negative'; end if;
  if v_weeks is not null and v_weeks not between 1 and 260 then raise exception 'Timeline must be 1 to 260 weeks'; end if;
  if v_currency <> '' and v_currency <> v_proj.currency then
    raise exception 'Quote in the project currency (%)', v_proj.currency;
  end if;
  if jsonb_typeof(v_milestones) <> 'array' then raise exception 'Milestones must be a list'; end if;
  if jsonb_array_length(v_milestones) > 0 and v_price is not null then
    select sum((m->>'amount')::numeric) into v_milestone_total from jsonb_array_elements(v_milestones) m;
    if abs(coalesce(v_milestone_total, 0) - v_price) > 0.01 then
      raise exception 'Milestone amounts must add up to the proposed price';
    end if;
  end if;

  select * into v_prop from proposals where project_id = p_project and company_id = v_company for update;

  if not found then
    if p_submit and (v_price is null or v_weeks is null or v_currency = '' or coalesce(p->>'understanding', '') = '') then
      raise exception 'Complete price, timeline, currency and project understanding before submitting';
    end if;
    if p_submit and v_proj.proposal_deadline <= now() then raise exception 'The proposal deadline has passed'; end if;
    insert into proposals (project_id, company_id, created_by, status, revision, price, currency, timeline_weeks,
      proposed_start, understanding, solution, technical_approach, scope, deliverables, team_composition,
      relevant_experience, portfolio_refs, milestones, payment_schedule, assumptions, exclusions, valid_until,
      submitted_at)
    values (p_project, v_company, v_uid, case when p_submit then 'submitted' else 'draft' end,
      case when p_submit then 1 else 0 end, v_price, nullif(v_currency, ''), v_weeks,
      nullif(p->>'proposed_start', '')::date, coalesce(p->>'understanding', ''), coalesce(p->>'solution', ''),
      coalesce(p->>'technical_approach', ''), coalesce(p->>'scope', ''), coalesce(p->>'deliverables', ''),
      coalesce(p->'team_composition', '[]'), coalesce(p->>'relevant_experience', ''),
      coalesce(array(select jsonb_array_elements_text(coalesce(p->'portfolio_refs', '[]'))), '{}'),
      v_milestones, coalesce(p->>'payment_schedule', ''), coalesce(p->>'assumptions', ''),
      coalesce(p->>'exclusions', ''), nullif(p->>'valid_until', '')::date,
      case when p_submit then now() else null end)
    returning id into v_id;
    select * into v_prop from proposals where id = v_id;
  else
    v_id := v_prop.id;
    if v_prop.status = 'draft' then
      if p_submit and (v_price is null or v_weeks is null or v_currency = '' or coalesce(p->>'understanding', '') = '') then
        raise exception 'Complete price, timeline, currency and project understanding before submitting';
      end if;
      if p_submit and v_proj.proposal_deadline <= now() then raise exception 'The proposal deadline has passed'; end if;
    elsif v_prop.status in ('submitted', 'shortlisted') then
      if v_proj.proposal_deadline <= now() then raise exception 'The proposal deadline has passed; revisions are closed'; end if;
      if v_prop.revision >= v_max_revisions then raise exception 'Revision limit reached (% revisions)', v_max_revisions; end if;
    else
      raise exception 'This proposal can no longer be changed';
    end if;

    update proposals set
      status = case when v_prop.status = 'draft' and p_submit then 'submitted' else status end,
      revision = case when v_prop.status = 'draft' and p_submit then 1
                      when v_prop.status in ('submitted', 'shortlisted') then revision + 1 else revision end,
      submitted_at = case when v_prop.status = 'draft' and p_submit then now() else submitted_at end,
      price = v_price, currency = nullif(v_currency, ''), timeline_weeks = v_weeks,
      proposed_start = nullif(p->>'proposed_start', '')::date,
      understanding = coalesce(p->>'understanding', ''), solution = coalesce(p->>'solution', ''),
      technical_approach = coalesce(p->>'technical_approach', ''), scope = coalesce(p->>'scope', ''),
      deliverables = coalesce(p->>'deliverables', ''), team_composition = coalesce(p->'team_composition', '[]'),
      relevant_experience = coalesce(p->>'relevant_experience', ''),
      portfolio_refs = coalesce(array(select jsonb_array_elements_text(coalesce(p->'portfolio_refs', '[]'))), '{}'),
      milestones = v_milestones, payment_schedule = coalesce(p->>'payment_schedule', ''),
      assumptions = coalesce(p->>'assumptions', ''), exclusions = coalesce(p->>'exclusions', ''),
      valid_until = nullif(p->>'valid_until', '')::date
    where id = v_id
    returning * into v_prop;
  end if;

  -- Store a version whenever the proposal is submitted or revised.
  if v_prop.status in ('submitted', 'shortlisted') then
    v_snapshot := to_jsonb(v_prop) - 'created_by' - 'client_saved';
    insert into proposal_revisions (proposal_id, revision, snapshot, created_by)
    values (v_id, v_prop.revision, v_snapshot, v_uid)
    on conflict (proposal_id, revision) do nothing;
    if v_prop.revision > 1 then
      insert into project_messages (project_id, proposal_id, author_id, kind, body)
      values (p_project, v_id, v_uid, 'system', 'Revision ' || v_prop.revision || ' submitted');
    end if;
    perform public.notify_user(v_proj.client_id, 'Proposal ' || case when v_prop.revision > 1 then 'revised' else 'submitted' end,
      v_proj.title, '/portal/client/projects/' || p_project || '/proposals');
  end if;

  perform public.record_audit('proposal.saved', 'proposal', v_id,
    jsonb_build_object('status', v_prop.status, 'revision', v_prop.revision));
  return v_id;
end $$;

-- Company withdraws its proposal. Not possible once it is awarded or accepted.
create or replace function public.withdraw_proposal(p_proposal uuid, p_reason text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_prop proposals%rowtype;
  v_proj projects%rowtype;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_prop from proposals where id = p_proposal for update;
  if not found or not public.is_company_member(v_prop.company_id) then raise exception 'Proposal not found'; end if;
  if v_prop.status not in ('draft', 'submitted', 'shortlisted') then raise exception 'This proposal can no longer be withdrawn'; end if;
  update proposals set status = 'withdrawn' where id = p_proposal;
  select * into v_proj from projects where id = v_prop.project_id;
  if v_prop.status <> 'draft' then
    perform public.notify_user(v_proj.client_id, 'A bidder withdrew', v_proj.title, '/portal/client/projects/' || v_proj.id || '/proposals');
  end if;
  perform public.record_audit('proposal.withdrawn', 'proposal', p_proposal, jsonb_build_object('reason', p_reason));
end $$;

-- Client reviews one proposal: shortlist, undo shortlist, reject, save, clarify or ask for a revision.
create or replace function public.client_review_proposal(p_proposal uuid, p_action text, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_prop proposals%rowtype;
  v_proj projects%rowtype;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_prop from proposals where id = p_proposal for update;
  if not found then raise exception 'Proposal not found'; end if;
  select * into v_proj from projects where id = v_prop.project_id;
  if v_proj.client_id <> v_uid then raise exception 'Proposal not found'; end if;
  if v_prop.status = 'draft' then raise exception 'Drafts are not visible to the client'; end if;

  if p_action in ('shortlist', 'unshortlist', 'reject') and v_proj.status not in ('published', 'paused') then
    raise exception 'Proposals can only be reviewed while the project is open';
  end if;

  if p_action = 'shortlist' and v_prop.status = 'submitted' then
    update proposals set status = 'shortlisted' where id = p_proposal;
  elsif p_action = 'unshortlist' and v_prop.status = 'shortlisted' then
    update proposals set status = 'submitted' where id = p_proposal;
  elsif p_action = 'reject' and v_prop.status in ('submitted', 'shortlisted') then
    update proposals set status = 'rejected' where id = p_proposal;
    perform public.notify_company(v_prop.company_id, 'Proposal not selected', v_proj.title, '/portal/hr/projects');
  elsif p_action in ('save', 'unsave') then
    update proposals set client_saved = (p_action = 'save') where id = p_proposal;
  elsif p_action in ('clarify', 'request_revision') then
    if v_note is null then raise exception 'Write what you need clarified or changed'; end if;
    if v_prop.status not in ('submitted', 'shortlisted') then raise exception 'Only open proposals can be questioned'; end if;
    insert into project_messages (project_id, proposal_id, author_id, kind, body)
    values (v_prop.project_id, p_proposal, v_uid,
            case when p_action = 'clarify' then 'clarification' else 'revision_request' end, v_note);
    perform public.notify_company(v_prop.company_id,
      case when p_action = 'clarify' then 'Clarification requested' else 'Revision requested' end,
      v_proj.title, '/portal/hr/projects/' || v_proj.id);
  else
    raise exception 'Invalid transition: % → %', v_prop.status, p_action;
  end if;
  perform public.record_audit('proposal.' || p_action, 'proposal', p_proposal, '{}');
end $$;

-- Paged, server-side comparison for the client. Only non-draft proposals; only the project owner or an admin.
create or replace function public.list_project_proposals(p_project uuid, p_filters jsonb default '{}', p_sort text default 'submitted_desc',
  p_page int default 1, p_page_size int default 20)
returns table (
  proposal_id uuid, company_id uuid, company_name text, company_verification text, status text, price numeric,
  currency text, timeline_weeks int, relevant_experience text, client_saved boolean, revision int,
  submitted_at timestamptz, avg_rating numeric, completed_projects int, review_count int, total_count bigint)
language plpgsql stable security definer set search_path = public as $$
declare
  v_size int := least(greatest(coalesce(p_page_size, 20), 1), 50);
  v_page int := greatest(coalesce(p_page, 1), 1);
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not (public.is_project_owner(p_project) or public.is_admin()) then raise exception 'Project not found'; end if;

  return query
  select b.* from (
    select p.id as proposal_id, c.id as company_id, c.name::text as company_name, c.verification::text as company_verification,
           p.status::text as status, p.price, p.currency::text as currency, p.timeline_weeks, p.relevant_experience,
           p.client_saved, p.revision, p.submitted_at, s.avg_rating, coalesce(s.completed_projects, 0) as completed_projects,
           coalesce(s.review_count, 0) as review_count,
           count(*) over () as total_count
    from proposals p
    join companies c on c.id = p.company_id
    left join company_project_stats s on s.company_id = p.company_id
    where p.project_id = p_project and p.status <> 'draft'
      and (p_filters->>'status' is null or p.status = p_filters->>'status')
      and (p_filters->>'min_price' is null or p.price >= (p_filters->>'min_price')::numeric)
      and (p_filters->>'max_price' is null or p.price <= (p_filters->>'max_price')::numeric)
      and (p_filters->>'max_timeline_weeks' is null or p.timeline_weeks <= (p_filters->>'max_timeline_weeks')::int)
      and (p_filters->>'min_rating' is null or coalesce(s.avg_rating, 0) >= (p_filters->>'min_rating')::numeric)
      and (coalesce((p_filters->>'verified_only')::boolean, false) = false or c.verification = 'verified')
      and (coalesce((p_filters->>'saved_only')::boolean, false) = false or p.client_saved)
      and (coalesce((p_filters->>'shortlisted_only')::boolean, false) = false or p.status = 'shortlisted')
      and (p_filters->>'experience' is null or p.relevant_experience ilike '%' || (p_filters->>'experience') || '%')
  ) b
  order by
    case when p_sort = 'price_asc' then b.price end asc nulls last,
    case when p_sort = 'price_desc' then b.price end desc nulls last,
    case when p_sort = 'timeline_asc' then b.timeline_weeks end asc nulls last,
    case when p_sort = 'rating_desc' then b.avg_rating end desc nulls last,
    case when p_sort = 'company_asc' then b.company_name end asc,
    b.submitted_at desc nulls last, b.proposal_id
  limit v_size offset (v_page - 1) * v_size;
end $$;

-- Client requests a meeting with a shortlisted company.
create or replace function public.propose_meeting(p_proposal uuid, p_scheduled_at timestamptz, p_time_zone text,
  p_agenda text default '', p_meeting_link text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_prop proposals%rowtype;
  v_proj projects%rowtype;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_prop from proposals where id = p_proposal;
  if not found then raise exception 'Proposal not found'; end if;
  select * into v_proj from projects where id = v_prop.project_id;
  if v_proj.client_id <> v_uid then raise exception 'Proposal not found'; end if;
  if v_prop.status <> 'shortlisted' then raise exception 'Shortlist the company before requesting a meeting'; end if;
  if p_scheduled_at <= now() then raise exception 'Choose a time in the future'; end if;
  if p_meeting_link is not null and p_meeting_link !~* '^https://\S+$' then raise exception 'Meeting link must start with https://'; end if;

  insert into meetings (project_id, proposal_id, requested_by, status, scheduled_at, proposed_by, time_zone, meeting_link, agenda)
  values (v_proj.id, p_proposal, v_uid, 'requested', p_scheduled_at, 'client', coalesce(nullif(p_time_zone, ''), 'UTC'),
          p_meeting_link, coalesce(trim(p_agenda), ''))
  returning id into v_id;
  insert into meeting_events (meeting_id, actor_id, from_status, to_status, scheduled_at)
  values (v_id, v_uid, null, 'requested', p_scheduled_at);
  perform public.notify_company(v_prop.company_id, 'Meeting requested', v_proj.title, '/portal/hr/projects/' || v_proj.id);
  perform public.record_audit('meeting.requested', 'meeting', v_id, '{}');
  return v_id;
end $$;

-- Meeting responses. The side that must respond depends on who proposed the last time:
-- a request from the client is answered by the company, and a proposal is answered by the other side.
create or replace function public.respond_meeting(p_meeting uuid, p_action text, p_scheduled_at timestamptz default null,
  p_time_zone text default null, p_meeting_link text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_m meetings%rowtype;
  v_prop proposals%rowtype;
  v_proj projects%rowtype;
  v_is_client boolean;
  v_is_company boolean;
  v_responder text;
  v_to text;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_m from meetings where id = p_meeting for update;
  if not found then raise exception 'Meeting not found'; end if;
  select * into v_prop from proposals where id = v_m.proposal_id;
  select * into v_proj from projects where id = v_m.project_id;
  v_is_client := v_proj.client_id = v_uid;
  v_is_company := public.is_company_member(v_prop.company_id);
  if not v_is_client and not v_is_company then raise exception 'Meeting not found'; end if;

  if p_meeting_link is not null and p_meeting_link !~* '^https://\S+$' then raise exception 'Meeting link must start with https://'; end if;

  if v_m.status in ('requested', 'proposed') then
    v_responder := case when v_m.proposed_by = 'client' then 'company' else 'client' end;
    if (v_responder = 'client' and not v_is_client) or (v_responder = 'company' and not v_is_company) then
      raise exception 'It is the other side''s turn to respond';
    end if;
    if p_action = 'accept' then
      if coalesce(p_meeting_link, v_m.meeting_link) is null and v_responder = 'company' then
        raise exception 'Add a meeting link before accepting';
      end if;
      v_to := 'scheduled';
    elsif p_action = 'propose' then
      if p_scheduled_at is null or p_scheduled_at <= now() then raise exception 'Propose a future time'; end if;
      v_to := 'proposed';
    elsif p_action = 'decline' then
      v_to := 'declined';
    else
      raise exception 'Invalid transition: % → %', v_m.status, p_action;
    end if;
    update meetings set
      status = v_to,
      scheduled_at = coalesce(p_scheduled_at, scheduled_at),
      proposed_by = case when v_to = 'proposed' then v_responder else proposed_by end,
      time_zone = coalesce(nullif(p_time_zone, ''), time_zone),
      meeting_link = coalesce(p_meeting_link, meeting_link)
    where id = p_meeting;
  elsif v_m.status = 'scheduled' then
    if p_action = 'cancel' then
      v_to := 'cancelled';
    elsif p_action = 'complete' and v_m.scheduled_at <= now() then
      v_to := 'completed';
    else
      raise exception 'Invalid transition: % → %', v_m.status, p_action;
    end if;
    update meetings set status = v_to where id = p_meeting;
  else
    raise exception 'Invalid transition: % → %', v_m.status, p_action;
  end if;

  insert into meeting_events (meeting_id, actor_id, from_status, to_status, scheduled_at)
  values (p_meeting, v_uid, v_m.status, v_to, coalesce(p_scheduled_at, v_m.scheduled_at));
  if v_is_client then
    perform public.notify_company(v_prop.company_id, 'Meeting ' || v_to, v_proj.title, '/portal/hr/projects/' || v_proj.id);
  else
    perform public.notify_user(v_proj.client_id, 'Meeting ' || v_to, v_proj.title, '/portal/client/projects/' || v_proj.id);
  end if;
  perform public.record_audit('meeting.' || v_to, 'meeting', p_meeting, '{}');
end $$;

-- Client offers the award to one shortlisted company. Only one active award per project (unique index).
create or replace function public.award_project(p_project uuid, p_proposal uuid, p_note text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_proj projects%rowtype;
  v_prop proposals%rowtype;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_proj from projects where id = p_project for update;
  if not found or v_proj.client_id <> v_uid then raise exception 'Project not found'; end if;
  if v_proj.status not in ('published', 'paused') then raise exception 'Invalid transition: % → awarded', v_proj.status; end if;
  if exists (select 1 from project_awards where project_id = p_project and status in ('offered', 'accepted')) then
    raise exception 'This project already has an active award';
  end if;
  select * into v_prop from proposals where id = p_proposal;
  if not found or v_prop.project_id <> p_project then raise exception 'Proposal not found'; end if;
  if v_prop.status <> 'shortlisted' then raise exception 'Only a shortlisted proposal can be awarded'; end if;
  if v_prop.price is null or v_prop.timeline_weeks is null then raise exception 'The proposal is incomplete'; end if;

  insert into project_awards (project_id, proposal_id, company_id, status, agreed_price, currency, agreed_timeline_weeks, offered_by)
  values (p_project, p_proposal, v_prop.company_id, 'offered', v_prop.price, v_prop.currency, v_prop.timeline_weeks, v_uid)
  returning id into v_id;
  update proposals set status = 'awarded' where id = p_proposal;
  update projects set status = 'awarded', awarded_at = now() where id = p_project;
  insert into project_messages (project_id, proposal_id, author_id, kind, body)
  values (p_project, p_proposal, v_uid, 'system', 'Award offered' || coalesce(': ' || nullif(trim(p_note), ''), ''));
  perform public.notify_company(v_prop.company_id, 'Project award offered', v_proj.title, '/portal/hr/projects/' || p_project);
  perform public.record_audit('award.offered', 'project', p_project, jsonb_build_object('proposal', p_proposal));
  return v_id;
end $$;

-- Company owner accepts or declines the award. Acceptance fixes the milestones from the proposal.
create or replace function public.respond_award(p_award uuid, p_accept boolean, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_a project_awards%rowtype;
  v_proj projects%rowtype;
  v_prop proposals%rowtype;
  v_m jsonb;
  v_pos int := 0;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_a from project_awards where id = p_award for update;
  if not found then raise exception 'Award not found'; end if;
  if not public.is_company_owner_of(v_a.company_id) then raise exception 'Only the company owner can accept or decline an award'; end if;
  if v_a.status <> 'offered' then raise exception 'Invalid transition: % → %', v_a.status, case when p_accept then 'accepted' else 'declined' end; end if;
  select * into v_proj from projects where id = v_a.project_id for update;
  select * into v_prop from proposals where id = v_a.proposal_id;

  if p_accept then
    update project_awards set status = 'accepted', responded_at = now(), responded_by = v_uid where id = p_award;
    update projects set status = 'accepted' where id = v_a.project_id;
    update proposals set status = 'awarded' where id = v_a.proposal_id;
    update proposals set status = 'not_selected'
     where project_id = v_a.project_id and id <> v_a.proposal_id and status in ('submitted', 'shortlisted');
    for v_m in select value from jsonb_array_elements(v_prop.milestones) loop
      insert into project_milestones (project_id, award_id, position, title, description, amount, due_date)
      values (v_a.project_id, p_award, v_pos, v_m->>'title', coalesce(v_m->>'description', ''),
              coalesce((v_m->>'amount')::numeric, 0), nullif(v_m->>'due_date', '')::date);
      v_pos := v_pos + 1;
    end loop;
    perform public.notify_user(v_proj.client_id, 'Award accepted', v_proj.title, '/portal/client/projects/' || v_proj.id);
  else
    update project_awards set status = 'declined', responded_at = now(), responded_by = v_uid where id = p_award;
    update proposals set status = 'shortlisted' where id = v_a.proposal_id;
    update projects set status = 'published' where id = v_a.project_id and proposal_deadline > now();
    update projects set status = 'closed' where id = v_a.project_id and status = 'awarded';
    perform public.notify_user(v_proj.client_id, 'Award declined', coalesce(nullif(trim(p_note), ''), v_proj.title),
      '/portal/client/projects/' || v_proj.id);
  end if;
  insert into project_messages (project_id, proposal_id, author_id, kind, body)
  values (v_a.project_id, v_a.proposal_id, v_uid, 'system', case when p_accept then 'Award accepted' else 'Award declined' end);
  perform public.record_audit('award.' || case when p_accept then 'accepted' else 'declined' end, 'project_award', p_award, '{}');
end $$;

-- Client withdraws an offer that has not been accepted yet.
create or replace function public.withdraw_award(p_award uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_a project_awards%rowtype;
  v_proj projects%rowtype;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_a from project_awards where id = p_award for update;
  if not found then raise exception 'Award not found'; end if;
  select * into v_proj from projects where id = v_a.project_id for update;
  if v_proj.client_id <> v_uid then raise exception 'Award not found'; end if;
  if v_a.status <> 'offered' then raise exception 'Only an offer that is not yet accepted can be withdrawn'; end if;
  update project_awards set status = 'withdrawn', responded_at = now(), responded_by = v_uid where id = p_award;
  update proposals set status = 'shortlisted' where id = v_a.proposal_id;
  update projects set status = case when proposal_deadline > now() then 'published' else 'closed' end where id = v_a.project_id;
  perform public.notify_company(v_a.company_id, 'Award withdrawn', v_proj.title, '/portal/hr/projects/' || v_proj.id);
  perform public.record_audit('award.withdrawn', 'project_award', p_award, '{}');
end $$;

-- Company owner starts work on an accepted award.
create or replace function public.start_project_work(p_project uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_proj projects%rowtype;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_proj from projects where id = p_project for update;
  if not found or not public.is_accepted_award_member(p_project) then raise exception 'Project not found'; end if;
  if not exists (
    select 1 from project_awards a where a.project_id = p_project and a.status = 'accepted' and public.is_company_owner_of(a.company_id)
  ) then raise exception 'Only the company owner can start the project'; end if;
  if v_proj.status <> 'accepted' then raise exception 'Invalid transition: % → in_progress', v_proj.status; end if;
  update projects set status = 'in_progress' where id = p_project;
  perform public.notify_user(v_proj.client_id, 'Work started', v_proj.title, '/portal/client/projects/' || p_project);
  perform public.record_audit('project.started', 'project', p_project, '{}');
end $$;

-- Progress update posted by the awarded company.
create or replace function public.add_project_update(p_project uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_proj projects%rowtype;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_proj from projects where id = p_project;
  if not found or not public.is_accepted_award_member(p_project) then raise exception 'Project not found'; end if;
  if v_proj.status not in ('in_progress', 'in_review') then raise exception 'Updates can be posted once work is in progress'; end if;
  insert into project_updates (project_id, author_id, body) values (p_project, v_uid, trim(p_body)) returning id into v_id;
  perform public.notify_user(v_proj.client_id, 'Project update', v_proj.title, '/portal/client/projects/' || p_project);
  return v_id;
end $$;

-- Posts a message in the conversation for one proposal. Client and that proposal's company only.
create or replace function public.post_project_message(p_proposal uuid, p_body text)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_prop proposals%rowtype;
  v_proj projects%rowtype;
  v_id bigint;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_prop from proposals where id = p_proposal;
  if not found or v_prop.status = 'draft' or not public.proposal_visible(p_proposal) then raise exception 'Proposal not found'; end if;
  select * into v_proj from projects where id = v_prop.project_id;
  insert into project_messages (project_id, proposal_id, author_id, kind, body)
  values (v_prop.project_id, p_proposal, v_uid, 'message', trim(p_body)) returning id into v_id;
  if v_proj.client_id = v_uid then
    perform public.notify_company(v_prop.company_id, 'New message', v_proj.title, '/portal/hr/projects/' || v_proj.id);
  else
    perform public.notify_user(v_proj.client_id, 'New message', v_proj.title, '/portal/client/projects/' || v_proj.id);
  end if;
  return v_id;
end $$;

-- Company submits a milestone for approval.
create or replace function public.submit_milestone(p_milestone uuid, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_m project_milestones%rowtype;
  v_proj projects%rowtype;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_m from project_milestones where id = p_milestone for update;
  if not found or not public.is_accepted_award_member(v_m.project_id) then raise exception 'Milestone not found'; end if;
  if v_m.status not in ('pending', 'rejected') then raise exception 'Invalid transition: % → submitted', v_m.status; end if;
  select * into v_proj from projects where id = v_m.project_id for update;
  if v_proj.status not in ('in_progress', 'in_review') then raise exception 'Milestones can be submitted once work is in progress'; end if;
  update project_milestones set status = 'submitted', submission_note = coalesce(trim(p_note), ''), submitted_at = now()
   where id = p_milestone;
  update projects set status = 'in_review' where id = v_m.project_id;
  perform public.notify_user(v_proj.client_id, 'Milestone submitted', v_m.title, '/portal/client/projects/' || v_proj.id);
  perform public.record_audit('milestone.submitted', 'project_milestone', p_milestone, '{}');
end $$;

-- Client approves or rejects a submitted milestone. A rejection needs a reason.
create or replace function public.review_milestone(p_milestone uuid, p_approve boolean, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_m project_milestones%rowtype;
  v_proj projects%rowtype;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_m from project_milestones where id = p_milestone for update;
  if not found then raise exception 'Milestone not found'; end if;
  select * into v_proj from projects where id = v_m.project_id for update;
  if v_proj.client_id <> v_uid then raise exception 'Milestone not found'; end if;
  if v_m.status <> 'submitted' then raise exception 'Invalid transition: % → %', v_m.status, case when p_approve then 'approved' else 'rejected' end; end if;
  if not p_approve and v_note is null then raise exception 'Explain what needs to change'; end if;

  update project_milestones set
    status = case when p_approve then 'approved' else 'rejected' end,
    reviewed_by = v_uid, reviewed_at = now(), review_note = coalesce(v_note, '')
  where id = p_milestone;
  if not exists (select 1 from project_milestones where project_id = v_m.project_id and status = 'submitted') then
    update projects set status = 'in_progress' where id = v_m.project_id and status = 'in_review';
  end if;
  perform public.notify_company(
    (select a.company_id from project_awards a where a.id = v_m.award_id),
    case when p_approve then 'Milestone approved' else 'Milestone needs changes' end, v_m.title,
    '/portal/hr/projects/' || v_m.project_id);
  perform public.record_audit('milestone.' || case when p_approve then 'approved' else 'rejected' end, 'project_milestone', p_milestone, '{}');
end $$;

-- Change requests: the client asks, the company decides (and the reverse).
create or replace function public.request_project_change(p_project uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_proj projects%rowtype;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_proj from projects where id = p_project;
  if not found then raise exception 'Project not found'; end if;
  if v_proj.status not in ('accepted', 'in_progress', 'in_review') then raise exception 'Change requests need an active project'; end if;
  if not (v_proj.client_id = v_uid or public.is_accepted_award_member(p_project)) then raise exception 'Project not found'; end if;
  insert into project_change_requests (project_id, requested_by, body) values (p_project, v_uid, trim(p_body))
  returning id into v_id;
  if v_proj.client_id = v_uid then
    perform public.notify_company((select a.company_id from project_awards a where a.project_id = p_project and a.status = 'accepted'),
      'Change requested', v_proj.title, '/portal/hr/projects/' || p_project);
  else
    perform public.notify_user(v_proj.client_id, 'Change requested', v_proj.title, '/portal/client/projects/' || p_project);
  end if;
  return v_id;
end $$;

create or replace function public.decide_change_request(p_change uuid, p_accept boolean, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_cr project_change_requests%rowtype;
  v_proj projects%rowtype;
  v_requester_is_client boolean;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_cr from project_change_requests where id = p_change for update;
  if not found then raise exception 'Change request not found'; end if;
  select * into v_proj from projects where id = v_cr.project_id;
  v_requester_is_client := v_proj.client_id = v_cr.requested_by;
  -- The other side decides.
  if v_requester_is_client and not public.is_accepted_award_member(v_cr.project_id) then raise exception 'Change request not found'; end if;
  if not v_requester_is_client and v_proj.client_id <> v_uid then raise exception 'Change request not found'; end if;
  if v_cr.status <> 'open' then raise exception 'This request has already been decided'; end if;

  update project_change_requests set
    status = case when p_accept then 'accepted' else 'rejected' end,
    decided_by = v_uid, decided_at = now(), decision_note = coalesce(trim(p_note), '')
  where id = p_change;
  perform public.record_audit('change.' || case when p_accept then 'accepted' else 'rejected' end, 'project_change_request', p_change, '{}');
end $$;

-- Client confirms completion once every milestone is approved.
create or replace function public.complete_project(p_project uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_proj projects%rowtype;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_proj from projects where id = p_project for update;
  if not found or v_proj.client_id <> v_uid then raise exception 'Project not found'; end if;
  if v_proj.status not in ('in_progress', 'in_review') then raise exception 'Invalid transition: % → completed', v_proj.status; end if;
  if exists (select 1 from project_milestones where project_id = p_project and status <> 'approved') then
    raise exception 'Every milestone must be approved before the project can be completed';
  end if;
  update projects set status = 'completed', completed_at = now() where id = p_project;
  perform public.notify_company((select a.company_id from project_awards a where a.project_id = p_project and a.status = 'accepted'),
    'Project completed', v_proj.title, '/portal/hr/projects/' || p_project);
  perform public.record_audit('project.completed', 'project', p_project, '{}');
end $$;

-- Either participant opens a project dispute. Admin resolves it.
create or replace function public.raise_project_dispute(p_project uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_proj projects%rowtype;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_proj from projects where id = p_project for update;
  if not found then raise exception 'Project not found'; end if;
  if not (v_proj.client_id = v_uid or public.is_accepted_award_member(p_project)) then raise exception 'Project not found'; end if;
  if v_proj.status not in ('awarded', 'accepted', 'in_progress', 'in_review') then raise exception 'Disputes can be raised only during an award'; end if;
  update projects set status = 'disputed' where id = p_project;
  insert into disputes (subject_type, subject_id, opened_by, reason, prior_status)
  values ('project', p_project, v_uid, trim(p_reason), v_proj.status) returning id into v_id;
  perform public.notify_company((select a.company_id from project_awards a where a.project_id = p_project and a.status in ('offered', 'accepted')),
    'Project disputed', v_proj.title, '/portal/hr/projects/' || p_project);
  perform public.notify_user(v_proj.client_id, 'Project disputed', v_proj.title, '/portal/client/projects/' || p_project);
  perform public.record_audit('project.disputed', 'project', p_project, '{}');
  return v_id;
end $$;

-- Verified feedback after completion: the client rates the company, the awarded company rates the client.
create or replace function public.submit_project_review(p_project uuid, p_scores jsonb, p_overall int, p_comment text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_proj projects%rowtype;
  v_award project_awards%rowtype;
  v_side text;
  v_keys text[];
  v_key text;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_proj from projects where id = p_project;
  if not found or v_proj.status <> 'completed' then raise exception 'Reviews open after the project is completed'; end if;
  select * into v_award from project_awards where project_id = p_project and status = 'accepted';

  if v_proj.client_id = v_uid then
    v_side := 'client'; v_keys := array['quality', 'communication', 'technical', 'timeliness', 'professionalism'];
  elsif public.is_accepted_award_member(p_project) then
    v_side := 'company'; v_keys := array['clarity', 'communication', 'cooperation', 'payment_reliability'];
  else
    raise exception 'Only participants of this project can review it';
  end if;

  if p_overall is null or p_overall not between 1 and 5 then raise exception 'Overall rating must be between 1 and 5'; end if;
  if jsonb_typeof(p_scores) <> 'object' then raise exception 'Scores must be an object'; end if;
  foreach v_key in array v_keys loop
    if not (p_scores ? v_key) or jsonb_typeof(p_scores->v_key) <> 'number'
       or (p_scores->>v_key)::numeric not between 1 and 5 then
      raise exception 'Every rating must be a number from 1 to 5 (missing or invalid: %)', v_key;
    end if;
  end loop;

  insert into project_reviews (project_id, reviewer_id, reviewer_side, reviewed_company_id, reviewed_profile_id,
    scores, overall, comment)
  values (p_project, v_uid, v_side,
          case when v_side = 'client' then v_award.company_id else null end,
          case when v_side = 'company' then v_proj.client_id else null end,
          (select jsonb_object_agg(k, p_scores->k) from unnest(v_keys) k), p_overall, coalesce(trim(p_comment), ''))
  returning id into v_id;

  perform public.notify_user(
    case when v_side = 'client' then (select m.user_id from company_members m where m.company_id = v_award.company_id and m.role = 'owner' limit 1)
         else v_proj.client_id end,
    'New project review', v_proj.title, '/portal/client/projects/' || p_project);
  perform public.record_audit('review.submitted', 'project', p_project, jsonb_build_object('side', v_side));
  return v_id;
end $$;

-- ===========================================================================
-- MODULE 3: ADMIN
-- ===========================================================================

create or replace function public.admin_set_recruiter_verification(p_user uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not public.is_admin() then raise exception 'Only platform admins can verify recruiters'; end if;
  if p_status not in ('verified', 'rejected', 'pending') then raise exception 'Invalid verification status: %', p_status; end if;
  update freelance_profiles set verification = p_status where user_id = p_user;
  if not found then raise exception 'Recruiter not found'; end if;
  perform public.notify_user(p_user, 'Verification updated', 'Your recruiter account is now ' || p_status, '/portal/recruiter/profile');
  perform public.record_audit('recruiter.verification.' || p_status, 'profile', p_user, '{}');
end $$;

create or replace function public.admin_moderate_review(p_review uuid, p_visibility text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not public.is_admin() then raise exception 'Only platform admins can moderate reviews'; end if;
  if p_visibility not in ('published', 'hidden') then raise exception 'Invalid visibility: %', p_visibility; end if;
  update project_reviews set moderation = p_visibility where id = p_review;
  if not found then raise exception 'Review not found'; end if;
  perform public.record_audit('review.' || p_visibility, 'project_review', p_review, '{}');
end $$;

-- Resolves a dispute. outcome 'restore' returns the subject to its status before the dispute.
-- For bonuses, outcome 'void' voids the bonus. For projects, outcome 'cancel' cancels the project.
create or replace function public.admin_resolve_dispute(p_dispute uuid, p_outcome text, p_resolution text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_d disputes%rowtype;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if not public.is_admin() then raise exception 'Only platform admins can resolve disputes'; end if;
  select * into v_d from disputes where id = p_dispute for update;
  if not found or v_d.status <> 'open' then raise exception 'Dispute is not open'; end if;

  if v_d.subject_type = 'bonus' then
    if p_outcome = 'restore' then
      update recruiter_bonus_records set status = v_d.prior_status where id = v_d.subject_id;
    elsif p_outcome = 'void' then
      update recruiter_bonus_records set status = 'void' where id = v_d.subject_id;
    else
      raise exception 'Invalid outcome for a bonus dispute: %', p_outcome;
    end if;
    insert into recruiter_bonus_events (bonus_id, actor_id, from_status, to_status, note)
    values (v_d.subject_id, v_uid, 'disputed', case when p_outcome = 'void' then 'void' else v_d.prior_status end, p_resolution);
  else
    if p_outcome = 'restore' then
      update projects set status = v_d.prior_status where id = v_d.subject_id;
    elsif p_outcome = 'cancel' then
      update projects set status = 'cancelled' where id = v_d.subject_id;
      update project_awards set status = 'withdrawn', responded_at = now(), responded_by = v_uid
       where project_id = v_d.subject_id and status in ('offered', 'accepted');
    else
      raise exception 'Invalid outcome for a project dispute: %', p_outcome;
    end if;
  end if;

  update disputes set status = 'resolved', resolution = p_resolution, resolved_by = v_uid, resolved_at = now()
   where id = p_dispute;
  perform public.record_audit('dispute.resolved', v_d.subject_type, v_d.subject_id, jsonb_build_object('outcome', p_outcome));
end $$;

-- Platform-wide counts. Every figure is a live query; nothing is hard-coded.
create or replace function public.admin_marketplace_metrics()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not public.is_admin() then raise exception 'Only platform admins can view these metrics'; end if;
  return jsonb_build_object(
    'registered_recruiters', (select count(*) from freelance_profiles),
    'verified_recruiters', (select count(*) from freelance_profiles where verification = 'verified'),
    'candidates', (select count(*) from candidate_profiles),
    'companies', (select count(*) from companies),
    'active_requirements', (select count(*) from hiring_requirements where status = 'published'),
    'successful_placements', (select count(*) from recruiter_submissions where stage = 'joined'),
    'project_listings', (select count(*) from projects where status <> 'draft'),
    'total_proposals', (select count(*) from proposals where status <> 'draft'),
    'awarded_projects', (select count(*) from projects where status in ('awarded', 'accepted', 'in_progress', 'in_review', 'completed')),
    'completed_projects', (select count(*) from projects where status = 'completed'),
    'project_value_inr_equivalent_sum', (select coalesce(sum(a.agreed_price), 0) from project_awards a where a.status = 'accepted'),
    'pending_recruiter_bonuses', (select count(*) from recruiter_bonus_records where status in ('pending', 'eligible', 'approved')),
    'pending_recruiter_bonus_amount', (select coalesce(sum(amount_inr), 0) from recruiter_bonus_records where status in ('pending', 'eligible', 'approved')),
    'confirmed_recruiter_payouts', (select count(*) from recruiter_bonus_records where status = 'paid'),
    'confirmed_recruiter_payout_amount', (select coalesce(sum(amount_inr), 0) from recruiter_bonus_records where status = 'paid'),
    'open_disputes', (select count(*) from disputes where status = 'open')
  );
end $$;

-- ===========================================================================
-- Grants: client RPCs for authenticated; the consent responder also for anonymous callers (token-based).
-- ===========================================================================
-- New functions default to PUBLIC execute. Remove that; the browser role gets only what it needs.
revoke execute on all functions in schema public from public, anon;
-- Internal audit writer is only called from SECURITY DEFINER functions.
revoke execute on function public.record_audit(text, text, uuid, jsonb) from authenticated;
-- Helpers used by row-level policies must stay callable by signed-in users.
grant execute on function
  public.is_verified_freelance(), public.is_project_owner(uuid), public.is_bidding_member(uuid),
  public.is_shortlisted_member(uuid), public.is_award_member(uuid), public.is_accepted_award_member(uuid),
  public.can_view_project(uuid), public.proposal_company(uuid), public.proposal_project(uuid),
  public.proposal_visible(uuid), public.recruiter_submission_company(uuid), public.recruiter_submission_visible(uuid),
  public.requirement_company(uuid), public.bonus_visible(uuid), public.is_company_recruiter_of_requirement(uuid),
  public.caller_company(), public.is_company_owner_of(uuid)
to authenticated;

grant execute on function
  public.set_requirement_status(uuid, text),
  public.request_candidate_consent(uuid),
  public.submit_candidate(uuid, uuid, text, boolean),
  public.move_recruiter_submission(uuid, text, text, numeric),
  public.refresh_due_bonuses(),
  public.confirm_bonus(uuid, text, text),
  public.raise_bonus_dispute(uuid, text),
  public.rate_recruiter(uuid, int, text),
  public.save_project(uuid, jsonb),
  public.project_transition(uuid, text, text),
  public.register_project_attachment(uuid, text, text, text, text, bigint, boolean),
  public.express_interest(uuid),
  public.save_proposal(uuid, jsonb, boolean),
  public.withdraw_proposal(uuid, text),
  public.client_review_proposal(uuid, text, text),
  public.list_project_proposals(uuid, jsonb, text, int, int),
  public.propose_meeting(uuid, timestamptz, text, text, text),
  public.respond_meeting(uuid, text, timestamptz, text, text),
  public.award_project(uuid, uuid, text),
  public.respond_award(uuid, boolean, text),
  public.withdraw_award(uuid),
  public.start_project_work(uuid),
  public.add_project_update(uuid, text),
  public.post_project_message(uuid, text),
  public.submit_milestone(uuid, text),
  public.review_milestone(uuid, boolean, text),
  public.request_project_change(uuid, text),
  public.decide_change_request(uuid, boolean, text),
  public.complete_project(uuid),
  public.raise_project_dispute(uuid, text),
  public.submit_project_review(uuid, jsonb, int, text),
  public.admin_set_recruiter_verification(uuid, text),
  public.admin_moderate_review(uuid, text),
  public.admin_resolve_dispute(uuid, text, text),
  public.admin_marketplace_metrics()
to authenticated;

grant execute on function public.respond_candidate_consent(text, boolean) to anon, authenticated;
