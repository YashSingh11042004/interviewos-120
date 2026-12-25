-- Removes only demo data: candidates tagged demo-seed, [DEMO] companies and their members, and [DEMO] accounts.
-- Safe to run more than once. Does not touch any record without the demo marker.
delete from company_candidates where source = 'demo-seed';
delete from job_openings where company_id in (select id from companies where name like '[DEMO]%');
delete from companies where name like '[DEMO]%';
delete from auth.users where email like '%@demo.invalid';
