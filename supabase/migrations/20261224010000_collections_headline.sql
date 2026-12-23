-- Nullable collection page h1 for Stitch parity. Nav keeps using collections.name.
alter table public.collections
  add column headline text;
