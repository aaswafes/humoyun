-- Where to read a book: a free PDF, an archive.org page, a library loan.
-- Shown as "Open to read" in the book sheet. No policy change: books keeps
-- its single auth.uid() = user_id policy.
alter table public.books add column if not exists source_url text;
