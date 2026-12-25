-- Marketplace row-level security, column grants and helper functions. Contract: docs/marketplace.md.
-- Rule: revoke from anon/authenticated, then grant back only what clients may do directly.
-- Every state change that matters (status, consent, money, awards, reviews) goes through an RPC in 0008.

-- ---------------------------------------------------------------------------
-- 1. Privacy fix from the earlier engineering review: a discoverable candidate's name
--    (profiles row) was readable by every signed-in user. Only recruiters may read it now.
-- ---------------------------------------------------------------------------
create or replace function public.can_view_profile(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(uid = auth.uid(), false)
    or (public.has_role('hr') and exists (select 1 from candidate_profiles cp where cp.user_id = uid and cp.discoverable))
    or (public.has_role('hr') and public.hr_has_submission_from(uid))
    or exists (
      select 1 from company_members a join company_members b on b.company_id = a.company_id
      where a.user_id = auth.uid() and b.user_id = uid
    )
    -- Company members may see the name of a freelance recruiter who submitted to their requirement.
    or exists (
      select 1 from recruiter_submissions s
      join hiring_requirements r on r.id = s.requirement_id
      join company_members m on m.company_id = r.company_id
      where s.recruiter_id = uid and m.user_id = auth.uid()
    );
$$;

-- ---------------------------------------------------------------------------
-- 2. Helper functions (security definer so policies never recurse into the table they protect).
-- ---------------------------------------------------------------------------
create or replace function public.is_verified_freelance() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from freelance_profiles f where f.user_id = auth.uid() and f.verification = 'verified');
$$;

create or replace function public.is_project_owner(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from projects p where p.id = pid and p.client_id = auth.uid());
$$;

-- The caller is a member of a company that has a non-draft proposal on the project.
create or replace function public.is_bidding_member(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from proposals p join company_members m on m.company_id = p.company_id
    where p.project_id = pid and p.status <> 'draft' and m.user_id = auth.uid()
  );
$$;

-- The caller's company has a shortlisted or awarded proposal on the project.
create or replace function public.is_shortlisted_member(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from proposals p join company_members m on m.company_id = p.company_id
    where p.project_id = pid and p.status in ('shortlisted', 'awarded') and m.user_id = auth.uid()
  );
$$;

-- The caller belongs to the company that holds the live award (offered or accepted) on the project.
create or replace function public.is_award_member(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from project_awards a join company_members m on m.company_id = a.company_id
    where a.project_id = pid and a.status in ('offered', 'accepted') and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_accepted_award_member(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from project_awards a join company_members m on m.company_id = a.company_id
    where a.project_id = pid and a.status = 'accepted' and m.user_id = auth.uid()
  );
$$;

-- Project visibility: owner and admin always; participants of the project; and verified companies
-- for public projects that are open for bids.
create or replace function public.can_view_project(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from projects p where p.id = pid and (
      p.client_id = auth.uid()
      or public.is_admin()
      or (p.visibility = 'public' and p.status <> 'draft' and exists (
            select 1 from company_members m
            where m.user_id = auth.uid() and public.company_is_verified(m.company_id)))
    ))
    or public.is_bidding_member(pid)
    or public.is_award_member(pid);
$$;

-- Company that owns a proposal, and project that a proposal belongs to.
create or replace function public.proposal_company(prid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select p.company_id from proposals p where p.id = prid;
$$;

create or replace function public.proposal_project(prid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select p.project_id from proposals p where p.id = prid;
$$;

create or replace function public.proposal_visible(prid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from proposals p
    where p.id = prid and (
      exists (select 1 from company_members m where m.company_id = p.company_id and m.user_id = auth.uid())
      or (p.status <> 'draft' and public.is_project_owner(p.project_id))
      or public.is_admin()
    )
  );
$$;

-- Recruiter submission: owner recruiter or a member of the requirement's company.
create or replace function public.recruiter_submission_company(sid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select r.company_id from recruiter_submissions s join hiring_requirements r on r.id = s.requirement_id
  where s.id = sid;
$$;

create or replace function public.recruiter_submission_visible(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from recruiter_submissions s
    where s.id = sid and (
      s.recruiter_id = auth.uid()
      or exists (select 1 from hiring_requirements r join company_members m on m.company_id = r.company_id
                 where r.id = s.requirement_id and m.user_id = auth.uid())
      or public.is_admin()
    )
  );
$$;

-- Hiring requirements a company member may manage.
create or replace function public.requirement_company(rid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select r.company_id from hiring_requirements r where r.id = rid;
$$;

-- Is the caller a member of the company behind a requirement, recruiter submission or bonus?
create or replace function public.bonus_visible(bid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from recruiter_bonus_records b
    where b.id = bid and (
      b.recruiter_id = auth.uid()
      or exists (select 1 from company_members m where m.company_id = b.company_id and m.user_id = auth.uid())
      or public.is_admin()
    )
  );
$$;

create or replace function public.is_company_recruiter_of_requirement(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from hiring_requirements r join company_members m on m.company_id = r.company_id
    where r.id = rid and m.user_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Bonus terms are frozen once a submission exists (agreements must match what the recruiter accepted).
-- ---------------------------------------------------------------------------
create or replace function public.hiring_requirements_freeze_terms() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.bonus_type, new.bonus_fixed_inr, new.bonus_percent, new.bonus_eligibility, new.bonus_retention_days)
     is distinct from (old.bonus_type, old.bonus_fixed_inr, old.bonus_percent, old.bonus_eligibility, old.bonus_retention_days)
     and exists (select 1 from recruiter_submissions s where s.requirement_id = old.id) then
    raise exception 'Bonus terms cannot change after a candidate has been submitted';
  end if;
  return new;
end $$;
create trigger hiring_requirements_freeze_terms before update on public.hiring_requirements
  for each row execute function public.hiring_requirements_freeze_terms();

-- ---------------------------------------------------------------------------
-- 4. Lock everything down, then grant back exactly what clients may touch.
-- ---------------------------------------------------------------------------
revoke all on public.freelance_profiles, public.recruiter_candidates, public.hiring_requirements,
  public.recruiter_agreements, public.recruiter_submissions, public.recruiter_submission_events,
  public.recruiter_bonus_records, public.recruiter_bonus_events, public.recruiter_reviews,
  public.client_profiles, public.company_service_profiles, public.projects, public.project_attachments,
  public.project_interests, public.project_saves, public.proposals, public.proposal_revisions,
  public.meetings, public.meeting_events, public.project_messages, public.project_awards,
  public.project_milestones, public.project_updates, public.project_change_requests, public.project_reviews,
  public.disputes, public.audit_events, public.recruiter_rating_summary, public.company_project_stats,
  public.client_rating_summary
from anon, authenticated;

alter table public.freelance_profiles enable row level security;
alter table public.recruiter_candidates enable row level security;
alter table public.hiring_requirements enable row level security;
alter table public.recruiter_agreements enable row level security;
alter table public.recruiter_submissions enable row level security;
alter table public.recruiter_submission_events enable row level security;
alter table public.recruiter_bonus_records enable row level security;
alter table public.recruiter_bonus_events enable row level security;
alter table public.recruiter_reviews enable row level security;
alter table public.client_profiles enable row level security;
alter table public.company_service_profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_attachments enable row level security;
alter table public.project_interests enable row level security;
alter table public.project_saves enable row level security;
alter table public.proposals enable row level security;
alter table public.proposal_revisions enable row level security;
alter table public.meetings enable row level security;
alter table public.meeting_events enable row level security;
alter table public.project_messages enable row level security;
alter table public.project_awards enable row level security;
alter table public.project_milestones enable row level security;
alter table public.project_updates enable row level security;
alter table public.project_change_requests enable row level security;
alter table public.project_reviews enable row level security;
alter table public.disputes enable row level security;
alter table public.audit_events enable row level security;

-- freelance_profiles -------------------------------------------------------------------------
create policy freelance_profiles_select on public.freelance_profiles for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.can_view_profile(user_id));
create policy freelance_profiles_insert on public.freelance_profiles for insert to authenticated
  with check (user_id = auth.uid() and public.has_role('freelance'));
create policy freelance_profiles_update on public.freelance_profiles for update to authenticated
  using (user_id = auth.uid() and public.has_role('freelance'))
  with check (user_id = auth.uid() and public.has_role('freelance'));
grant select on public.freelance_profiles to authenticated;
grant insert (user_id, headline, summary, location, years_experience, languages, linkedin_url, specializations,
  industries, hiring_categories, geo_coverage, fee_expectation, bonus_structure, availability, photo_path)
  on public.freelance_profiles to authenticated;
grant update (headline, summary, location, years_experience, languages, linkedin_url, specializations,
  industries, hiring_categories, geo_coverage, fee_expectation, bonus_structure, availability, photo_path)
  on public.freelance_profiles to authenticated;

-- recruiter_candidates (private talent pool; owner only) -----------------------------------------
create policy recruiter_candidates_select on public.recruiter_candidates for select to authenticated
  using (recruiter_id = auth.uid() and public.has_role('freelance') or public.is_admin());
create policy recruiter_candidates_insert on public.recruiter_candidates for insert to authenticated
  with check (recruiter_id = auth.uid() and public.has_role('freelance'));
create policy recruiter_candidates_update on public.recruiter_candidates for update to authenticated
  using (recruiter_id = auth.uid() and public.has_role('freelance'))
  with check (recruiter_id = auth.uid() and public.has_role('freelance'));
create policy recruiter_candidates_delete on public.recruiter_candidates for delete to authenticated
  using (recruiter_id = auth.uid() and public.has_role('freelance'));
grant select on public.recruiter_candidates to authenticated;
grant insert (recruiter_id, full_name, email, phone, headline, summary, location, years_experience, skills,
  role_category, specialization, current_ctc_lpa, expected_ctc_lpa, notice_period_days, availability, pool_status)
  on public.recruiter_candidates to authenticated;
grant update (full_name, email, phone, headline, summary, location, years_experience, skills, role_category,
  specialization, current_ctc_lpa, expected_ctc_lpa, notice_period_days, availability, pool_status, resume_path)
  on public.recruiter_candidates to authenticated;
grant delete on public.recruiter_candidates to authenticated;

-- Companies see a candidate only through this view: consented, and only if the company has a submission.
-- No contact details. The resume path is included only so the company can open the file, and storage rules (0009) still gate it.
create view public.company_submission_candidates as
select rc.id as recruiter_candidate_id,
       rc.full_name, rc.headline, rc.summary, rc.location, rc.years_experience, rc.skills,
       rc.role_category, rc.specialization, rc.expected_ctc_lpa, rc.notice_period_days, rc.availability,
       rc.resume_path
from public.recruiter_candidates rc
where rc.consent_status = 'granted'
  and exists (
    select 1 from public.recruiter_submissions s
    join public.hiring_requirements r on r.id = s.requirement_id
    join public.company_members m on m.company_id = r.company_id
    where s.recruiter_candidate_id = rc.id and m.user_id = auth.uid()
  );
grant select on public.company_submission_candidates to authenticated;

-- hiring_requirements -------------------------------------------------------------------------
create policy hiring_requirements_select on public.hiring_requirements for select to authenticated
  using (
    public.is_company_member(company_id)
    or public.is_admin()
    or (status = 'published' and public.company_is_verified(company_id) and public.is_verified_freelance())
  );
create policy hiring_requirements_insert on public.hiring_requirements for insert to authenticated
  with check (public.is_company_member(company_id) and created_by = auth.uid());
create policy hiring_requirements_update on public.hiring_requirements for update to authenticated
  using (public.is_company_member(company_id)) with check (public.is_company_member(company_id));
create policy hiring_requirements_delete on public.hiring_requirements for delete to authenticated
  using (public.is_company_member(company_id) and status = 'draft');
grant select on public.hiring_requirements to authenticated;
grant insert (company_id, created_by, title, description, required_skills, min_years, max_years, salary_min_lpa,
  salary_max_lpa, location, work_mode, employment_type, vacancies, urgency, interview_process, bonus_type,
  bonus_fixed_inr, bonus_percent, bonus_eligibility, bonus_retention_days, payment_terms, deadline)
  on public.hiring_requirements to authenticated;
-- status is changed only by set_requirement_status (0008).
grant update (title, description, required_skills, min_years, max_years, salary_min_lpa, salary_max_lpa,
  location, work_mode, employment_type, vacancies, urgency, interview_process, bonus_type, bonus_fixed_inr,
  bonus_percent, bonus_eligibility, bonus_retention_days, payment_terms, deadline)
  on public.hiring_requirements to authenticated;
grant delete on public.hiring_requirements to authenticated;

-- Read-only tables (writes only through RPCs) ----------------------------------------------------
create policy recruiter_agreements_select on public.recruiter_agreements for select to authenticated
  using (recruiter_id = auth.uid() or public.is_company_recruiter_of_requirement(requirement_id) or public.is_admin());
grant select on public.recruiter_agreements to authenticated;

create policy recruiter_submissions_select on public.recruiter_submissions for select to authenticated
  using (public.recruiter_submission_visible(id));
grant select on public.recruiter_submissions to authenticated;

create policy recruiter_submission_events_select on public.recruiter_submission_events for select to authenticated
  using (public.recruiter_submission_visible(recruiter_submission_id));
grant select on public.recruiter_submission_events to authenticated;

create policy recruiter_bonus_records_select on public.recruiter_bonus_records for select to authenticated
  using (public.bonus_visible(id));
grant select on public.recruiter_bonus_records to authenticated;

create policy recruiter_bonus_events_select on public.recruiter_bonus_events for select to authenticated
  using (public.bonus_visible(bonus_id));
grant select on public.recruiter_bonus_events to authenticated;

create policy recruiter_reviews_select on public.recruiter_reviews for select to authenticated
  using (recruiter_id = auth.uid() or public.is_company_member(company_id) or public.is_admin());
grant select on public.recruiter_reviews to authenticated;

-- client_profiles (contact details are private to the client) --------------------------------------
create policy client_profiles_select on public.client_profiles for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy client_profiles_insert on public.client_profiles for insert to authenticated
  with check (user_id = auth.uid() and public.has_role('client'));
create policy client_profiles_update on public.client_profiles for update to authenticated
  using (user_id = auth.uid() and public.has_role('client'))
  with check (user_id = auth.uid() and public.has_role('client'));
grant select on public.client_profiles to authenticated;
grant insert (user_id, client_type, display_name, company_name, website, industry, location,
  contact_name, contact_email, contact_phone) on public.client_profiles to authenticated;
grant update (client_type, display_name, company_name, website, industry, location,
  contact_name, contact_email, contact_phone) on public.client_profiles to authenticated;

-- company_service_profiles: public for verified companies; edited by members ------------------------
create policy company_service_profiles_select on public.company_service_profiles for select to authenticated
  using (public.company_is_verified(company_id) or public.is_company_member(company_id) or public.is_admin());
create policy company_service_profiles_insert on public.company_service_profiles for insert to authenticated
  with check (public.is_company_member(company_id));
create policy company_service_profiles_update on public.company_service_profiles for update to authenticated
  using (public.is_company_member(company_id)) with check (public.is_company_member(company_id));
grant select on public.company_service_profiles to authenticated;
grant insert (company_id, years_in_business, team_size, services, technologies, certifications, portfolio,
  case_studies, availability, contact_name, contact_role, logo_path) on public.company_service_profiles to authenticated;
grant update (years_in_business, team_size, services, technologies, certifications, portfolio,
  case_studies, availability, contact_name, contact_role, logo_path) on public.company_service_profiles to authenticated;

-- projects -----------------------------------------------------------------------------------------
create policy projects_select on public.projects for select to authenticated
  using (public.can_view_project(id));
create policy projects_insert on public.projects for insert to authenticated
  with check (client_id = auth.uid() and public.has_role('client') and status = 'draft');
create policy projects_update on public.projects for update to authenticated
  using (client_id = auth.uid() and status in ('draft', 'paused'))
  with check (client_id = auth.uid() and status in ('draft', 'paused'));
create policy projects_delete on public.projects for delete to authenticated
  using (client_id = auth.uid() and status = 'draft');
grant select on public.projects to authenticated;
grant insert (client_id, client_name, title, overview, requirements, category, industry, technologies, deliverables,
  scope, budget_min, budget_max, currency, start_date, end_date, duration_weeks, team_size, location, work_mode,
  nda_required, proposal_deadline, visibility, status) on public.projects to authenticated;
grant update (client_name, title, overview, requirements, category, industry, technologies, deliverables, scope,
  budget_min, budget_max, currency, start_date, end_date, duration_weeks, team_size, location, work_mode,
  nda_required, proposal_deadline, visibility) on public.projects to authenticated;
grant delete on public.projects to authenticated;

-- project_attachments: confidential and workspace files need an active bidder or the award holder ----
create policy project_attachments_select on public.project_attachments for select to authenticated
  using (
    public.is_project_owner(project_id)
    or public.is_admin()
    or (kind <> 'workspace' and not is_confidential and public.can_view_project(project_id))
    or (kind <> 'workspace' and is_confidential and public.is_shortlisted_member(project_id))
    or (kind = 'workspace' and public.is_accepted_award_member(project_id))
  );
grant select on public.project_attachments to authenticated;

-- project_interests and saves (a company member expresses interest; a user saves for themselves) ----
create policy project_interests_select on public.project_interests for select to authenticated
  using (public.is_company_member(company_id) or public.is_project_owner(project_id) or public.is_admin());
create policy project_interests_insert on public.project_interests for insert to authenticated
  with check (user_id = auth.uid() and public.is_company_member(company_id)
              and public.company_is_verified(company_id) and public.can_view_project(project_id));
create policy project_interests_delete on public.project_interests for delete to authenticated
  using (user_id = auth.uid());
grant select, insert, delete on public.project_interests to authenticated;

create policy project_saves_select on public.project_saves for select to authenticated
  using (user_id = auth.uid());
create policy project_saves_insert on public.project_saves for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_project(project_id));
create policy project_saves_delete on public.project_saves for delete to authenticated
  using (user_id = auth.uid());
grant select, insert, delete on public.project_saves to authenticated;

-- proposals: private to the bidding company and the project's client. Drafts never reach the client. ---
create policy proposals_select on public.proposals for select to authenticated
  using (public.proposal_visible(id));
grant select on public.proposals to authenticated;

create policy proposal_revisions_select on public.proposal_revisions for select to authenticated
  using (public.proposal_visible(proposal_id));
grant select on public.proposal_revisions to authenticated;

-- meetings (read-only; scheduling is RPC) ----------------------------------------------------------
create policy meetings_select on public.meetings for select to authenticated
  using (public.is_project_owner(project_id)
         or public.proposal_visible(proposal_id)
         or public.is_admin());
grant select on public.meetings to authenticated;

create policy meeting_events_select on public.meeting_events for select to authenticated
  using (exists (select 1 from public.meetings m where m.id = meeting_id
                 and (public.is_project_owner(m.project_id) or public.proposal_visible(m.proposal_id) or public.is_admin())));
grant select on public.meeting_events to authenticated;

-- project_messages: one thread per proposal, visible to the client and that proposal's company only ----
create policy project_messages_select on public.project_messages for select to authenticated
  using (public.proposal_visible(proposal_id));
grant select on public.project_messages to authenticated;

-- awards, milestones, updates, change requests --------------------------------------------------------
create policy project_awards_select on public.project_awards for select to authenticated
  using (public.is_project_owner(project_id)
         or exists (select 1 from public.company_members m where m.company_id = project_awards.company_id and m.user_id = auth.uid())
         or public.is_admin());
grant select on public.project_awards to authenticated;

create policy project_milestones_select on public.project_milestones for select to authenticated
  using (public.is_project_owner(project_id) or public.is_accepted_award_member(project_id) or public.is_admin());
grant select on public.project_milestones to authenticated;

create policy project_updates_select on public.project_updates for select to authenticated
  using (public.is_project_owner(project_id) or public.is_accepted_award_member(project_id) or public.is_admin());
grant select on public.project_updates to authenticated;

create policy project_change_requests_select on public.project_change_requests for select to authenticated
  using (public.is_project_owner(project_id) or public.is_accepted_award_member(project_id) or public.is_admin());
grant select on public.project_change_requests to authenticated;

-- project_reviews: published reviews are public; hidden ones only to participants and admins -----------
create policy project_reviews_select on public.project_reviews for select to authenticated
  using (moderation = 'published' or reviewer_id = auth.uid() or public.is_project_owner(project_id)
         or public.is_accepted_award_member(project_id) or public.is_admin());
grant select on public.project_reviews to authenticated;

-- disputes and audit (admins see everything; parties see their own disputes) ---------------------------
create policy disputes_select on public.disputes for select to authenticated
  using (opened_by = auth.uid() or public.is_admin()
         or (subject_type = 'bonus' and public.bonus_visible(subject_id))
         or (subject_type = 'project' and (public.is_project_owner(subject_id) or public.is_accepted_award_member(subject_id))));
grant select on public.disputes to authenticated;

create policy audit_events_select on public.audit_events for select to authenticated
  using (public.is_admin());
grant select on public.audit_events to authenticated;

-- Aggregate views (owner-run, so only counts and averages leave the database).
grant select on public.recruiter_rating_summary, public.company_project_stats, public.client_rating_summary
  to authenticated;

-- Public read of the interest count per project (aggregate only).
create view public.project_interest_counts as
select project_id, count(*)::int as interested_companies
from public.project_interests
where public.can_view_project(project_id)
group by project_id;
grant select on public.project_interest_counts to authenticated;
