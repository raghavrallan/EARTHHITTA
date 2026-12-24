-- Phase 3 Wave 3E PR 3E.1 — Immutable stock_ledger wired into all stock movers.
-- Append-only ledger; same-transaction writes from place/cancel/expire/return + admin adjust.
-- Local/CI until the owner applies on hosted Supabase (do not db push from this PR).
-- Do not edit older migration files.

-- =============================================================================
-- TABLE: stock_ledger
-- =============================================================================

create table public.stock_ledger (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  delta integer not null check (delta <> 0),
  reason text not null check (reason in ('place', 'cancel', 'expire', 'return', 'adjust', 'bulk')),
  order_id uuid references public.orders (id) on delete set null,
  actor text,
  created_at timestamptz not null default now()
);

create index stock_ledger_product_created_idx
  on public.stock_ledger (product_id, created_at desc);

create index stock_ledger_order_id_idx
  on public.stock_ledger (order_id)
  where order_id is not null;

comment on table public.stock_ledger is
  'Append-only inventory deltas. Written only by SECURITY DEFINER stock movers / admin_adjust_product_stock; admin select via is_admin().';

comment on column public.stock_ledger.delta is
  'Signed quantity change. Negative on place; positive on cancel/expire/return; adjust/bulk may be either.';

comment on column public.stock_ledger.reason is
  'place | cancel | expire | return | adjust | bulk.';

comment on column public.stock_ledger.actor is
  'auth.uid text, guest/system/cron/admin sentinel, or optional desk actor label.';

-- =============================================================================
-- RLS & privileges (admin SELECT only; no client INSERT/UPDATE/DELETE)
-- =============================================================================

alter table public.stock_ledger enable row level security;

create policy stock_ledger_admin_select on public.stock_ledger
  for select to authenticated
  using ((select public.is_admin()));

grant select on public.stock_ledger to authenticated;
revoke all on public.stock_ledger from anon;
revoke insert, update, delete on public.stock_ledger from anon, authenticated;

-- =============================================================================
-- Append-only: reject UPDATE except FK order_id ON DELETE SET NULL
-- (product ON DELETE CASCADE still removes rows)
-- =============================================================================

create or replace function public.reject_stock_ledger_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Allow only the internal UPDATE from orders ON DELETE SET NULL.
  -- A manual SET order_id = NULL while the order still exists is rejected.
  if tg_op = 'UPDATE'
     and old.order_id is not null
     and new.order_id is null
     and new.id is not distinct from old.id
     and new.product_id is not distinct from old.product_id
     and new.delta is not distinct from old.delta
     and new.reason is not distinct from old.reason
     and new.actor is not distinct from old.actor
     and new.created_at is not distinct from old.created_at
     and not exists (select 1 from public.orders where id = old.order_id)
  then
    return new;
  end if;

  raise exception 'stock_ledger is append-only';
end;
$$;

create trigger stock_ledger_reject_update
  before update on public.stock_ledger
  for each row
  execute function public.reject_stock_ledger_mutation();

revoke all on function public.reject_stock_ledger_mutation() from public;
revoke all on function public.reject_stock_ledger_mutation() from anon;
revoke all on function public.reject_stock_ledger_mutation() from authenticated;

comment on function public.reject_stock_ledger_mutation() is
  'BEFORE UPDATE trigger body: stock_ledger rows cannot be mutated, except the FK orders ON DELETE SET NULL that nulls order_id only after the order row is gone.';

-- =============================================================================
-- admin_adjust_product_stock — desk / service-role stock set + ledger row
-- =============================================================================

create or replace function public.admin_adjust_product_stock(
  p_product_id uuid,
  p_new_stock integer,
  p_reason text default 'adjust',
  p_actor text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_old_stock integer;
  v_delta integer;
  v_actor text;
begin
  if not public.is_admin() and coalesce(auth.role(), '') is distinct from 'service_role' then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;

  if p_new_stock is null or p_new_stock < 0 then
    raise exception 'Stock cannot be negative';
  end if;

  if p_reason is null or p_reason not in ('adjust', 'bulk') then
    raise exception 'Reason must be adjust or bulk';
  end if;

  select stock into v_old_stock
  from public.products
  where id = p_product_id
  for update;

  if not found then
    raise exception 'Product not found';
  end if;

  v_delta := p_new_stock - v_old_stock;

  update public.products
  set stock = p_new_stock
  where id = p_product_id;

  if v_delta <> 0 then
    v_actor := coalesce(
      nullif(trim(p_actor), ''),
      (select auth.uid())::text,
      'admin'
    );

    insert into public.stock_ledger (product_id, delta, reason, order_id, actor)
    values (p_product_id, v_delta, p_reason, null, v_actor);
  end if;

  return jsonb_build_object(
    'old_stock', v_old_stock,
    'new_stock', p_new_stock,
    'delta', v_delta
  );
end;
$$;

comment on function public.admin_adjust_product_stock(uuid, integer, text, text) is
  'Admin or service_role: set products.stock and append stock_ledger adjust/bulk when delta <> 0. Returns old_stock, new_stock, delta.';

revoke all on function public.admin_adjust_product_stock(uuid, integer, text, text) from public;
revoke all on function public.admin_adjust_product_stock(uuid, integer, text, text) from anon;
grant execute on function public.admin_adjust_product_stock(uuid, integer, text, text) to authenticated, service_role;

-- =============================================================================
-- place_order — preserve behavior; append stock_ledger place rows
-- Latest baseline: 20261210000000_minimum_order_value.sql
-- =============================================================================

create or replace function public.place_order(
  p_full_name text,
  p_line1 text,
  p_city text,
  p_region text,
  p_postal_code text,
  p_country text,
  p_phone text,
  p_idempotency_key text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := (select auth.uid());
  v_cart uuid;
  v_email text;
  v_subtotal integer := 0;
  v_ship integer;
  v_tax integer;
  v_total integer;
  v_order uuid;
  v_items_count integer;
  v_existing_order uuid;
  v_minimum integer;
  r record;
begin
  if v_user is null then
    raise exception 'Sign in to place an order';
  end if;

  -- Opportunistic expiry: clean up stale orders before proceeding
  perform public.expire_stale_orders();

  -- Rate limit check
  perform public.check_order_rate_limit(v_user);

  -- Idempotency: return existing order if key matches
  if p_idempotency_key is not null and p_idempotency_key <> '' then
    select id into v_existing_order
    from public.orders
    where user_id = v_user
      and idempotency_key = p_idempotency_key;

    if v_existing_order is not null then
      return v_existing_order;
    end if;
  end if;

  -- Validate address fields
  if char_length(trim(p_full_name)) < 2
     or char_length(trim(p_line1)) < 3
     or char_length(trim(p_city)) < 2
     or char_length(trim(p_region)) < 2
     or char_length(trim(p_postal_code)) < 3
     or char_length(trim(p_country)) < 2 then
    raise exception 'Complete the delivery address';
  end if;
  if char_length(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')) < 10 then
    raise exception 'Enter a phone number with at least 10 digits';
  end if;

  -- Lock cart row to prevent concurrent order creation
  select id into v_cart
  from public.carts
  where user_id = v_user
  for update;

  if v_cart is null then
    raise exception 'Your bag is empty';
  end if;

  -- Snapshot email from auth.users directly (not profiles)
  select email into v_email
  from auth.users
  where id = v_user;

  if v_email is null then
    -- Fallback to profiles if auth.users email is missing
    select email into v_email
    from public.profiles
    where id = v_user;
  end if;

  -- Validate and calculate with product locks (single read)
  for r in
    select ci.quantity, p.id as product_id, p.name, p.price_cents, p.stock, p.published
    from public.cart_items ci
    join public.products p on p.id = ci.product_id
    where ci.cart_id = v_cart
    order by p.id
    for update of p
  loop
    if r.published is not true then
      raise exception '% is no longer available', r.name;
    end if;
    if r.quantity > r.stock then
      raise exception '% has only % left', r.name, r.stock;
    end if;
    v_subtotal := v_subtotal + r.price_cents * r.quantity;
  end loop;

  if v_subtotal = 0 then
    raise exception 'Your bag is empty';
  end if;

  -- Check minimum order value
  select minimum_order_cents into v_minimum
  from public.store_settings
  where id = 1;

  if v_subtotal < v_minimum then
    raise exception 'Minimum order is ₹%. Add ₹% more to continue.',
      round(v_minimum / 100.0, 2),
      round((v_minimum - v_subtotal) / 100.0, 2);
  end if;

  select q.shipping_cents, q.tax_cents, q.total_cents
    into v_ship, v_tax, v_total
  from public.quote_amounts(v_subtotal) q;

  insert into public.orders (
    user_id, email, full_name, line1, city, region, postal_code, country, phone,
    subtotal_cents, shipping_cents, tax_cents, total_cents, status, idempotency_key
  )
  values (
    v_user, v_email, trim(p_full_name), trim(p_line1), trim(p_city), trim(p_region),
    trim(p_postal_code), trim(p_country), trim(p_phone), v_subtotal, v_ship, v_tax, v_total, 'placed',
    nullif(trim(p_idempotency_key), '')
  )
  returning id into v_order;

  -- Use validated data from first read (locked products prevent changes)
  insert into public.order_items (order_id, product_id, name, quantity, unit_price_cents)
  select v_order, p.id, p.name, ci.quantity, p.price_cents
  from public.cart_items ci
  join public.products p on p.id = ci.product_id
  where ci.cart_id = v_cart
  returning 1 into v_items_count;

  -- Ensure order_items were inserted (catches race condition edge cases)
  if v_items_count is null then
    raise exception 'Order could not be completed. Please try again.';
  end if;

  update public.products p
  set stock = p.stock - ci.quantity
  from public.cart_items ci
  where ci.cart_id = v_cart
    and p.id = ci.product_id;

  insert into public.stock_ledger (product_id, delta, reason, order_id, actor)
  select ci.product_id, -ci.quantity, 'place', v_order, coalesce((select auth.uid())::text, 'guest')
  from public.cart_items ci
  where ci.cart_id = v_cart;

  delete from public.cart_items where cart_id = v_cart;
  return v_order;
end;
$$;

revoke all on function public.place_order(text, text, text, text, text, text, text, text) from public;
revoke all on function public.place_order(text, text, text, text, text, text, text, text) from anon;
grant execute on function public.place_order(text, text, text, text, text, text, text, text) to authenticated;

comment on function public.place_order(text, text, text, text, text, text, text, text) is
  'Place an order with minimum value check, idempotency key support, rate limiting, opportunistic expiry cleanup, and same-txn stock_ledger place rows.';

-- =============================================================================
-- cancel_order — preserve behavior; append stock_ledger cancel rows
-- Latest baseline: 20261210120000_cancel_order_nonblocking_shipment.sql
-- =============================================================================

create or replace function public.cancel_order(p_order uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := (select auth.uid());
  v_owner uuid;
  v_status text;
  v_payment_status text;
  v_has_blocking_shipment boolean;
begin
  if v_user is null then
    raise exception 'Sign in to cancel an order';
  end if;

  select user_id, status, payment_status into v_owner, v_status, v_payment_status
  from public.orders
  where id = p_order
  for update;

  if not found then
    raise exception 'Order not found';
  end if;

  if v_owner is distinct from v_user and not public.is_admin() then
    raise exception 'Order not found';
  end if;

  if v_status is distinct from 'placed' then
    raise exception 'Only a placed order can be cancelled';
  end if;

  -- Paid cancel / refund rule stays first.
  if v_payment_status = 'paid' then
    raise exception 'This order is paid and cannot be cancelled. Contact support for a refund.';
  end if;

  -- Blocking shipment: awb set, or status outside the pre-booking set.
  -- Non-blocking: no row, or awb is null and status in ('queued', 'failed').
  select exists(
    select 1
    from public.shipments
    where order_id = p_order
      and not (awb is null and status in ('queued', 'failed'))
  ) into v_has_blocking_shipment;

  if v_has_blocking_shipment then
    raise exception 'This order has a shipment and cannot be cancelled. Contact support.';
  end if;

  update public.products p
  set stock = p.stock + i.quantity
  from public.order_items i
  where i.order_id = p_order
    and i.product_id = p.id;

  insert into public.stock_ledger (product_id, delta, reason, order_id, actor)
  select i.product_id, i.quantity, 'cancel', p_order, coalesce((select auth.uid())::text, 'system')
  from public.order_items i
  where i.order_id = p_order
    and i.product_id is not null;

  -- Hygiene: clear pre-booking rows so a cancelled order is not left "queued".
  update public.shipments
  set status = 'cancelled',
      updated_at = timezone('utc', now())
  where order_id = p_order
    and awb is null
    and status in ('queued', 'failed');

  update public.orders set status = 'cancelled' where id = p_order;
end;
$$;

comment on function public.cancel_order(uuid) is
  'Cancel a placed unpaid order. Allows a pre-booking shipment (queued/failed, null awb), marks it cancelled, restores stock, appends stock_ledger cancel rows. Owner or admin.';

revoke all on function public.cancel_order(uuid) from public;
revoke all on function public.cancel_order(uuid) from anon;
grant execute on function public.cancel_order(uuid) to authenticated;

-- =============================================================================
-- expire_stale_orders — preserve behavior + email; append stock_ledger expire rows
-- Latest baseline: 20261224160000_expire_stale_orders_email.sql
-- =============================================================================

create or replace function public.expire_stale_orders()
returns table (expired_count integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cutoff timestamptz;
  v_count integer := 0;
  v_ids uuid[] := array[]::uuid[];
  r record;
begin
  -- Orders still placed with unpaid or failed payment, older than 30 minutes.
  -- Paid rows are never selected (WHERE requires unpaid|failed).
  v_cutoff := now() - interval '30 minutes';

  -- UPDATE ... WHERE re-checks status and payment_status under the row lock so a
  -- concurrent payment.captured that already set paid cannot be expired afterward.
  with expired_orders as (
    update public.orders
    set status = 'expired',
        expired_at = now()
    where status = 'placed'
      and payment_status in ('unpaid', 'failed')
      and created_at < v_cutoff
      and expired_at is null
    returning id
  ),
  ledger_written as (
    insert into public.stock_ledger (product_id, delta, reason, order_id, actor)
    select oi.product_id, oi.quantity, 'expire', oi.order_id, 'cron'
    from public.order_items oi
    join expired_orders eo on oi.order_id = eo.id
    where oi.product_id is not null
    returning 1
  ),
  -- Aggregate first: a plain UPDATE ... FROM order_items would apply only one
  -- matching row per product when several expired orders share the same product_id.
  stock_by_product as (
    select oi.product_id, sum(oi.quantity)::integer as qty
    from public.order_items oi
    join expired_orders eo on oi.order_id = eo.id
    group by oi.product_id
  ),
  stock_restored as (
    update public.products p
    set stock = p.stock + s.qty
    from stock_by_product s
    where p.id = s.product_id
    returning 1
  ),
  summary as (
    select
      coalesce(array_agg(id), array[]::uuid[]) as ids,
      count(*)::integer as cnt
    from expired_orders
  )
  select ids, cnt into v_ids, v_count from summary;

  -- Best-effort expired mail. Never raise out of this loop.
  -- Only genuinely expired unpaid/failed rows are in v_ids (paid never expire).
  for r in
    select o.id, o.email, o.full_name, o.id_text
    from public.orders o
    where o.id = any (v_ids)
      and o.status = 'expired'
      and o.payment_status in ('unpaid', 'failed')
  loop
    begin
      perform public.enqueue_email_outbox(
        'order_expired',
        lower(trim(r.email)),
        'order:' || r.id::text || ':expired',
        r.id,
        jsonb_build_object(
          'orderId', r.id::text,
          'orderIdText', coalesce(r.id_text, ''),
          'fullName', coalesce(r.full_name, '')
        )
      );
    exception
      when others then
        null;
    end;
  end loop;

  return query select v_count;
end;
$$;

revoke all on function public.expire_stale_orders() from public;
revoke all on function public.expire_stale_orders() from anon;
revoke all on function public.expire_stale_orders() from authenticated;
grant execute on function public.expire_stale_orders() to service_role;

comment on function public.expire_stale_orders() is
  'Expires placed orders that have been unpaid or failed for 30+ minutes, restores stock once (expired_at), appends stock_ledger expire rows, and best-effort enqueues order:{id}:expired into email_outbox. Paid orders are never touched. Idempotent. Service role only.';

-- =============================================================================
-- mark_order_returned — preserve behavior; append stock_ledger return rows
-- Latest baseline: 20261224130000_mark_order_returned.sql (mark_order_returned only)
-- =============================================================================

create or replace function public.mark_order_returned(p_order uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment_status text;
  v_returned_at timestamptz;
  v_has_eligible_shipment boolean;
  v_now timestamptz := timezone('utc', now());
begin
  if not public.is_admin() then
    raise exception 'Only an administrator can mark an order returned';
  end if;

  select payment_status, returned_at
  into v_payment_status, v_returned_at
  from public.orders
  where id = p_order
  for update;

  if not found then
    raise exception 'Order not found';
  end if;

  -- Idempotent: already confirmed — do not restore stock again.
  if v_returned_at is not null then
    return jsonb_build_object(
      'ok', true,
      'already_returned', true,
      'returned_at', v_returned_at
    );
  end if;

  if v_payment_status is distinct from 'paid' then
    raise exception 'Only a paid order can be marked returned';
  end if;

  select exists(
    select 1
    from public.shipments
    where order_id = p_order
      and status in ('booked', 'in_transit', 'delivered', 'returned')
  ) into v_has_eligible_shipment;

  if not v_has_eligible_shipment then
    raise exception 'Only a shipped order can be marked returned';
  end if;

  -- Same stock restore shape as cancel_order (order_items → products.stock).
  update public.products p
  set stock = p.stock + i.quantity
  from public.order_items i
  where i.order_id = p_order
    and i.product_id = p.id;

  insert into public.stock_ledger (product_id, delta, reason, order_id, actor)
  select i.product_id, i.quantity, 'return', p_order, coalesce((select auth.uid())::text, 'admin')
  from public.order_items i
  where i.order_id = p_order
    and i.product_id is not null;

  update public.shipments
  set status = 'returned',
      updated_at = v_now
  where order_id = p_order
    and status in ('booked', 'in_transit', 'delivered', 'returned');

  update public.orders
  set returned_at = v_now
  where id = p_order;

  return jsonb_build_object(
    'ok', true,
    'already_returned', false,
    'returned_at', v_now
  );
end;
$$;

comment on function public.mark_order_returned(uuid) is
  'Admin-only post-ship return confirmation. Sets orders.returned_at, marks eligible shipments returned, restores order_items stock once, appends stock_ledger return rows. Second call is a no-op.';

revoke all on function public.mark_order_returned(uuid) from public;
revoke all on function public.mark_order_returned(uuid) from anon;
grant execute on function public.mark_order_returned(uuid) to authenticated;
