-- Nullable PDP ritual walkthrough. Shape is validated in app code (zod).
-- Expected jsonb object:
-- {
--   "title": text,
--   "intro": text,
--   "steps": [ { "number": text, "title": text, "body": text } ]
-- }

alter table public.products
  add column ritual_steps jsonb;
