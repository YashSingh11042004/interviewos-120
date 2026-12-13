-- Single JSON blob of all interviewos120:* localStorage keys per user (explicit push/pull, no merge).
create table public.user_state (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.user_state enable row level security;
create policy "own rows" on public.user_state for all using (user_id = auth.uid()) with check (user_id = auth.uid());
