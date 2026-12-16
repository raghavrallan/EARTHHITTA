-- Nullable PDP results / efficacy panel. Shape is validated in app code (zod).
-- Expected jsonb object:
-- {
--   "eyebrow": text,
--   "title": text,
--   "intro": text,
--   "attribution": text,
--   "stats": [ { "value": text, "body": text } ]
-- }

alter table public.products
  add column results_panel jsonb;
