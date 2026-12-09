-- Order expiry, idempotency keys, rate limiting, and hardening

-- =============================================================================
-- SCHEMA CHANGES: Idempotency and expiry tracking
-- =============================================================================

-- Add idempotency_key column to orders
alter table public.orders
  add column if not exists idempotency_key text,
  add column if not exists expired_at timestamptz;

-- Add unique constraint for idempotency per user
create unique index if not exists orders_user_idempotency_key_idx 
  on public.orders (user_id, idempotency_key) 
  where idempotency_key is not null;

-- Add index for expiry lookups
create index if not exists orders_status_created_idx 
  on public.orders (status, created_at) 
  where status = 'placed';

-- Add status value for expired orders
alter table public.orders
  drop constraint if exists orders_status_check,
  add constraint orders_status_check 
    check (status in ('placed', 'fulfilled', 'cancelled', 'expired'));

-- Add rate limiting table
create table if not exists public.order_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  attempted_at timestamptz not null default now()
);

create index if not exists order_attempts_user_time_idx 
  on public.order_attempts (user_id, attempted_at desc);

-- =============================================================================
-- HARDENING: Safe foreign key for orders.user_id
-- =============================================================================

-- Drop existing FK and recreate with SET NULL (preserve financial records)
-- Note: This allows historical orders to persist even if the user account is deleted
alter table public.orders
  drop constraint if exists orders_user_id_fkey,
  add constraint orders_user_id_fkey 
    foreign key (user_id) 
    references auth.users (id) 
    on delete set null;

-- =============================================================================
-- FUNCTION: Expire stale orders (30-minute timeout)
-- =============================================================================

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
  -- Orders placed more than 30 minutes ago and still unpaid
  v_cutoff := now() - interval '30 minutes';
  
  -- Lock and update orders, then restore stock atomically
  with expired_orders as (
    update public.orders
    set status = 'expired',
        expired_at = now()
    where status = 'placed'
      and payment_status = 'unpaid'
      and created_at < v_cutoff
      and expired_at is null
    returning id, user_id
  ),
  stock_restored as (
    update public.products p
    set stock = p.stock + oi.quantity
    from public.order_items oi
    join expired_orders eo on oi.order_id = eo.id
    where p.id = oi.product_id
    returning 1
  )
  select count(*)::integer into v_count from expired_orders;
  
  return query select v_count;
end;
$$;

-- Only service_role can call this (for cron and manual cleanup)
revoke all on function public.expire_stale_orders() from public;
revoke all on function public.expire_stale_orders() from anon;
revoke all on function public.expire_stale_orders() from authenticated;

comment on function public.expire_stale_orders is 
  'Expires orders that have been unpaid for 30+ minutes and restores their stock. Idempotent. Service role only.';

-- =============================================================================
-- FUNCTION: Check rate limit (5 orders per 10 minutes)
-- =============================================================================

create or replace function public.check_order_rate_limit(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recent_count integer;
  v_cutoff timestamptz;
begin
  v_cutoff := now() - interval '10 minutes';
  
  -- Clean up old attempts (older than 10 minutes)
  delete from public.order_attempts
  where user_id = p_user_id
    and attempted_at < v_cutoff;
  
  -- Count recent attempts
  select count(*) into v_recent_count
  from public.order_attempts
  where user_id = p_user_id
    and attempted_at >= v_cutoff;
  
  if v_recent_count >= 5 then
    raise exception 'Too many order attempts. Please wait a few minutes before trying again.';
  end if;
  
  -- Record this attempt
  insert into public.order_attempts (user_id, attempted_at)
  values (p_user_id, now());
end;
$$;

revoke all on function public.check_order_rate_limit(uuid) from public;
revoke all on function public.check_order_rate_limit(uuid) from anon;
revoke all on function public.check_order_rate_limit(uuid) from authenticated;

comment on function public.check_order_rate_limit is 
  'Enforces 5 orders per 10 minutes per user. Internal use only.';

-- =============================================================================
-- UPDATED: place_order with idempotency, rate limiting, and expiry
-- =============================================================================

-- Drop old 7-arg signature to avoid overload ambiguity
drop function if exists public.place_order(text, text, text, text, text, text, text);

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
  'Place an order with idempotency key support, rate limiting, and opportunistic expiry cleanup.';

-- =============================================================================
-- HARDENING: Merge permissive RLS policies (already single policies)
-- =============================================================================

-- Note: Existing policies are already single permissive policies per table.
-- orders_select: authenticated can see own orders or admin sees all
-- order_items_select: authenticated can see items for orders they own or admin sees all
-- No changes needed - policies are already properly merged.

-- =============================================================================
-- WEBHOOK: Prevent marking expired orders as paid
-- =============================================================================

-- Note: This is enforced in app code (app/api/razorpay/webhook/route.ts)
-- The webhook already checks order.status and will now reject 'expired' status.

-- =============================================================================
-- CRON: Schedule expiry cleanup (requires pg_cron extension)
-- =============================================================================

-- Only create the cron job if pg_cron extension is available
-- Owner must enable pg_cron in Supabase dashboard first
-- Note: Uses tagged delimiter ($cron$) to avoid conflict with inner $$
do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- Run every 5 minutes
    perform cron.schedule(
      'expire-stale-orders',
      '*/5 * * * *',
      $$select public.expire_stale_orders();$$
    );
    raise notice 'pg_cron job scheduled for order expiry';
  else
    raise notice 'pg_cron extension not found - owner must enable it in Supabase dashboard and re-run this block';
  end if;
exception
  when others then
    raise notice 'Could not schedule cron job: %', sqlerrm;
end;
$cron$;

-- =============================================================================
-- RLS: Grant access to new tables
-- =============================================================================

alter table public.order_attempts enable row level security;

-- No policies needed - order_attempts is internal only, accessed via functions

-- =============================================================================
-- GRANTS: Ensure proper access
-- =============================================================================

grant select on public.order_attempts to authenticated;

