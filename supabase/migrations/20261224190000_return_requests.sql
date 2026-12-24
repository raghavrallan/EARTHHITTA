-- Phase 3 Wave 3C PR 3C.4 — customer return-request intake + admin queue.
-- Separate table; never overload profiles/orders (Owner decision 1).
-- Stock restore ONLY via mark_order_returned (3A.4); complete RPC calls it once.
-- Delivery window uses shipments.status = 'delivered' and shipments.updated_at
-- (no orders.delivered_at column; sync_tracking stops once delivered, so updated_at holds).
-- Local/CI until the owner applies on hosted Supabase (do not db push from this PR).

create table public.return_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reason text not null,
  status text not null default 'open'
    check (status in ('open', 'approved', 'rejected', 'completed')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint return_requests_reason_len_chk check (
    char_length(btrim(reason)) between 1 and 1000
  ),
  constraint return_requests_admin_note_len_chk check (
    admin_note is null or char_length(admin_note) <= 1000
  )
);

-- Max one open request per order.
create unique index return_requests_one_open_per_order_idx
  on public.return_requests (order_id)
  where (status = 'open');

create index return_requests_user_created_idx
  on public.return_requests (user_id, created_at desc);

create index return_requests_status_created_idx
  on public.return_requests (status, created_at desc);

create index return_requests_order_created_idx
  on public.return_requests (order_id, created_at desc);

comment on table public.return_requests is
  'Customer return intake + admin queue. Stock restore only via mark_order_returned on complete.';

comment on column public.return_requests.reason is
  'Customer reason; trimmed length 1..1000.';

comment on column public.return_requests.admin_note is
  'Optional admin note; length ≤1000 when set. Customers insert with null.';

comment on column public.return_requests.status is
  'open → approved|rejected; approved → rejected|completed; completed calls mark_order_returned once.';

-- Keep updated_at fresh on row changes.
create or replace function public.set_return_requests_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger return_requests_set_updated_at
  before update on public.return_requests
  for each row
  execute function public.set_return_requests_updated_at();

alter table public.return_requests enable row level security;

-- Owner select. Anon has zero policies.
create policy return_requests_select_own on public.return_requests
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- Admin select (is_admin). Separate command so policies do not overlap.
create policy return_requests_select_admin on public.return_requests
  for select to authenticated
  using ((select public.is_admin()));

-- Customer insert only: own user_id, status open, no admin fields,
-- paid + shipment delivered within 7 days of shipments.updated_at, not already returned,
-- and no approved/completed request on the order (open duplicates → unique index).
create policy return_requests_insert_own on public.return_requests
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'open'
    and admin_note is null
    and resolved_at is null
    and exists (
      select 1
      from public.orders o
      where o.id = order_id
        and o.user_id = (select auth.uid())
        and o.payment_status = 'paid'
        and o.returned_at is null
        and exists (
          select 1
          from public.shipments s
          where s.order_id = o.id
            and s.status = 'delivered'
            and s.updated_at >= (timezone('utc', now()) - interval '7 days')
        )
    )
    and not exists (
      select 1
      from public.return_requests existing
      where existing.order_id = order_id
        and existing.status in ('approved', 'completed')
    )
  );

-- No customer UPDATE/DELETE. Admin mutations go through SECURITY DEFINER RPCs below.

grant select, insert on public.return_requests to authenticated;
revoke all on public.return_requests from anon;
revoke update, delete on public.return_requests from authenticated;

-- Extend owner shipment RPC with updated_at so the account UI can compute the 7-day window
-- without a customer select on shipments (still never returns last_error / label_url).
-- DROP required: CREATE OR REPLACE cannot change the RETURNS TABLE shape.
drop function if exists public.get_own_order_shipment(uuid);

create function public.get_own_order_shipment(p_order uuid)
returns table (status text, courier text, awb text, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  return query
  select s.status, s.courier, s.awb, s.updated_at
  from public.shipments s
  inner join public.orders o on o.id = s.order_id
  where s.order_id = p_order
    and o.user_id = (select auth.uid())
  order by s.created_at desc
  limit 1;
end;
$$;

comment on function public.get_own_order_shipment(uuid) is
  'Owner-only shipment tracking for one order: status, courier, awb, and updated_at (latest created_at). Never returns last_error or label_url. updated_at when status=delivered is the 7-day return window anchor.';

revoke all on function public.get_own_order_shipment(uuid) from public;
revoke all on function public.get_own_order_shipment(uuid) from anon;
grant execute on function public.get_own_order_shipment(uuid) to authenticated;

-- Admin: open → approved
create or replace function public.approve_return_request(
  p_request_id uuid,
  p_admin_note text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text;
  v_now timestamptz := timezone('utc', now());
  v_note text := nullif(btrim(coalesce(p_admin_note, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Only an administrator can approve a return request';
  end if;
  if p_request_id is null then
    raise exception 'Return request id is required';
  end if;
  if v_note is not null and char_length(v_note) > 1000 then
    raise exception 'Admin note must be at most 1000 characters';
  end if;

  select status into v_status
  from public.return_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Return request not found';
  end if;

  if v_status = 'approved' then
    return jsonb_build_object('ok', true, 'already', true, 'status', 'approved');
  end if;

  if v_status is distinct from 'open' then
    raise exception 'Only an open return request can be approved';
  end if;

  update public.return_requests
  set status = 'approved',
      admin_note = coalesce(v_note, admin_note),
      updated_at = v_now
  where id = p_request_id;

  return jsonb_build_object('ok', true, 'already', false, 'status', 'approved');
end;
$$;

comment on function public.approve_return_request(uuid, text) is
  'Admin-only: open → approved. Idempotent when already approved.';

revoke all on function public.approve_return_request(uuid, text) from public;
revoke all on function public.approve_return_request(uuid, text) from anon;
grant execute on function public.approve_return_request(uuid, text) to authenticated;

-- Admin: open|approved → rejected
create or replace function public.reject_return_request(
  p_request_id uuid,
  p_admin_note text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text;
  v_now timestamptz := timezone('utc', now());
  v_note text := nullif(btrim(coalesce(p_admin_note, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Only an administrator can reject a return request';
  end if;
  if p_request_id is null then
    raise exception 'Return request id is required';
  end if;
  if v_note is not null and char_length(v_note) > 1000 then
    raise exception 'Admin note must be at most 1000 characters';
  end if;

  select status into v_status
  from public.return_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Return request not found';
  end if;

  if v_status = 'rejected' then
    return jsonb_build_object('ok', true, 'already', true, 'status', 'rejected');
  end if;

  if v_status not in ('open', 'approved') then
    raise exception 'Only an open or approved return request can be rejected';
  end if;

  update public.return_requests
  set status = 'rejected',
      admin_note = coalesce(v_note, admin_note),
      resolved_at = v_now,
      updated_at = v_now
  where id = p_request_id;

  return jsonb_build_object('ok', true, 'already', false, 'status', 'rejected');
end;
$$;

comment on function public.reject_return_request(uuid, text) is
  'Admin-only: open|approved → rejected. Sets resolved_at. Idempotent when already rejected.';

revoke all on function public.reject_return_request(uuid, text) from public;
revoke all on function public.reject_return_request(uuid, text) from anon;
grant execute on function public.reject_return_request(uuid, text) to authenticated;

-- Admin: approved → completed, calling mark_order_returned once in the same transaction.
create or replace function public.complete_return_request(
  p_request_id uuid,
  p_admin_note text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text;
  v_order_id uuid;
  v_now timestamptz := timezone('utc', now());
  v_note text := nullif(btrim(coalesce(p_admin_note, '')), '');
  v_mark jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only an administrator can complete a return request';
  end if;
  if p_request_id is null then
    raise exception 'Return request id is required';
  end if;
  if v_note is not null and char_length(v_note) > 1000 then
    raise exception 'Admin note must be at most 1000 characters';
  end if;

  select status, order_id into v_status, v_order_id
  from public.return_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Return request not found';
  end if;

  if v_status = 'completed' then
    return jsonb_build_object(
      'ok', true,
      'already', true,
      'status', 'completed',
      'order_id', v_order_id
    );
  end if;

  if v_status is distinct from 'approved' then
    raise exception 'Only an approved return request can be completed';
  end if;

  -- Stock restore exactly once via 3A.4 (idempotent on orders.returned_at).
  v_mark := public.mark_order_returned(v_order_id);

  update public.return_requests
  set status = 'completed',
      admin_note = coalesce(v_note, admin_note),
      resolved_at = v_now,
      updated_at = v_now
  where id = p_request_id;

  return jsonb_build_object(
    'ok', true,
    'already', false,
    'status', 'completed',
    'order_id', v_order_id,
    'mark_order_returned', v_mark
  );
end;
$$;

comment on function public.complete_return_request(uuid, text) is
  'Admin-only: approved → completed. Calls mark_order_returned once in the same transaction so stock restores only via 3A.4. Idempotent when already completed.';

revoke all on function public.complete_return_request(uuid, text) from public;
revoke all on function public.complete_return_request(uuid, text) from anon;
grant execute on function public.complete_return_request(uuid, text) to authenticated;
