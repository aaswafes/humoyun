-- Weekly backup of every account's data, kept inside the database.
-- Applied 2026-12-17.
--
-- Every Saturday 22:00 UTC (Sunday 03:00 Tashkent) one row is written to
-- backup.snapshots holding all app tables as JSON. The newest 8 are kept, so
-- there are two months to notice a mass delete or a bad migration.
--
-- The `backup` schema is not exposed through the API and anon/authenticated
-- have no rights on it: only the dashboard SQL editor (or the Supabase
-- connector) can read it. To restore, pick a snapshot and copy rows back, e.g.
--   select jsonb_array_length(data->'tasks'), taken_at from backup.snapshots order by taken_at desc;
--   insert into public.tasks select * from jsonb_populate_recordset(null::public.tasks,
--     (select data->'tasks' from backup.snapshots where id = <id>)) on conflict (id) do nothing;

create extension if not exists pg_cron;

create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;

create table if not exists backup.snapshots (
  id bigint generated always as identity primary key,
  taken_at timestamptz not null default now(),
  data jsonb not null
);
revoke all on backup.snapshots from public, anon, authenticated;

create or replace function backup.take_snapshot() returns void
language plpgsql security definer set search_path = '' as $$
declare
  t text;
  payload jsonb := '{}'::jsonb;
  rows jsonb;
begin
  foreach t in array array[
    'profiles','tasks','books','media','habits','habit_logs','goals','projects',
    'prayers','day_logs','umr_logs','reviews','tags','templates','telegram_links'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('select coalesce(jsonb_agg(x), ''[]''::jsonb) from public.%I x', t) into rows;
      payload := payload || jsonb_build_object(t, rows);
    end if;
  end loop;
  insert into backup.snapshots (data) values (payload);
  delete from backup.snapshots
   where id not in (select id from backup.snapshots order by taken_at desc limit 8);
end;
$$;
revoke all on function backup.take_snapshot() from public, anon, authenticated;

select cron.schedule('qalamchi-weekly-backup', '0 22 * * 6', $$select backup.take_snapshot()$$);
