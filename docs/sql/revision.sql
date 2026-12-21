-- =========================================================
-- Revision: things learned, each on a revision ladder.
--
-- One row per lesson. The reviews done so far live in `reviews` (jsonb, an
-- array of { on, recall, rung }) next to the lesson, because they are only
-- ever read with it and a lesson has a few dozen at most. `rung` and
-- `due_on` say what comes next; the ladders themselves are code
-- (src/components/revision/ladder.ts), so changing a plan needs no migration.
-- =========================================================

create table if not exists public.lessons (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  title       text not null default '',
  subject     text,
  notes       text,
  learned_on  date not null default current_date,
  plan        text not null default 'zarnuji'
              check (plan in ('zarnuji', 'curve', 'hifz')),
  rung        integer not null default 0 check (rung >= 0),
  due_on      date not null default current_date,
  reviews     jsonb not null default '[]'::jsonb,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists lessons_user_due_idx on public.lessons (user_id, due_on);

alter table public.lessons enable row level security;

drop policy if exists "lessons are private" on public.lessons;
create policy "lessons are private" on public.lessons
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- The sync layer listens for changes on every store table.
alter publication supabase_realtime add table public.lessons;
