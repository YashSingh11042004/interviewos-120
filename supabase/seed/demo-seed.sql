-- DEMO DATA ONLY. Fictional companies and candidates, every name prefixed [DEMO] or marked source 'demo-seed'.
-- Never run this against a database that holds real customer data. Remove it with demo-reset.sql.
-- Run after all migrations: psql "$DATABASE_URL" -f supabase/seed/demo-seed.sql

-- Three hiring companies. The signup trigger creates each company and its owner.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-00000000d001', 'owner.a@demo.invalid', '{"role":"hr","full_name":"[DEMO] Owner Northwind","company_name":"[DEMO] Northwind Tech"}'),
  ('00000000-0000-4000-8000-00000000d002', 'owner.b@demo.invalid', '{"role":"hr","full_name":"[DEMO] Owner Bluepeak","company_name":"[DEMO] Bluepeak Labs"}'),
  ('00000000-0000-4000-8000-00000000d003', 'owner.c@demo.invalid', '{"role":"hr","full_name":"[DEMO] Owner Ironleaf","company_name":"[DEMO] Ironleaf Systems"}');

-- Verify the demo companies so their jobs and requirements can be used.
update companies set verification = 'verified' where name like '[DEMO]%';

-- One recruiter per company, joined with the company's invite code.
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-4000-8000-00000000d1' || lpad(n::text, 2, '0'))::uuid,
       'recruiter' || n || '@demo.invalid',
       jsonb_build_object('role', 'hr', 'full_name', '[DEMO] Recruiter ' || n,
                          'invite_code', (select ci.code from company_invites ci join companies c on c.id = ci.company_id
                                          where c.name = '[DEMO] ' || (array['Northwind Tech','Bluepeak Labs','Ironleaf Systems'])[n]))
from generate_series(1, 3) n;

-- Open roles at the demo companies.
insert into job_openings (company_id, created_by, title, description, location, employment_type, work_mode, min_years, max_years, skills, status)
select c.id, p.id, j.title, 'Demo role for the Resume Vault. Fictional.', j.location, 'full_time', 'hybrid', j.min_years, j.max_years, j.skills, 'open'
from (values
  ('[DEMO] Northwind Tech', 'Backend Engineer', 'Pune', 3, 6, array['node','postgresql','docker']),
  ('[DEMO] Northwind Tech', 'Data Analyst', 'Bengaluru', 1, 4, array['sql','python','excel']),
  ('[DEMO] Bluepeak Labs', 'Frontend Engineer', 'Remote', 2, 5, array['react','typescript','css']),
  ('[DEMO] Bluepeak Labs', 'QA Engineer', 'Delhi', 2, 6, array['selenium','python','sql']),
  ('[DEMO] Ironleaf Systems', 'DevOps Engineer', 'Hyderabad', 3, 8, array['kubernetes','terraform','aws'])
) as j(company, title, location, min_years, max_years, skills)
join companies c on c.name = j.company
join profiles p on p.id = c.created_by;

-- Fifty fictional candidates across the three companies, with varied skills and experience.
insert into company_candidates (company_id, created_by, assigned_recruiter_id, full_name, email, phone_digits,
  current_city, preferred_locations, current_title, total_experience_years, skills, availability, source, tags,
  consent_status, consent_basis, consent_recorded_at, profile_completeness)
select
  c.id,
  c.created_by,
  c.created_by,
  (array['Asha','Ravi','Meera','Karan','Divya','Arjun','Nisha','Vikram','Sana','Rohit'])[1 + (n % 10)] || ' ' ||
    (array['Verma','Kumar','Iyer','Mehta','Shah','Rao','Khan','Das','Nair','Joshi'])[1 + ((n * 7) % 10)] || ' (demo ' || n || ')',
  'candidate' || n || '@demo.invalid',
  lpad((9000000000 + n)::text, 10, '0'),
  (array['Pune','Bengaluru','Delhi','Hyderabad','Chennai','Remote'])[1 + (n % 6)],
  array[(array['Pune','Bengaluru','Delhi','Hyderabad','Chennai'])[1 + (n % 5)]],
  (array['Backend Engineer','Data Analyst','Frontend Engineer','QA Engineer','DevOps Engineer','Product Analyst'])[1 + (n % 6)],
  (1 + (n % 9))::numeric,
  string_to_array((array[
    'node,postgresql,docker',
    'sql,python,excel',
    'react,typescript,css',
    'selenium,python,sql',
    'kubernetes,terraform,aws',
    'python,pandas,sql'
  ])[1 + (n % 6)], ','),
  (array['immediate','2_weeks','1_month','not_available','unknown'])[1 + (n % 5)],
  'demo-seed',
  array['demo-data'],
  case when n % 3 = 0 then 'granted' else 'not_recorded' end,
  case when n % 3 = 0 then 'Demo consent record' else null end,
  case when n % 3 = 0 then now() else null end,
  40 + (n % 5) * 10
from generate_series(1, 50) n
cross join lateral (
  select id, created_by from companies where name like '[DEMO]%' order by name offset ((n - 1) % 3) limit 1
) c;
