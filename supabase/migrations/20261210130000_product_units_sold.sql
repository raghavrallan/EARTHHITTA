-- Admin desk: aggregate units sold in SQL so the products page does not load every order_items row.
-- Counts payment_status = paid and status <> cancelled (same isPaidRevenueOrder rule as desk revenue / spentCents / unitsSold).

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
    and oi.product_id is not null
  group by oi.product_id;
end;
$$;

comment on function public.product_units_sold() is
  'Admin-only units sold per product on paid non-cancelled orders (same isPaidRevenueOrder rule as desk revenue / spentCents). Used by the formulations desk.';

revoke all on function public.product_units_sold() from public;
revoke all on function public.product_units_sold() from anon;
grant execute on function public.product_units_sold() to authenticated;
