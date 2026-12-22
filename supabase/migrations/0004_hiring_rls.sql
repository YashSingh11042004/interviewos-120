-- Row-level security, column grants and the openings guard. Contract: docs/hiring-platform.md section 4.
-- Rule: revoke everything from anon/authenticated on hiring tables, then grant back exactly what clients need.

-- 0001 gave every user insert/update/delete on their profile row. Replace it.
drop policy if exists "own rows" on public.profiles;

alter table public.companies enable row level security;
alter table public.company_invites enable row level security;
alter table public.company_members enable row level security;
alter table public.candidate_profiles enable row level security;
alter table public.job_openings enable row level security;
alter table public.onboarding_templates enable row level security;
alter table public.onboarding_template_items enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_events enable row level security;
alter table public.interviews enable row level security;
alter table public.incentives enable row level security;
alter table public.onboarding_cases enable row level security;
alter table public.onboarding_items enable row level security;
alter table public.notifications enable row level security;

-- Supabase default grants would otherwise give authenticated full access. Start from zero.
revoke all on public.profiles, public.companies, public.company_invites, public.company_members,
  public.candidate_profiles, public.job_openings, public.onboarding_templates,
  public.onboarding_template_items, public.submissions, public.submission_events, public.interviews,
  public.incentives, public.onboarding_cases, public.onboarding_items, public.notifications,
  public.my_interviews
from anon, authenticated;

-- profiles -----------------------------------------------------------------------
-- Insert and delete come only from the auth trigger. Role is never client-writable.
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.can_view_profile(id));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
grant select on public.profiles to authenticated;
grant update (display_name, full_name, start_date) on public.profiles to authenticated;

-- companies ------------------------------------------------------------------------
create policy companies_select on public.companies for select to authenticated
  using (verification = 'verified' or public.is_company_member(id) or public.is_admin());
create policy companies_update on public.companies for update to authenticated
  using (public.is_company_member(id)) with check (public.is_company_member(id));
grant select on public.companies to authenticated;
-- verification is deliberately absent: it changes only through admin_set_company_verification.
grant update (name, website, industry, location, about) on public.companies to authenticated;

-- company_invites / company_members ------------------------------------------------
create policy company_invites_select on public.company_invites for select to authenticated
  using (public.is_company_member(company_id));
grant select on public.company_invites to authenticated;

create policy company_members_select on public.company_members for select to authenticated
  using (user_id = auth.uid() or public.is_company_member(company_id));
grant select on public.company_members to authenticated;

-- candidate_profiles ----------------------------------------------------------------
create policy candidate_profiles_select on public.candidate_profiles for select to authenticated
  using (public.can_view_candidate(user_id));
create policy candidate_profiles_insert on public.candidate_profiles for insert to authenticated
  with check (user_id = auth.uid() and public.has_role('candidate'));
create policy candidate_profiles_update on public.candidate_profiles for update to authenticated
  using (user_id = auth.uid() and public.has_role('candidate'))
  with check (user_id = auth.uid() and public.has_role('candidate'));
grant select, insert on public.candidate_profiles to authenticated;
grant update (headline, summary, location, years_experience, expected_ctc_lpa, skills, resume_url,
  linkedin_url, github_url, contact_email, open_to_work, discoverable) on public.candidate_profiles to authenticated;

-- job_openings ------------------------------------------------------------------------
create policy job_openings_select on public.job_openings for select to authenticated
  using (public.is_company_member(company_id) or (status = 'open' and public.company_is_verified(company_id)));
create policy job_openings_insert on public.job_openings for insert to authenticated
  with check (public.is_company_member(company_id) and created_by = auth.uid());
create policy job_openings_update on public.job_openings for update to authenticated
  using (public.is_company_member(company_id)) with check (public.is_company_member(company_id));
create policy job_openings_delete on public.job_openings for delete to authenticated
  using (public.is_company_member(company_id) and status = 'draft');
grant select, insert, update, delete on public.job_openings to authenticated;

-- Opening can only go live once its company is verified (checked for insert and for any move to open).
create or replace function public.job_openings_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'open'
     and (tg_op = 'INSERT' or old.status is distinct from 'open' or old.company_id is distinct from new.company_id)
     and not public.company_is_verified(new.company_id) then
    raise exception 'Company must be verified before a role can be opened';
  end if;
  return new;
end $$;

create trigger job_openings_guard before insert or update on public.job_openings
  for each row execute function public.job_openings_guard();

-- onboarding templates -----------------------------------------------------------------
create policy onboarding_templates_all on public.onboarding_templates for all to authenticated
  using (public.is_company_member(company_id)) with check (public.is_company_member(company_id));
grant select, insert, update, delete on public.onboarding_templates to authenticated;

create policy onboarding_template_items_all on public.onboarding_template_items for all to authenticated
  using (public.is_company_member(public.template_company(template_id)))
  with check (public.is_company_member(public.template_company(template_id)));
grant select, insert, update, delete on public.onboarding_template_items to authenticated;

-- submissions: read only. All writes go through RPCs. ----------------------------------
create policy submissions_select on public.submissions for select to authenticated
  using (public.is_company_member(public.submission_company(id)) or candidate_id = auth.uid());
grant select on public.submissions to authenticated;

-- submission_events -------------------------------------------------------------------
-- Candidates see created/stage events only; note events are HR-internal.
create policy submission_events_select on public.submission_events for select to authenticated
  using (
    public.is_company_member(public.submission_company(submission_id))
    or (kind in ('created', 'stage') and public.submission_candidate(submission_id) = auth.uid())
  );
create policy submission_events_insert_note on public.submission_events for insert to authenticated
  with check (
    kind = 'note' and actor_id = auth.uid()
    and public.is_company_member(public.submission_company(submission_id))
  );
grant select on public.submission_events to authenticated;
grant insert (submission_id, actor_id, kind, body) on public.submission_events to authenticated;
grant usage on sequence public.submission_events_id_seq to authenticated;

-- interviews: members of the company. Candidates use my_interviews. -------------------
create policy interviews_all on public.interviews for all to authenticated
  using (public.is_company_member(public.submission_company(submission_id)))
  with check (public.is_company_member(public.submission_company(submission_id)));
grant select, insert, update, delete on public.interviews to authenticated;

-- incentives: read only. Referrer sees own, company owner sees all for the company. --------
create policy incentives_select on public.incentives for select to authenticated
  using (referrer_id = auth.uid() or public.is_company_owner(company_id));
grant select on public.incentives to authenticated;

-- onboarding cases and items: read only. --------------------------------------------------
create policy onboarding_cases_select on public.onboarding_cases for select to authenticated
  using (public.is_company_member(company_id) or candidate_id = auth.uid());
grant select on public.onboarding_cases to authenticated;

create policy onboarding_items_select on public.onboarding_items for select to authenticated
  using (public.is_company_member(public.case_company(case_id)) or public.case_candidate(case_id) = auth.uid());
grant select on public.onboarding_items to authenticated;

-- notifications: own rows. Only read_at is client-writable. Inserts come from notify_* (definer). --
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Views -------------------------------------------------------------------------------------
grant select on public.my_interviews to authenticated;

-- Helper functions are used inside policies, which run as the caller, so authenticated needs execute.
revoke execute on function public.is_company_member(uuid), public.is_company_owner(uuid), public.is_admin(),
  public.has_role(text), public.company_is_verified(uuid), public.opening_company(uuid),
  public.submission_company(uuid), public.submission_candidate(uuid), public.template_company(uuid),
  public.case_company(uuid), public.case_candidate(uuid), public.hr_has_submission_from(uuid),
  public.can_view_profile(uuid), public.can_view_candidate(uuid)
from public, anon;
grant execute on function public.is_company_member(uuid), public.is_company_owner(uuid), public.is_admin(),
  public.has_role(text), public.company_is_verified(uuid), public.opening_company(uuid),
  public.submission_company(uuid), public.submission_candidate(uuid), public.template_company(uuid),
  public.case_company(uuid), public.case_candidate(uuid), public.hr_has_submission_from(uuid),
  public.can_view_profile(uuid), public.can_view_candidate(uuid)
to authenticated;
