-- Private file storage for the marketplace: resumes, project files, avatars and company logos.
-- Contract: docs/marketplace.md. Nothing in this bucket is public; every read goes through these rules.
-- Object names: resumes/<recruiter_candidate_id>/<file>, projects/<project_id>/<file>,
--               avatars/<user_id>/<file>, logos/<company_id>/<file>.
-- Clients cannot delete objects (no delete policy). Removing a file is a support task for now.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('marketplace-private', 'marketplace-private', false, 26214400,
        array['application/pdf', 'application/msword',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'image/png', 'image/jpeg', 'image/webp', 'text/plain'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Read rules, run as a definer so they can see rows the caller reaches only through policy.
create or replace function public.resume_object_visible(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from recruiter_candidates rc
    where rc.resume_path = p_name and (
      rc.recruiter_id = auth.uid()
      or (rc.consent_status = 'granted' and exists (
            select 1 from recruiter_submissions s
            join hiring_requirements r on r.id = s.requirement_id
            join company_members m on m.company_id = r.company_id
            where s.recruiter_candidate_id = rc.id and m.user_id = auth.uid())))
  );
$$;

create or replace function public.project_object_visible(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from project_attachments a
    where a.storage_path = p_name and (
      public.is_project_owner(a.project_id)
      or public.is_admin()
      or (a.kind <> 'workspace' and not a.is_confidential and public.can_view_project(a.project_id))
      or (a.kind <> 'workspace' and a.is_confidential and public.is_shortlisted_member(a.project_id))
      or (a.kind = 'workspace' and public.is_accepted_award_member(a.project_id))
    )
  );
$$;

-- Write rules: the folder segment must match the caller's ownership.
create or replace function public.storage_upload_allowed(p_name text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_kind text := split_part(p_name, '/', 1);
  v_seg text := split_part(p_name, '/', 2);
begin
  if auth.uid() is null or split_part(p_name, '/', 3) = '' then return false; end if;
  if v_kind = 'avatars' then
    return v_seg = auth.uid()::text;
  elsif v_kind = 'logos' then
    return v_seg ~* '^[0-9a-f-]{36}$' and public.is_company_owner_of(v_seg::uuid);
  elsif v_kind = 'resumes' then
    return v_seg ~* '^[0-9a-f-]{36}$' and exists (
      select 1 from recruiter_candidates rc where rc.id = v_seg::uuid and rc.recruiter_id = auth.uid());
  elsif v_kind = 'projects' then
    if v_seg !~* '^[0-9a-f-]{36}$' then return false; end if;
    return public.is_project_owner(v_seg::uuid) or public.is_accepted_award_member(v_seg::uuid);
  end if;
  return false;
end $$;

drop policy if exists marketplace_objects_select on storage.objects;
drop policy if exists marketplace_objects_insert on storage.objects;

create policy marketplace_objects_select on storage.objects for select to authenticated
  using (bucket_id = 'marketplace-private' and (
    split_part(name, '/', 1) = 'avatars' or split_part(name, '/', 1) = 'logos'
    or (split_part(name, '/', 1) = 'resumes' and public.resume_object_visible(name))
    or (split_part(name, '/', 1) = 'projects' and public.project_object_visible(name))
  ));

create policy marketplace_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'marketplace-private' and public.storage_upload_allowed(name));

-- Project attachments are registered in project_attachments after upload (register_project_attachment).
