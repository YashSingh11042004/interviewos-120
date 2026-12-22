-- Triggers, match score, notifications and the RPC surface. Contract: docs/hiring-platform.md sections 5-9.

-- ---------------------------------------------------------------------------
-- Signup: profile row, plus company/membership or candidate row, from auth metadata.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_role text := coalesce(new.raw_user_meta_data->>'role', 'candidate');
  v_name text := nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', '')), '');
  v_invite text := nullif(lower(trim(coalesce(new.raw_user_meta_data->>'invite_code', ''))), '');
  v_company_name text := trim(coalesce(new.raw_user_meta_data->>'company_name', ''));
  v_company uuid;
begin
  -- 'admin' is never self-assignable; anything unknown becomes a candidate.
  if v_role not in ('hr', 'candidate') then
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
  else
    insert into candidate_profiles (user_id) values (new.id);
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Generic triggers.
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger touch_profiles before update on public.profiles for each row execute function public.touch_updated_at();
create trigger touch_companies before update on public.companies for each row execute function public.touch_updated_at();
create trigger touch_candidate_profiles before update on public.candidate_profiles for each row execute function public.touch_updated_at();
create trigger touch_job_openings before update on public.job_openings for each row execute function public.touch_updated_at();
create trigger touch_onboarding_templates before update on public.onboarding_templates for each row execute function public.touch_updated_at();
create trigger touch_submissions before update on public.submissions for each row execute function public.touch_updated_at();
create trigger touch_interviews before update on public.interviews for each row execute function public.touch_updated_at();
create trigger touch_incentives before update on public.incentives for each row execute function public.touch_updated_at();
create trigger touch_onboarding_cases before update on public.onboarding_cases for each row execute function public.touch_updated_at();

-- Skills are lower-cased, trimmed, de-duplicated and sorted so match scoring is stable.
create or replace function public.candidate_profiles_normalize() returns trigger
language plpgsql set search_path = public as $$
begin
  new.skills := array(
    select distinct lower(trim(s)) from unnest(new.skills) s where trim(s) <> '' order by 1
  );
  return new;
end $$;

create trigger candidate_profiles_normalize before insert or update on public.candidate_profiles
  for each row execute function public.candidate_profiles_normalize();

-- ---------------------------------------------------------------------------
-- Pure helpers.
-- ---------------------------------------------------------------------------

-- Share of opening skills the candidate has. Null when the opening lists no skills.
create or replace function public.skill_match_pct(candidate text[], opening text[]) returns int
language sql immutable set search_path = public as $$
  with o as (select distinct lower(trim(s)) as s from unnest(opening) s where trim(s) <> ''),
       c as (select distinct lower(trim(s)) as s from unnest(candidate) s)
  select case when (select count(*) from o) = 0 then null
              else round(100.0 * (select count(*) from o join c using (s)) / (select count(*) from o))::int
         end;
$$;

-- Which actor may perform a stage transition: 'recruiter', 'candidate', 'either', or null if not allowed.
-- Mirrors the table in section 5; SQL is authoritative.
create or replace function public.allowed_transition_actor(p_from text, p_to text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_from = 'submitted' and p_to = 'withdrawn' then 'either'
    when p_from = 'submitted' and p_to in ('screening', 'rejected') then 'recruiter'
    when p_from = 'screening' and p_to in ('interview', 'rejected') then 'recruiter'
    when p_from = 'screening' and p_to = 'withdrawn' then 'candidate'
    when p_from = 'interview' and p_to in ('selected', 'rejected') then 'recruiter'
    when p_from = 'interview' and p_to = 'withdrawn' then 'candidate'
    when p_from = 'selected' and p_to in ('joined', 'rejected') then 'recruiter'
    when p_from = 'selected' and p_to = 'withdrawn' then 'candidate'
  end;
$$;

-- ---------------------------------------------------------------------------
-- Notifications. Internal only: not granted to clients (see grants at the end).
-- ---------------------------------------------------------------------------
create or replace function public.notify_user(p_user uuid, p_title text, p_body text, p_link text) returns void
language sql security definer set search_path = public as $$
  insert into notifications (user_id, title, body, link) values (p_user, p_title, coalesce(p_body, ''), p_link);
$$;

create or replace function public.notify_company(p_company uuid, p_title text, p_body text, p_link text) returns void
language sql security definer set search_path = public as $$
  insert into notifications (user_id, title, body, link)
  select m.user_id, p_title, coalesce(p_body, ''), p_link from company_members m where m.company_id = p_company;
$$;

-- ---------------------------------------------------------------------------
-- Applications and nominations.
-- ---------------------------------------------------------------------------
create or replace function public.apply_to_opening(p_opening uuid, p_note text default '') returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_opening job_openings%rowtype;
  v_skills text[];
  v_note text := coalesce(trim(p_note), '');
  v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if not public.has_role('candidate') then raise exception 'Only candidates can apply to openings'; end if;

  select * into v_opening from job_openings where id = p_opening;
  if not found or v_opening.status <> 'open' or not public.company_is_verified(v_opening.company_id) then
    raise exception 'This opening is not accepting applications';
  end if;

  select cp.skills into v_skills from candidate_profiles cp where cp.user_id = v_uid;
  begin
    insert into submissions (opening_id, candidate_id, source, note, match_score, created_by)
    values (p_opening, v_uid, 'applied', v_note, public.skill_match_pct(v_skills, v_opening.skills), v_uid)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'already submitted to this opening';
  end;

  insert into submission_events (submission_id, actor_id, kind, body)
  values (v_id, v_uid, 'created', nullif(v_note, ''));
  perform public.notify_company(v_opening.company_id, 'New application', v_opening.title,
    '/portal/hr/openings/' || p_opening);
  return v_id;
end $$;

-- Recruiter nominates a discoverable candidate. The nomination note is HR-internal: it goes into a
-- 'note' event, not into submissions.note (which candidates can read).
create or replace function public.nominate_candidate(p_opening uuid, p_candidate uuid, p_note text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_opening job_openings%rowtype;
  v_discoverable boolean;
  v_skills text[];
  v_note text := coalesce(trim(p_note), '');
  v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  select * into v_opening from job_openings where id = p_opening;
  if not found then raise exception 'Opening not found'; end if;
  if not public.is_company_member(v_opening.company_id) then
    raise exception 'Only recruiters of this company can nominate candidates';
  end if;
  if v_opening.status <> 'open' then
    raise exception 'Candidates can only be nominated for open openings';
  end if;

  select cp.discoverable, cp.skills into v_discoverable, v_skills
  from candidate_profiles cp where cp.user_id = p_candidate;
  if not coalesce(v_discoverable, false) then
    raise exception 'Candidate is not open to discovery';
  end if;

  begin
    insert into submissions (opening_id, candidate_id, source, referrer_id, note, match_score, created_by)
    values (p_opening, p_candidate, 'nominated', v_uid, '', public.skill_match_pct(v_skills, v_opening.skills), v_uid)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'already submitted to this opening';
  end;

  insert into submission_events (submission_id, actor_id, kind) values (v_id, v_uid, 'created');
  if v_note <> '' then
    insert into submission_events (submission_id, actor_id, kind, body) values (v_id, v_uid, 'note', v_note);
  end if;
  perform public.notify_user(p_candidate, 'You were nominated', v_opening.title, '/portal/candidate/applications');
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Pipeline. move_submission is the only way to change a stage.
-- ---------------------------------------------------------------------------
create or replace function public.move_submission(p_submission uuid, p_to_stage text, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_sub record;
  v_need text;
  v_is_candidate boolean;
  v_is_member boolean;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_template uuid;
  v_case uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  select s.id, s.stage, s.candidate_id, s.referrer_id, o.company_id, o.title, o.referral_bonus_inr,
         c.name as company_name
    into v_sub
    from submissions s
    join job_openings o on o.id = s.opening_id
    join companies c on c.id = o.company_id
   where s.id = p_submission
   for update of s;
  if not found then raise exception 'Submission not found'; end if;

  v_is_candidate := v_sub.candidate_id = v_uid;
  v_is_member := public.is_company_member(v_sub.company_id);
  if not v_is_candidate and not v_is_member then
    raise exception 'Not allowed to move this submission';
  end if;

  v_need := public.allowed_transition_actor(v_sub.stage, p_to_stage);
  if v_need is null then
    raise exception 'Invalid transition: % → %', v_sub.stage, p_to_stage;
  end if;
  if v_need = 'recruiter' and not v_is_member then
    raise exception 'Only recruiters can move this submission from % to %', v_sub.stage, p_to_stage;
  end if;
  if v_need = 'candidate' and not v_is_candidate then
    raise exception 'Only the candidate can move this submission from % to %', v_sub.stage, p_to_stage;
  end if;

  update submissions set stage = p_to_stage, stage_changed_at = now() where id = p_submission;
  insert into submission_events (submission_id, actor_id, kind, from_stage, to_stage, body)
  values (p_submission, v_uid, 'stage', v_sub.stage, p_to_stage, v_note);

  if p_to_stage = 'selected' then
    select t.id into v_template from onboarding_templates t
     where t.company_id = v_sub.company_id and t.is_default;

    insert into onboarding_cases (submission_id, company_id, candidate_id, template_id, status)
    values (p_submission, v_sub.company_id, v_sub.candidate_id, v_template, 'active')
    returning id into v_case;

    -- due_on is computed from the template's due_days relative to today.
    insert into onboarding_items (case_id, position, kind, title, description, required, due_on, fields)
    select v_case, i.position, i.kind, i.title, i.description, i.required,
           case when i.due_days is null then null else current_date + i.due_days end,
           i.fields
      from onboarding_template_items i
     where i.template_id = v_template
     order by i.position;

    -- Zero items means nothing to do: the case is complete right away.
    update onboarding_cases set status = 'completed', completed_at = now()
     where id = v_case and not exists (select 1 from onboarding_items where case_id = v_case);

    if v_sub.referrer_id is not null and v_sub.referral_bonus_inr > 0 then
      insert into incentives (submission_id, referrer_id, company_id, amount_inr, status)
      values (p_submission, v_sub.referrer_id, v_sub.company_id, v_sub.referral_bonus_inr, 'pending');
    end if;

    perform public.notify_user(v_sub.candidate_id, 'You have been selected',
      v_sub.title || ' at ' || v_sub.company_name, '/portal/candidate/onboarding');
    if v_sub.referrer_id is not null then
      perform public.notify_user(v_sub.referrer_id, 'Your nominee was selected',
        v_sub.title, '/portal/hr/incentives');
    end if;

  elsif p_to_stage = 'joined' then
    if not exists (select 1 from onboarding_cases where submission_id = p_submission and status = 'completed') then
      raise exception 'Onboarding must be completed before the candidate can join';
    end if;
    update incentives set status = 'payable' where submission_id = p_submission and status = 'pending';

    perform public.notify_user(v_sub.candidate_id, 'Welcome aboard',
      v_sub.title || ' at ' || v_sub.company_name, '/portal/candidate/applications');
    if v_sub.referrer_id is not null then
      perform public.notify_user(v_sub.referrer_id, 'Your nominee joined', v_sub.title, '/portal/hr/incentives');
    end if;

  elsif p_to_stage in ('rejected', 'withdrawn') then
    update incentives set status = 'void' where submission_id = p_submission and status in ('pending', 'payable');
    update onboarding_cases set status = 'cancelled' where submission_id = p_submission and status = 'active';

    -- Notify the other side of the actor.
    if v_is_candidate then
      perform public.notify_company(v_sub.company_id, 'Candidate withdrew', v_sub.title, '/portal/hr/openings');
    else
      perform public.notify_user(v_sub.candidate_id, 'Application ' || p_to_stage,
        v_sub.title || ' at ' || v_sub.company_name, '/portal/candidate/applications');
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Onboarding.
-- ---------------------------------------------------------------------------
create or replace function public.submit_onboarding_item(p_item uuid, p_response jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_item record;
  v_field jsonb;
  v_resp jsonb := coalesce(p_response, '{}'::jsonb);
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  select i.id, i.case_id, i.kind, i.title, i.fields, i.status,
         c.candidate_id, c.company_id, c.status as case_status
    into v_item
    from onboarding_items i
    join onboarding_cases c on c.id = i.case_id
   where i.id = p_item
   for update of i;
  if not found then raise exception 'Onboarding item not found'; end if;
  if v_item.candidate_id <> v_uid then raise exception 'Not allowed to submit this onboarding item'; end if;
  if v_item.case_status = 'cancelled' then raise exception 'This onboarding case has been cancelled'; end if;
  if v_item.status not in ('pending', 'rejected') then
    raise exception 'This item is already submitted or approved';
  end if;
  if jsonb_typeof(v_resp) <> 'object' then raise exception 'Response must be a JSON object'; end if;

  if v_item.kind = 'form' then
    for v_field in select value from jsonb_array_elements(v_item.fields) loop
      if coalesce((v_field->>'required')::boolean, false) then
        if v_field->>'type' = 'checkbox' then
          if v_resp -> (v_field->>'key') is distinct from 'true'::jsonb then
            raise exception 'Please confirm: %', v_field->>'label';
          end if;
        elsif nullif(trim(v_resp ->> (v_field->>'key')), '') is null then
          raise exception 'Missing required field: %', v_field->>'label';
        end if;
      end if;
    end loop;
  elsif v_item.kind = 'document' then
    if coalesce(v_resp->>'url', '') !~* '^https?://\S+$' then
      raise exception 'Document must include an http(s) URL';
    end if;
  elsif v_item.kind = 'acknowledgement' then
    if v_resp -> 'acknowledged' is distinct from 'true'::jsonb then
      raise exception 'Please acknowledge this item to continue';
    end if;
  end if;

  update onboarding_items
     set status = 'submitted', response = v_resp, submitted_at = now(),
         reviewed_by = null, reviewed_at = null, review_note = null
   where id = p_item;
  perform public.notify_company(v_item.company_id, 'Onboarding item submitted', v_item.title,
    '/portal/hr/onboarding/cases/' || v_item.case_id);
end $$;

create or replace function public.review_onboarding_item(p_item uuid, p_approve boolean, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_item record;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  select i.id, i.case_id, i.title, i.status, c.company_id, c.candidate_id, c.status as case_status
    into v_item
    from onboarding_items i
    join onboarding_cases c on c.id = i.case_id
   where i.id = p_item
   for update of i;
  if not found then raise exception 'Onboarding item not found'; end if;
  if not public.is_company_member(v_item.company_id) then
    raise exception 'Only recruiters of this company can review onboarding items';
  end if;
  if v_item.case_status = 'cancelled' then raise exception 'This onboarding case has been cancelled'; end if;
  if v_item.status <> 'submitted' then raise exception 'Only submitted items can be reviewed'; end if;
  if not coalesce(p_approve, false) and v_note is null then
    raise exception 'A note is required when rejecting an item';
  end if;

  update onboarding_items
     set status = case when coalesce(p_approve, false) then 'approved' else 'rejected' end,
         reviewed_by = v_uid, reviewed_at = now(), review_note = v_note
   where id = p_item;

  perform public.notify_user(v_item.candidate_id,
    case when coalesce(p_approve, false) then 'Onboarding item approved' else 'Onboarding item needs changes' end,
    v_item.title, '/portal/candidate/onboarding');

  if coalesce(p_approve, false) and v_item.case_status = 'active'
     and not exists (select 1 from onboarding_items
                      where case_id = v_item.case_id and required and status <> 'approved') then
    update onboarding_cases set status = 'completed', completed_at = now() where id = v_item.case_id;
    perform public.notify_company(v_item.company_id, 'Onboarding completed',
      'All required onboarding items are approved', '/portal/hr/onboarding/cases/' || v_item.case_id);
  end if;
end $$;

-- Owner-only ledger changes: payable -> approved -> paid (needs reference); pending|payable|approved -> void.
create or replace function public.set_incentive_status(p_incentive uuid, p_status text, p_reference text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_inc incentives%rowtype;
  v_ref text := nullif(trim(coalesce(p_reference, '')), '');
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  select * into v_inc from incentives where id = p_incentive for update;
  if not found then raise exception 'Incentive not found'; end if;
  if not public.is_company_owner(v_inc.company_id) then
    raise exception 'Only the company owner can change incentive status';
  end if;

  if v_inc.status = 'payable' and p_status = 'approved' then
    update incentives set status = 'approved', approved_by = v_uid, approved_at = now() where id = p_incentive;
  elsif v_inc.status = 'approved' and p_status = 'paid' then
    if v_ref is null then raise exception 'A payment reference is required to mark an incentive as paid'; end if;
    update incentives set status = 'paid', payment_reference = v_ref, paid_at = now() where id = p_incentive;
  elsif p_status = 'void' and v_inc.status in ('pending', 'payable', 'approved') then
    update incentives set status = 'void' where id = p_incentive;
  else
    raise exception 'Invalid transition: % → %', v_inc.status, p_status;
  end if;

  perform public.notify_user(v_inc.referrer_id, 'Referral bonus ' || p_status,
    'Your referral bonus is now ' || p_status, '/portal/hr/incentives');
end $$;

-- Upserts a template and replaces its items in one transaction.
-- Default behaviour: setting is_default = true clears the flag on the company's other templates.
create or replace function public.save_onboarding_template(p_template uuid, p_name text, p_is_default boolean, p_items jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_company uuid;
  v_id uuid := p_template;
  v_name text := trim(coalesce(p_name, ''));
  v_item jsonb;
  v_field jsonb;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  if p_template is null then
    select m.company_id into v_company from company_members m where m.user_id = v_uid;
    if v_company is null then raise exception 'Only recruiters can manage onboarding templates'; end if;
  else
    v_company := public.template_company(p_template);
    if v_company is null then raise exception 'Template not found'; end if;
    if not public.is_company_member(v_company) then raise exception 'Not allowed to edit this template'; end if;
  end if;

  if char_length(v_name) not between 2 and 120 then
    raise exception 'Template name must be 2-120 characters';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Template items must be an array';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object' then raise exception 'Each template item must be an object'; end if;
    if coalesce(v_item->>'kind', '') not in ('form', 'document', 'acknowledgement', 'task') then
      raise exception 'Invalid item kind: %', v_item->>'kind';
    end if;
    if nullif(trim(coalesce(v_item->>'title', '')), '') is null then
      raise exception 'Every template item needs a title';
    end if;
    if jsonb_typeof(coalesce(v_item->'fields', '[]'::jsonb)) <> 'array' then
      raise exception 'Item fields must be an array';
    end if;
    for v_field in select value from jsonb_array_elements(coalesce(v_item->'fields', '[]'::jsonb)) loop
      if jsonb_typeof(v_field) <> 'object'
         or nullif(v_field->>'key', '') is null or nullif(v_field->>'label', '') is null then
        raise exception 'Each form field needs a key and a label';
      end if;
      if coalesce(v_field->>'type', '') not in ('text', 'textarea', 'number', 'date', 'select', 'checkbox', 'url') then
        raise exception 'Invalid field type: %', v_field->>'type';
      end if;
    end loop;
  end loop;

  if p_template is null then
    insert into onboarding_templates (company_id, name, is_default) values (v_company, v_name, false)
    returning id into v_id;
  else
    update onboarding_templates set name = v_name where id = v_id;
  end if;

  -- Clear the other default first: the partial unique index is checked per statement.
  if coalesce(p_is_default, false) then
    update onboarding_templates set is_default = false
     where company_id = v_company and is_default and id <> v_id;
    update onboarding_templates set is_default = true where id = v_id;
  else
    update onboarding_templates set is_default = false where id = v_id;
  end if;

  delete from onboarding_template_items where template_id = v_id;
  insert into onboarding_template_items (template_id, position, kind, title, description, required, due_days, fields)
  select v_id, (t.ord - 1)::int, t.it->>'kind', trim(t.it->>'title'), coalesce(t.it->>'description', ''),
         coalesce((t.it->>'required')::boolean, true), (t.it->>'due_days')::int,
         coalesce(t.it->'fields', '[]'::jsonb)
    from jsonb_array_elements(p_items) with ordinality as t(it, ord);

  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Admin.
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_company_verification(p_company uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not public.is_admin() then raise exception 'Only platform admins can change company verification'; end if;
  if p_status not in ('verified', 'rejected', 'pending') then
    raise exception 'Invalid verification status: %', p_status;
  end if;

  update companies set verification = p_status where id = p_company;
  if not found then raise exception 'Company not found'; end if;
  perform public.notify_company(p_company, 'Company verification updated',
    'Your company is now ' || p_status, '/portal/hr/company');
end $$;

-- ---------------------------------------------------------------------------
-- Grants. Client RPCs: authenticated only. Internal notify functions: nobody but the owner.
-- ---------------------------------------------------------------------------
revoke execute on function public.apply_to_opening(uuid, text),
  public.nominate_candidate(uuid, uuid, text),
  public.move_submission(uuid, text, text),
  public.submit_onboarding_item(uuid, jsonb),
  public.review_onboarding_item(uuid, boolean, text),
  public.set_incentive_status(uuid, text, text),
  public.save_onboarding_template(uuid, text, boolean, jsonb),
  public.admin_set_company_verification(uuid, text)
from public, anon;
grant execute on function public.apply_to_opening(uuid, text),
  public.nominate_candidate(uuid, uuid, text),
  public.move_submission(uuid, text, text),
  public.submit_onboarding_item(uuid, jsonb),
  public.review_onboarding_item(uuid, boolean, text),
  public.set_incentive_status(uuid, text, text),
  public.save_onboarding_template(uuid, text, boolean, jsonb),
  public.admin_set_company_verification(uuid, text)
to authenticated;

revoke execute on function public.notify_user(uuid, text, text, text),
  public.notify_company(uuid, text, text, text)
from public, anon, authenticated;
