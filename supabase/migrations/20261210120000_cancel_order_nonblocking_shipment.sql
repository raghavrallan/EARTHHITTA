-- B3 option (b): unpaid placed orders may cancel when the only shipment is
-- pre-booking (queued/failed with null awb). Paid orders stay non-cancellable.
-- Replaces cancel_order; do not edit older migration files.

create or replace function public.cancel_order(p_order uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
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
  'Cancel a placed unpaid order. Allows a pre-booking shipment (queued/failed, null awb), marks it cancelled, restores stock. Owner or admin.';

revoke all on function public.cancel_order(uuid) from public;
revoke all on function public.cancel_order(uuid) from anon;
grant execute on function public.cancel_order(uuid) to authenticated;
