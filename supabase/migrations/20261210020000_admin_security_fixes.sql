-- Admin security fixes from audit
-- DO NOT APPLY TO HOSTED - for review only

-- =============================================================================
-- BUG-004: fulfill_order must check payment status
-- =============================================================================

create or replace function public.fulfill_order(p_order uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_status text;
  v_payment_status text;
begin
  if not public.is_admin() then
    raise exception 'Only an administrator can fulfill an order';
  end if;

  select status, payment_status 
  into v_status, v_payment_status
  from public.orders 
  where id = p_order 
  for update;
  
  if not found then
    raise exception 'Order not found';
  end if;
  
  if v_status is distinct from 'placed' then
    raise exception 'Only a placed order can be fulfilled';
  end if;
  
  -- NEW: Check payment status before fulfillment
  if v_payment_status is distinct from 'paid' then
    raise exception 'Only a paid order can be fulfilled. Payment status is %.', v_payment_status;
  end if;

  update public.orders set status = 'fulfilled' where id = p_order;
end;
$$;

comment on function public.fulfill_order is 
  'Mark order as fulfilled. Admin only. Order must be placed and paid.';

