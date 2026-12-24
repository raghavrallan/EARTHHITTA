-- Phase 3 Wave 3B PR 3B.4: best-effort order_expired enqueue inside expire_stale_orders.
-- Keeps the same return shape (expired_count). Paid orders are never selected.
-- Email enqueue failures are swallowed so expiry + stock restore always commit.
-- Idempotency key: order:{id}:expired (matches lib/email/hooks.ts).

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
  'Expires placed orders that have been unpaid or failed for 30+ minutes, restores stock once (expired_at), and best-effort enqueues order:{id}:expired into email_outbox. Paid orders are never touched. Idempotent. Service role only.';
