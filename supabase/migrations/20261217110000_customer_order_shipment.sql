-- Customer order tracking: return only status, courier, and awb for an order
-- owned by auth.uid(). Prefer this narrow RPC over an owner select policy on
-- shipments (which would expose last_error and label_url). Leave shipments_admin
-- unchanged. Fixed search_path; PUBLIC execute revoked; authenticated only.

create or replace function public.get_own_order_shipment(p_order uuid)
returns table (status text, courier text, awb text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return query
  select s.status, s.courier, s.awb
  from public.shipments s
  inner join public.orders o on o.id = s.order_id
  where s.order_id = p_order
    and o.user_id = (select auth.uid())
  order by s.created_at desc
  limit 1;
end;
$$;

comment on function public.get_own_order_shipment(uuid) is
  'Owner-only shipment tracking for one order: status, courier, and awb only (latest created_at). Never returns last_error or label_url.';

revoke all on function public.get_own_order_shipment(uuid) from public;
revoke all on function public.get_own_order_shipment(uuid) from anon;
grant execute on function public.get_own_order_shipment(uuid) to authenticated;
