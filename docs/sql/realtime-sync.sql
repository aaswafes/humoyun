-- Live sync between devices: the app subscribes to row changes on these
-- tables (src/lib/store.ts, subscribeRealtime). Row-level security still
-- decides who receives what. Applied 2026-12-17.
alter publication supabase_realtime add table
  public.tasks, public.books, public.media, public.habits, public.habit_logs,
  public.goals, public.projects, public.prayers, public.day_logs,
  public.umr_logs, public.reviews, public.tags, public.profiles;
