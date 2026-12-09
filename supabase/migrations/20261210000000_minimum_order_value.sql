-- Minimum order value and idempotency key improvements

-- =============================================================================
-- Add minimum order value setting
-- =============================================================================

alter table public.store_settings
  add column if not exists minimum_order_cents integer not null default 19900 
    check (minimum_order_cents >= 0);

comment on column public.store_settings.minimum_order_cents is 
  'Minimum subtotal (before shipping and tax) required to place an order, in paise.';

-- Set initial value for existing row
update public.store_settings 
set minimum_order_cents = 19900 
where id = 1 and minimum_order_cents = 0;

-- =============================================================================
-- Update place_order to enforce minimum order value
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

  delete from public.cart_items where cart_id = v_cart;
  return v_order;
end;
$$;

revoke all on function public.place_order(text, text, text, text, text, text, text, text) from public;
revoke all on function public.place_order(text, text, text, text, text, text, text, text) from anon;
grant execute on function public.place_order(text, text, text, text, text, text, text, text) to authenticated;

comment on function public.place_order(text, text, text, text, text, text, text, text) is 
  'Place an order with minimum value check, idempotency key support, rate limiting, and opportunistic expiry cleanup.';

