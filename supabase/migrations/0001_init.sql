-- InterviewOS 120: user-owned tables with row-level security.
-- NOTE: app currently persists to localStorage; wiring to these tables is a later stage.
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text, start_date date not null default current_date,
  created_at timestamptz not null default now()
);
create table public.day_progress (
  user_id uuid not null references auth.users on delete cascade,
  day int not null check (day between 1 and 120),
  block_status jsonb not null default '{}', completed boolean not null default false, completed_at timestamptz,
  primary key (user_id, day)
);
create table public.study_sessions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  day int not null check (day between 1 and 120), block text not null check (block in ('A','B','C','D')),
  minutes int not null check (minutes > 0), on_date date not null default current_date
);
create table public.notes (
  user_id uuid not null references auth.users on delete cascade,
  day int not null, body text not null default '', updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
create table public.revisions (
  user_id uuid not null references auth.users on delete cascade,
  item_id text not null, stage int not null default -1, next_due date not null,
  attempts int not null default 0, lapses int not null default 0, confidence int, last_attempt date,
  primary key (user_id, item_id)
);
create table public.job_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  company text not null, title text not null, url text, location text, salary_note text,
  status text not null default 'saved', applied_on date, follow_up_on date, notes text
);

do $$ declare t text; begin
  foreach t in array array['profiles','day_progress','study_sessions','notes','revisions','job_applications'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all using (%s = auth.uid()) with check (%s = auth.uid())',
      t, case when t='profiles' then 'id' else 'user_id' end, case when t='profiles' then 'id' else 'user_id' end);
  end loop;
end $$;
