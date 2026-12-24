-- Phase 3 PR 3G.2: RLS / SECURITY DEFINER hardening follow-up.
-- Static audit of all 41 migrations found:
--   * Every public table enables RLS.
--   * Every SECURITY DEFINER function pins search_path and revokes PUBLIC execute.
--   * Zero unintended function overloads.
-- One hygiene gap: return_requests updated_at trigger helper never revoked
-- PUBLIC/anon/authenticated EXECUTE (sibling helpers in customer_addresses and
-- discount_codes already revoke). Postgres grants EXECUTE to PUBLIC by default;
-- revoke to match the rest of the trigger-helper posture. Does not weaken RLS.

revoke all on function public.set_return_requests_updated_at() from public;
revoke all on function public.set_return_requests_updated_at() from anon;
revoke all on function public.set_return_requests_updated_at() from authenticated;

comment on function public.set_return_requests_updated_at() is
  'BEFORE UPDATE trigger helper for return_requests.updated_at. Invoker with fixed search_path; EXECUTE revoked from PUBLIC/anon/authenticated (3G.2 hardening).';
