-- =========================================================
-- Error log: mistakes worth not making twice.
--
-- One row per mistake. `kind` says what sort of mistake it was, so the page
-- can show which sort keeps coming back. `fixed_on` is set once the user can
-- redo it without help; `times` counts how often the same mistake was made,
-- and making it again clears `fixed_on`.
-- =========================================================

create table if not exists public.mistakes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  title        text not null default '',
  subject      text,
  kind         text not null default 'unknown'
               check (kind in ('unknown', 'careless', 'misread', 'forgot', 'method', 'rushed')),
  source       text,
  fix          text,
  happened_on  date not null default current_date,
  times        integer not null default 1 check (times >= 1),
  fixed_on     date,
  deleted_at   timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists mistakes_user_idx on public.mistakes (user_id, happened_on desc);

alter table public.mistakes enable row level security;

drop policy if exists "mistakes are private" on public.mistakes;
create policy "mistakes are private" on public.mistakes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- The sync layer listens for changes on every store table.
alter publication supabase_realtime add table public.mistakes;
