-- Post-ship returns: admin confirms return, restores stock once, excludes from revenue.
-- Shiprocket RTO only sets shipments.status = 'returned'; stock restore waits for this RPC.
-- Do not edit cancel_order; paid cancel remains refused.

alter table public.orders
  add column if not exists returned_at timestamptz null;

comment on column public.orders.returned_at is
  'Set when an admin confirms a post-ship return via mark_order_returned. Idempotency guard for stock restore; excluded from paid revenue.';

create or replace function public.mark_order_returned(p_order uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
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
  'Admin-only post-ship return confirmation. Sets orders.returned_at, marks eligible shipments returned, restores order_items stock once. Second call is a no-op.';

revoke all on function public.mark_order_returned(uuid) from public;
revoke all on function public.mark_order_returned(uuid) from anon;
grant execute on function public.mark_order_returned(uuid) to authenticated;

-- Keep product_units_sold aligned with isPaidRevenueOrder (exclude returned).
create or replace function public.product_units_sold()
returns table (product_id uuid, units bigint)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an administrator can read units sold';
  end if;

  return query
  select oi.product_id, sum(oi.quantity)::bigint as units
  from public.order_items oi
  inner join public.orders o on o.id = oi.order_id
  where o.payment_status = 'paid'
    and o.status is distinct from 'cancelled'
    and o.returned_at is null
    and oi.product_id is not null
  group by oi.product_id;
end;
$$;

comment on function public.product_units_sold() is
  'Admin-only units sold per product on paid non-cancelled non-returned orders (same isPaidRevenueOrder rule as desk revenue / spentCents). Used by the formulations desk.';
