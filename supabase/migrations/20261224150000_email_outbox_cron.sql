-- =============================================================================
-- MIGRATION: Email outbox claim RPC + pg_cron runner (Phase 3 Wave 3B PR 3B.3)
-- =============================================================================
-- Atomic claim for due queued email_outbox rows + schedule earthhitta-email-outbox
-- to hit GET/POST /api/ops/email every minute (same vault secret names as ops jobs).
--
-- Attempt contract (matches lib/email/outbox.ts sendOutboxRow):
--   claim increments attempts and sets status = 'processing'
--   sendOutboxRow treats processing.attempts as the post-claim count (no second bump)
--   5th failure marks failed; otherwise re-queues with 60s run_after backoff
--
-- Vault secret names (never values):
--   - earthhitta_site_url
--   - earthhitta_cron_secret  (must match Vercel CRON_SECRET)
--
-- This migration is idempotent and safe to re-run.
-- =============================================================================

-- Extensions already enabled by 20261210050000_schedule_ops_crons.sql; re-assert for local CI.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

grant usage on schema vault to postgres;

-- -----------------------------------------------------------------------------
-- claim_email_outbox: FOR UPDATE SKIP LOCKED batch claim (service_role only)
-- -----------------------------------------------------------------------------
-- Single overload only. Batch size clamped 1..10 (Vercel Hobby timeout).
-- Drop any prior overload signatures before create so none are left behind.

drop function if exists public.claim_email_outbox(integer);

create or replace function public.claim_email_outbox(
  p_batch_size integer default 10
)
returns setof public.email_outbox
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
begin
  return query
  with picked as (
    select id
    from public.email_outbox
    where status = 'queued'
      and run_after <= now()
      and attempts < 5
    order by run_after, created_at
    for update skip locked
    limit greatest(1, least(coalesce(p_batch_size, 10), 10))
  )
  update public.email_outbox as outbox
  set status = 'processing',
      attempts = outbox.attempts + 1
  from picked
  where outbox.id = picked.id
  returning outbox.*;
end;
$$;

comment on function public.claim_email_outbox(integer) is
  'Service-role-only atomic claim of due queued email_outbox rows (FOR UPDATE SKIP LOCKED). Sets status=processing and increments attempts once. Batch size clamped 1..10.';

revoke all on function public.claim_email_outbox(integer) from public;
revoke all on function public.claim_email_outbox(integer) from anon;
revoke all on function public.claim_email_outbox(integer) from authenticated;
grant execute on function public.claim_email_outbox(integer) to service_role;

-- -----------------------------------------------------------------------------
-- pg_cron: earthhitta-email-outbox every minute → /api/ops/email
-- -----------------------------------------------------------------------------

do $migration$
declare
  v_jobid bigint;
begin
  -- Unschedule if already exists (idempotency)
  select jobid into v_jobid
  from cron.job
  where jobname = 'earthhitta-email-outbox';

  if v_jobid is not null then
    perform cron.unschedule(v_jobid);
  end if;

  perform cron.schedule(
    'earthhitta-email-outbox',
    '* * * * *',
    $cron$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'earthhitta_site_url') || '/api/ops/email',
        headers := jsonb_build_object(
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'earthhitta_cron_secret'),
          'Content-Type', 'application/json'
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 30000
      );
    $cron$
  );
end $migration$;
