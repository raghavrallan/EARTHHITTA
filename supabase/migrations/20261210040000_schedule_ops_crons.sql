-- =============================================================================
-- MIGRATION: Schedule ops crons with pg_cron + pg_net
-- =============================================================================
-- This migration schedules two background jobs using pg_cron and pg_net:
-- 1. expire_stale_orders: Runs every 15 minutes, calls the SQL function directly
-- 2. ops_jobs: Runs every minute, hits /api/ops/jobs HTTP endpoint
--
-- Secrets are stored in vault.secrets and read via vault.decrypted_secrets.
-- Required secrets:
--   - earthhitta_site_url: Production site URL (e.g., 'https://earthhitta.vercel.app')
--   - earthhitta_cron_secret: Bearer token matching CRON_SECRET env var in Vercel
--
-- To create secrets (run once in SQL Editor with service role):
--   select vault.create_secret('https://your-production-url.vercel.app', 'earthhitta_site_url');
--   select vault.create_secret('your-random-secure-cron-secret', 'earthhitta_cron_secret');
--
-- This migration is idempotent and safe to re-run.
-- =============================================================================

-- Enable required extensions
-- Note: pg_cron must be in pg_catalog schema per extension requirements
create extension if not exists pg_cron;

-- pg_net may not be available on all systems; stub is created in bootstrap
do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net extension not available - using stub (net.http_post should be pre-created)';
end $$;

-- Grant necessary permissions for pg_cron to access vault
grant usage on schema vault to postgres;
grant execute on function vault.decrypted_secrets to postgres;

-- =============================================================================
-- Job 1: Expire stale orders (every 15 minutes)
-- =============================================================================

do $migration$
declare
  v_jobid bigint;
begin
  -- Unschedule if already exists (idempotency)
  select jobid into v_jobid
  from cron.job
  where jobname = 'earthhitta-expire-stale-orders';
  
  if v_jobid is not null then
    perform cron.unschedule(v_jobid);
  end if;

  -- Schedule the job: call expire_stale_orders() directly in SQL
  perform cron.schedule(
    'earthhitta-expire-stale-orders',
    '*/15 * * * *',
    $cron$select public.expire_stale_orders();$cron$
  );
end $migration$;

-- =============================================================================
-- Job 2: Process ops jobs (every minute)
-- =============================================================================

do $migration$
declare
  v_jobid bigint;
begin
  -- Unschedule if already exists (idempotency)
  select jobid into v_jobid
  from cron.job
  where jobname = 'earthhitta-ops-jobs';
  
  if v_jobid is not null then
    perform cron.unschedule(v_jobid);
  end if;

  -- Schedule the job: HTTP POST to /api/ops/jobs with secrets from vault
  perform cron.schedule(
    'earthhitta-ops-jobs',
    '* * * * *',
    $cron$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'earthhitta_site_url') || '/api/ops/jobs',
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

-- =============================================================================
-- Verification queries (run manually to check status)
-- =============================================================================

-- View scheduled jobs:
-- select jobid, jobname, schedule, command from cron.job where jobname like 'earthhitta-%';

-- View recent job runs:
-- select jobid, runid, job_pid, status, return_message, start_time, end_time
-- from cron.job_run_details
-- where jobid in (select jobid from cron.job where jobname like 'earthhitta-%')
-- order by start_time desc limit 20;

-- View HTTP responses (for ops_jobs):
-- select id, status_code, content, created
-- from net._http_response
-- order by created desc limit 20;

-- Manually trigger expiry (for testing):
-- select public.expire_stale_orders();

-- Unschedule jobs (if needed):
-- select cron.unschedule(jobid) from cron.job where jobname = 'earthhitta-expire-stale-orders';
-- select cron.unschedule(jobid) from cron.job where jobname = 'earthhitta-ops-jobs';
