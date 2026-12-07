alter table public.products
  add column weight_grams integer not null default 250 check (weight_grams between 1 and 20000);

alter table public.orders
  add column phone text,
  add column payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid', 'failed')),
  add column razorpay_order_id text unique,
  add column razorpay_payment_id text;

create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  provider text not null default 'shiprocket',
  provider_order_id text,
  awb text,
  courier text,
  status text not null default 'queued' check (
    status in ('queued', 'booked', 'in_transit', 'delivered', 'returned', 'cancelled', 'failed')
  ),
  courier_status text,
  label_url text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ops_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('book_shipment', 'sync_tracking')),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  run_after timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0 and attempts <= 20),
  last_error text,
  locked_at timestamptz,
  created_at timestamptz not null default now()
);

create index ops_jobs_ready_idx on public.ops_jobs (run_after) where status = 'queued';
create index shipments_status_idx on public.shipments (status);

alter table public.shipments enable row level security;
alter table public.ops_jobs enable row level security;

create policy shipments_admin on public.shipments
  for select to authenticated
  using ((select public.is_admin()));

create policy ops_jobs_admin on public.ops_jobs
  for select to authenticated
  using ((select public.is_admin()));

create or replace function public.enqueue_ops_job(
  p_kind text,
  p_payload jsonb,
  p_run_after timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_kind not in ('book_shipment', 'sync_tracking') then
    raise exception 'Unknown job';
  end if;
  insert into public.ops_jobs (kind, payload, run_after)
  values (p_kind, coalesce(p_payload, '{}'::jsonb), coalesce(p_run_after, now()))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.claim_ops_jobs(p_limit integer)
returns setof public.ops_jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with picked as (
    select id
    from public.ops_jobs
    where status = 'queued'
      and run_after <= now()
      and attempts < 5
    order by created_at
    for update skip locked
    limit greatest(1, least(coalesce(p_limit, 10), 25))
  )
  update public.ops_jobs as job
  set status = 'running',
      locked_at = now(),
      attempts = job.attempts + 1
  from picked
  where job.id = picked.id
  returning job.*;
end;
$$;

revoke all on function public.enqueue_ops_job(text, jsonb, timestamptz) from public, anon, authenticated;
revoke all on function public.claim_ops_jobs(integer) from public, anon, authenticated;
grant execute on function public.enqueue_ops_job(text, jsonb, timestamptz) to service_role;
grant execute on function public.claim_ops_jobs(integer) to service_role;
