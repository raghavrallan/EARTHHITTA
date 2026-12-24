-- Phase 3 PR 3D.4 — newsletter unsubscribe timestamp.
-- Additive only: nullable unsubscribed_at on newsletter_subscribers.
-- Does not change insert/select RLS. No public UPDATE policy (unsubscribe
-- is performed server-side with the service-role client after signed-token
-- verification). Local/CI until the owner applies on hosted.

alter table public.newsletter_subscribers
  add column if not exists unsubscribed_at timestamptz;

comment on column public.newsletter_subscribers.unsubscribed_at is
  'Set when the subscriber opts out via the signed-token unsubscribe route; null means active.';
