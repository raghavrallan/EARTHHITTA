-- Transactional email outbox (Phase 3 Wave 3B PR 3B.1).
-- Schema + admin-select RLS + service-role idempotent enqueue.
-- Provider adapter (3B.2), cron runner (3B.3), and order/payment hooks (3B.4–3B.5) come later.

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  template text not null check (length(trim(template)) > 0),
  to_email text not null check (length(trim(to_email)) > 0),
  order_id uuid references public.orders (id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (
    status in ('queued', 'processing', 'sent', 'failed')
  ),
  attempts integer not null default 0 check (attempts >= 0),
  idempotency_key text not null unique check (length(trim(idempotency_key)) > 0),
  last_error text,
  run_after timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index email_outbox_claim_idx
  on public.email_outbox (status, run_after)
  where status = 'queued';

create index email_outbox_order_id_idx
  on public.email_outbox (order_id)
  where order_id is not null;

comment on table public.email_outbox is
  'Transactional email outbox. Service-role enqueue only; admin select via is_admin(). Runner/hooks land in later 3B PRs.';

comment on column public.email_outbox.idempotency_key is
  'Unique enqueue key (e.g. order:{id}:confirmation). Duplicate enqueue returns the existing row id.';

comment on column public.email_outbox.status is
  'queued | processing | sent | failed. Claim/retry runner (3B.3) advances these.';

alter table public.email_outbox enable row level security;

-- Admin-select only. No insert/update/delete policies for authenticated or anon.
create policy email_outbox_admin_select on public.email_outbox
  for select to authenticated
  using ((select public.is_admin()));

grant select on public.email_outbox to authenticated;
revoke all on public.email_outbox from anon;
revoke insert, update, delete on public.email_outbox from authenticated;

-- Idempotent enqueue: insert or return existing id for the same idempotency_key.
-- Single overload only; service_role execute; PUBLIC/anon/authenticated revoked.
create or replace function public.enqueue_email_outbox(
  p_template text,
  p_to_email text,
  p_idempotency_key text,
  p_order_id uuid default null,
  p_payload jsonb default '{}'::jsonb,
  p_run_after timestamptz default now()
)
returns uuid
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if p_template is null or length(trim(p_template)) = 0 then
    raise exception 'template is required';
  end if;
  if p_to_email is null or length(trim(p_to_email)) = 0 then
    raise exception 'to_email is required';
  end if;
  if p_idempotency_key is null or length(trim(p_idempotency_key)) = 0 then
    raise exception 'idempotency_key is required';
  end if;

  insert into public.email_outbox (
    template,
    to_email,
    order_id,
    payload,
    idempotency_key,
    run_after
  )
  values (
    trim(p_template),
    trim(p_to_email),
    p_order_id,
    coalesce(p_payload, '{}'::jsonb),
    trim(p_idempotency_key),
    coalesce(p_run_after, now())
  )
  on conflict (idempotency_key) do nothing
  returning id into v_id;

  if v_id is not null then
    return v_id;
  end if;

  select id into v_id
  from public.email_outbox
  where idempotency_key = trim(p_idempotency_key);

  if v_id is null then
    raise exception 'enqueue_email_outbox could not resolve idempotency_key';
  end if;

  return v_id;
end;
$$;

comment on function public.enqueue_email_outbox(text, text, text, uuid, jsonb, timestamptz) is
  'Service-role-only idempotent enqueue into email_outbox. Duplicate idempotency_key returns the existing row id without inserting.';

revoke all on function public.enqueue_email_outbox(text, text, text, uuid, jsonb, timestamptz) from public;
revoke all on function public.enqueue_email_outbox(text, text, text, uuid, jsonb, timestamptz) from anon;
revoke all on function public.enqueue_email_outbox(text, text, text, uuid, jsonb, timestamptz) from authenticated;
grant execute on function public.enqueue_email_outbox(text, text, text, uuid, jsonb, timestamptz) to service_role;
