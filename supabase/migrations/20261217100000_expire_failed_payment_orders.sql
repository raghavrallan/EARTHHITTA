-- Phase 2 PR3: expire placed + failed (and unpaid) after 30 minutes; restore stock once.
-- Replaces expire_stale_orders with the same signature. No new cron schedule —
-- earthhitta-expire-stale-orders (every 15 min) already calls this function.

create or replace function public.expire_stale_orders()
returns table (expired_count integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cutoff timestamptz;
  v_count integer := 0;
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
    returning id, user_id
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
  )
  select count(*)::integer into v_count from expired_orders;

  return query select v_count;
end;
$$;

revoke all on function public.expire_stale_orders() from public;
revoke all on function public.expire_stale_orders() from anon;
revoke all on function public.expire_stale_orders() from authenticated;
grant execute on function public.expire_stale_orders() to service_role;

comment on function public.expire_stale_orders() is
  'Expires placed orders that have been unpaid or failed for 30+ minutes and restores their stock exactly once (expired_at). Paid orders are never touched. Idempotent. Service role only.';
