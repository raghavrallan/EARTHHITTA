-- Checkout hardening: fix race conditions, improve validation, security tightening
-- DO NOT APPLY TO HOSTED - for review only

-- =============================================================================
-- FIX #1 & #2: place_order cart locking and re-read issues
-- =============================================================================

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
  v_items_count integer;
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

  -- Lock cart row to prevent concurrent order creation
  select id into v_cart 
  from public.carts 
  where user_id = v_user
  for update;
  
  if v_cart is null then
    raise exception 'Your bag is empty';
  end if;

  select email into v_email from public.profiles where id = v_user;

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

-- =============================================================================
-- FIX #6: Prevent cancelling paid orders or orders with shipments
-- =============================================================================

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
  v_has_shipment boolean;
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
  
  -- Prevent cancelling paid orders (refund required)
  if v_payment_status = 'paid' then
    raise exception 'This order is paid and cannot be cancelled. Contact support for a refund.';
  end if;
  
  -- Check if shipment exists
  select exists(select 1 from public.shipments where order_id = p_order) into v_has_shipment;
  if v_has_shipment then
    raise exception 'This order has a shipment and cannot be cancelled. Contact support.';
  end if;

  update public.products p
  set stock = p.stock + i.quantity
  from public.order_items i
  where i.order_id = p_order
    and i.product_id = p.id;

  update public.orders set status = 'cancelled' where id = p_order;
end;
$$;

-- =============================================================================
-- FIX #7: Atomic upsert for addToCart to prevent unique violations
-- =============================================================================

create or replace function public.upsert_cart_item(
  p_cart_id uuid,
  p_product_id uuid,
  p_add_quantity integer
)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_new_quantity integer;
  v_stock integer;
  v_published boolean;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in to keep a bag';
  end if;
  
  -- Verify cart ownership
  if not exists (
    select 1 from public.carts 
    where id = p_cart_id and user_id = (select auth.uid())
  ) then
    raise exception 'Cart not found';
  end if;
  
  if p_add_quantity < 1 or p_add_quantity > 10 then
    raise exception 'Invalid quantity';
  end if;

  -- Atomic upsert with cap at 10
  insert into public.cart_items (cart_id, product_id, quantity)
  values (p_cart_id, p_product_id, p_add_quantity)
  on conflict (cart_id, product_id)
  do update set quantity = least(10, cart_items.quantity + excluded.quantity)
  returning quantity, product_id into v_new_quantity, p_product_id;

  if v_new_quantity > 10 then
    raise exception 'A bag holds at most 10 of one formulation';
  end if;

  -- Validate against stock
  select stock, published into v_stock, v_published
  from public.products
  where id = p_product_id;

  if not found or v_published is not true then
    raise exception 'This formulation is not available';
  end if;

  if v_new_quantity > v_stock then
    -- Rollback by deleting or capping
    delete from public.cart_items 
    where cart_id = p_cart_id and product_id = p_product_id;
    raise exception 'Only % left in this batch', v_stock;
  end if;
end;
$$;

-- =============================================================================
-- HARDENING: Revoke unnecessary grants
-- =============================================================================

-- Functions that should only be called by authenticated users
revoke all on function public.cart_quote() from anon;
revoke all on function public.cancel_order(uuid) from anon;
revoke all on function public.fulfill_order(uuid) from anon;
revoke all on function public.submit_review(uuid, integer, text, text) from anon;
revoke all on function public.delete_review(uuid) from anon;
revoke all on function public.set_customer_role(uuid, text) from anon;
revoke all on function public.increment_cart_quantity(uuid, integer) from anon;

-- Internal functions
revoke all on function public.quote_amounts(integer) from anon;
revoke all on function public.quote_amounts(integer) from authenticated;
revoke all on function public.handle_new_user() from anon;
revoke all on function public.handle_new_user() from authenticated;

-- New functions
revoke all on function public.upsert_cart_item(uuid, uuid, integer) from public;
revoke all on function public.upsert_cart_item(uuid, uuid, integer) from anon;
grant execute on function public.upsert_cart_item(uuid, uuid, integer) to authenticated;

-- Table hardening: Revoke DML from anon where RLS already blocks
revoke insert, update, delete, truncate on public.profiles from anon;
revoke insert, update, delete, truncate on public.carts from anon;
revoke insert, update, delete, truncate on public.cart_items from anon;
revoke insert, update, delete, truncate on public.orders from anon;
revoke insert, update, delete, truncate on public.order_items from anon;
revoke insert, update, delete, truncate on public.product_reviews from anon;

-- Profiles: Restrict UPDATE to only full_name (role changes via set_customer_role)
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- =============================================================================
-- HARDENING: Cast to bigint in quote_amounts to prevent overflow
-- =============================================================================

create or replace function public.quote_amounts(p_subtotal integer)
returns table (shipping_cents integer, tax_cents integer, total_cents integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    case
      when p_subtotal <= 0 then 0
      when p_subtotal >= s.free_shipping_threshold_cents then 0
      else s.shipping_cents
    end,
    case
      when p_subtotal <= 0 then 0
      else cast((cast(p_subtotal as bigint) * s.tax_rate_bps) / 10000 as integer)
    end,
    p_subtotal
      + case
          when p_subtotal <= 0 then 0
          when p_subtotal >= s.free_shipping_threshold_cents then 0
          else s.shipping_cents
        end
      + case
          when p_subtotal <= 0 then 0
          else cast((cast(p_subtotal as bigint) * s.tax_rate_bps) / 10000 as integer)
        end
  from public.store_settings s
  where s.id = 1;
$$;

-- Revoke access on quote_amounts (internal use only)
revoke all on function public.quote_amounts(integer) from public;
revoke all on function public.quote_amounts(integer) from anon;
revoke all on function public.quote_amounts(integer) from authenticated;

