-- Monthly habit cadence (2026-12-21). Days of the month 1–31 for
-- cadence = 'monthly'; 29–31 fall on the last day of a shorter month.
-- Applied to production as migration `habits_monthly_cadence`.
alter table public.habits add column if not exists month_days smallint[] not null default '{}';
