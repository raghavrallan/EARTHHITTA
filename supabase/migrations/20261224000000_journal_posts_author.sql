-- Nullable essay byline for Stitch article parity. Pages treat null as no author line.
alter table public.journal_posts
  add column author text;
