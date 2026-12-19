-- Prayer-time Telegram briefs (see src/app/api/telegram/brief/route.ts).
--
-- tasks.prayer_slot: the stretch between prayers a task is for, named by
-- the prayer it starts at (fajr = Fajr→Dhuhr … isha = Isha→Fajr).
alter table public.tasks add column if not exists prayer_slot text
  check (prayer_slot in ('fajr','dhuhr','asr','maghrib','isha'));

-- One row per prayer message sent, so each goes out once.
create table if not exists public.telegram_prayer_sent (
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  prayer text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, date, prayer)
);
alter table public.telegram_prayer_sent enable row level security;

-- Every 5 minutes, ask the app whether a prayer has come in for anyone.
-- Vercel Hobby crons run once a day, and prayer times move daily, so the
-- tick lives here. The bearer secret is in Vault as 'prayer_cron_secret'
-- and on Vercel as PRAYER_CRON_SECRET.
create extension if not exists pg_net;
select cron.schedule('qalamchi-prayer-briefs', '*/5 * * * *', $$
  select net.http_get(
    url := 'https://humoyun-os.vercel.app/api/telegram/brief?slot=prayer',
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'prayer_cron_secret')),
    timeout_milliseconds := 30000
  );
$$);

-- Prune the once-only marks after a week.
select cron.schedule('qalamchi-prayer-sent-prune', '15 3 * * *',
  $$ delete from public.telegram_prayer_sent where date < current_date - 7 $$);
