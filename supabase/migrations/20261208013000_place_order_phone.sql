-- Delivery phone is part of the order snapshot. The 6-arg place_order is removed.

revoke all on function public.place_order(text, text, text, text, text, text) from public;
revoke all on function public.place_order(text, text, text, text, text, text) from anon;
revoke all on function public.place_order(text, text, text, text, text, text) from authenticated;

drop function public.place_order(text, text, text, text, text, text);

create or replace function public.place_order(
  p_full_name text,
  p_line1 text,
  p_city text,
  p_region text,
  p_postal_code text,
  p_country text,
  p_phone text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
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
  r record;
begin
  if v_user is null then
    raise exception 'Sign in to place an order';
  end if;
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

  select id into v_cart from public.carts where user_id = v_user;
  if v_cart is null then
    raise exception 'Your bag is empty';
  end if;

  select email into v_email from public.profiles where id = v_user;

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

  select q.shipping_cents, q.tax_cents, q.total_cents
    into v_ship, v_tax, v_total
  from public.quote_amounts(v_subtotal) q;

  insert into public.orders (
    user_id, email, full_name, line1, city, region, postal_code, country, phone,
    subtotal_cents, shipping_cents, tax_cents, total_cents, status
  )
  values (
    v_user, v_email, trim(p_full_name), trim(p_line1), trim(p_city), trim(p_region),
    trim(p_postal_code), trim(p_country), trim(p_phone), v_subtotal, v_ship, v_tax, v_total, 'placed'
  )
  returning id into v_order;

  insert into public.order_items (order_id, product_id, name, quantity, unit_price_cents)
  select v_order, p.id, p.name, ci.quantity, p.price_cents
  from public.cart_items ci
  join public.products p on p.id = ci.product_id
  where ci.cart_id = v_cart;

  update public.products p
  set stock = p.stock - ci.quantity
  from public.cart_items ci
  where ci.cart_id = v_cart
    and p.id = ci.product_id;

  delete from public.cart_items where cart_id = v_cart;
  return v_order;
end;
$$;

revoke all on function public.place_order(text, text, text, text, text, text, text) from public;
revoke all on function public.place_order(text, text, text, text, text, text, text) from anon;
revoke all on function public.place_order(text, text, text, text, text, text, text) from authenticated;
revoke all on function public.place_order(text, text, text, text, text, text, text) from service_role;
grant execute on function public.place_order(text, text, text, text, text, text, text) to authenticated;
