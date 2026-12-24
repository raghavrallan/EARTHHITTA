-- Phase 3 Wave 3E PR 3E.3 — discount_codes in quote_amounts & place_order (respect ₹199 min).
-- SQL-enforced percent/fixed codes; single code per order; post-discount total >= minimum_order_cents.
-- Local/CI until the owner applies on hosted Supabase (do not db push from this PR).
-- Do not edit older migration files.

-- =============================================================================
-- TABLE: discount_codes
-- =============================================================================

create table public.discount_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  discount_value integer not null check (discount_value > 0),
  active boolean not null default true,
  starts_at timestamptz null,
  ends_at timestamptz null,
  max_uses integer null check (max_uses is null or max_uses > 0),
  per_user_limit integer null check (per_user_limit is null or per_user_limit > 0),
  min_subtotal_paise integer not null default 0 check (min_subtotal_paise >= 0),
  used_count integer not null default 0 check (used_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint discount_codes_code_len_chk check (
    length(trim(code)) between 2 and 64
  ),
  constraint discount_codes_code_normalized_chk check (
    code = upper(trim(code))
  ),
  constraint discount_codes_code_charset_chk check (
    code ~ '^[A-Z0-9][A-Z0-9_-]{1,63}$'
  ),
  constraint discount_codes_percent_value_chk check (
    discount_type <> 'percent' or discount_value <= 100
  ),
  constraint discount_codes_window_chk check (
    ends_at is null or starts_at is null or ends_at > starts_at
  )
);

create unique index discount_codes_code_unique_idx
  on public.discount_codes (upper(trim(code)));

create index discount_codes_active_idx
  on public.discount_codes (active)
  where active = true;

comment on table public.discount_codes is
  'Promo codes (percent or fixed paise). Admin CRUD via is_admin(); customers never list codes. Applied only inside quote_amounts / place_order.';

comment on column public.discount_codes.code is
  'Normalized uppercase trimmed code (2..64, A-Z / 0-9 / _ / -). Unique on upper(trim(code)).';

comment on column public.discount_codes.discount_value is
  'Percent 1..100 when discount_type = percent; fixed paise when fixed.';

comment on column public.discount_codes.used_count is
  'Successful redemptions. Incremented atomically inside place_order under row lock.';

-- Keep updated_at fresh on row changes (3E.4 desk will update rows).
create or replace function public.set_discount_codes_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger discount_codes_set_updated_at
  before update on public.discount_codes
  for each row
  execute function public.set_discount_codes_updated_at();

revoke all on function public.set_discount_codes_updated_at() from public;
revoke all on function public.set_discount_codes_updated_at() from anon;
revoke all on function public.set_discount_codes_updated_at() from authenticated;

-- =============================================================================
-- TABLE: discount_redemptions
-- =============================================================================

create table public.discount_redemptions (
  id uuid primary key default gen_random_uuid(),
  discount_code_id uuid not null references public.discount_codes (id) on delete restrict,
  order_id uuid not null unique references public.orders (id) on delete cascade,
  user_id uuid null references auth.users (id) on delete set null,
  customer_email text not null,
  discount_cents integer not null check (discount_cents >= 0),
  created_at timestamptz not null default now()
);

create index discount_redemptions_code_id_idx
  on public.discount_redemptions (discount_code_id, created_at desc);

create index discount_redemptions_user_id_idx
  on public.discount_redemptions (user_id)
  where user_id is not null;

create index discount_redemptions_email_idx
  on public.discount_redemptions (lower(trim(customer_email)));

comment on table public.discount_redemptions is
  'One redemption per order (unique order_id; no stacking). Written only inside place_order. ON DELETE CASCADE from orders keeps test cleanup clean.';

comment on column public.discount_redemptions.order_id is
  'Unique — single code per order. Cascades when the order row is deleted.';

-- =============================================================================
-- orders: discount snapshot columns
-- =============================================================================

alter table public.orders
  add column if not exists discount_code text null,
  add column if not exists discount_cents integer not null default 0;

alter table public.orders
  drop constraint if exists orders_discount_cents_chk;

alter table public.orders
  add constraint orders_discount_cents_chk check (discount_cents >= 0);

comment on column public.orders.discount_code is
  'Normalized promo code applied at place_order time, or null when none.';

comment on column public.orders.discount_cents is
  'SQL-computed discount in paise. Client cannot set this; Razorpay uses total_cents.';

-- =============================================================================
-- RLS
-- =============================================================================

alter table public.discount_codes enable row level security;
alter table public.discount_redemptions enable row level security;

-- discount_codes: admin-only SELECT/INSERT/UPDATE/DELETE. No public/customer listing.
create policy discount_codes_select_admin on public.discount_codes
  for select to authenticated
  using ((select public.is_admin()));

create policy discount_codes_insert_admin on public.discount_codes
  for insert to authenticated
  with check ((select public.is_admin()));

create policy discount_codes_update_admin on public.discount_codes
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy discount_codes_delete_admin on public.discount_codes
  for delete to authenticated
  using ((select public.is_admin()));

grant select, insert, update, delete on public.discount_codes to authenticated;
revoke all on public.discount_codes from anon;

-- discount_redemptions: admin-only SELECT. Writes solely inside place_order (SECURITY DEFINER).
create policy discount_redemptions_select_admin on public.discount_redemptions
  for select to authenticated
  using ((select public.is_admin()));

grant select on public.discount_redemptions to authenticated;
revoke all on public.discount_redemptions from anon;
revoke insert, update, delete on public.discount_redemptions from anon, authenticated;

-- =============================================================================
-- quote_amounts — optional discount; DROP old signature (zero overloads)
-- =============================================================================

drop function if exists public.quote_amounts(integer);

create or replace function public.quote_amounts(
  p_subtotal integer,
  p_discount_code text default null,
  p_user_id uuid default null,
  p_customer_email text default null
)
returns table (
  shipping_cents integer,
  tax_cents integer,
  discount_cents integer,
  total_cents integer,
  discount_code text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := nullif(upper(trim(coalesce(p_discount_code, ''))), '');
  v_ship integer := 0;
  v_tax integer := 0;
  v_discount integer := 0;
  v_total integer := 0;
  v_minimum integer;
  v_row public.discount_codes%rowtype;
  v_user_uses integer := 0;
  v_email text := nullif(lower(trim(coalesce(p_customer_email, ''))), '');
begin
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
    s.minimum_order_cents
  into v_ship, v_tax, v_minimum
  from public.store_settings s
  where s.id = 1;

  if v_code is not null then
    select *
      into v_row
    from public.discount_codes
    where code = v_code;

    if not found then
      raise exception 'That discount code is not valid';
    end if;
    if v_row.active is not true then
      raise exception 'That discount code is not active';
    end if;
    if v_row.starts_at is not null and v_row.starts_at > now() then
      raise exception 'That discount code is not valid yet';
    end if;
    if v_row.ends_at is not null and v_row.ends_at <= now() then
      raise exception 'That discount code has expired';
    end if;
    if p_subtotal < v_row.min_subtotal_paise then
      raise exception 'That discount code needs a higher subtotal';
    end if;
    if v_row.max_uses is not null and v_row.used_count >= v_row.max_uses then
      raise exception 'That discount code has been fully used';
    end if;

    if v_row.per_user_limit is not null then
      if p_user_id is not null then
        select count(*)::integer into v_user_uses
        from public.discount_redemptions
        where discount_code_id = v_row.id
          and user_id = p_user_id;
      elsif v_email is not null then
        select count(*)::integer into v_user_uses
        from public.discount_redemptions
        where discount_code_id = v_row.id
          and lower(trim(customer_email)) = v_email;
      else
        v_user_uses := 0;
      end if;

      if v_user_uses >= v_row.per_user_limit then
        raise exception 'That discount code has reached its limit for this customer';
      end if;
    end if;

    if v_row.discount_type = 'percent' then
      v_discount := least(
        round((p_subtotal::numeric * v_row.discount_value) / 100)::integer,
        p_subtotal
      );
    else
      v_discount := least(v_row.discount_value, p_subtotal);
    end if;
  end if;

  v_total := p_subtotal + v_ship + v_tax - v_discount;

  -- When a code is applied, refuse post-discount totals below the store minimum (Owner decision 4).
  -- Without a code, cart_quote may preview under-min bags; place_order still enforces the floor.
  if v_code is not null and v_total < v_minimum then
    raise exception 'Order total after discount is below the minimum';
  end if;

  shipping_cents := v_ship;
  tax_cents := v_tax;
  discount_cents := v_discount;
  total_cents := v_total;
  discount_code := v_code;
  return next;
end;
$$;

revoke all on function public.quote_amounts(integer, text, uuid, text) from public;
revoke all on function public.quote_amounts(integer, text, uuid, text) from anon;
revoke all on function public.quote_amounts(integer, text, uuid, text) from authenticated;

comment on function public.quote_amounts(integer, text, uuid, text) is
  'Shipping, tax, optional SQL discount, and total from subtotal. Optional p_discount_code / p_user_id / p_customer_email default null so existing one-arg callers stay valid. Execute revoked from PUBLIC/anon/authenticated (internal SECURITY DEFINER use).';

-- =============================================================================
-- place_order — optional p_discount_code; DROP old 8-arg signature (zero overloads)
-- Baseline: 20261224230000_stock_ledger.sql
-- =============================================================================

drop function if exists public.place_order(text, text, text, text, text, text, text, text);

create or replace function public.place_order(
  p_full_name text,
  p_line1 text,
  p_city text,
  p_region text,
  p_postal_code text,
  p_country text,
  p_phone text,
  p_idempotency_key text,
  p_discount_code text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := (select auth.uid());
  v_cart uuid;
  v_email text;
  v_subtotal integer := 0;
  v_ship integer;
  v_tax integer;
  v_discount integer := 0;
  v_total integer;
  v_order uuid;
  v_items_count integer;
  v_existing_order uuid;
  v_minimum integer;
  v_code text := nullif(upper(trim(coalesce(p_discount_code, ''))), '');
  v_applied_code text := null;
  v_discount_id uuid := null;
  v_row public.discount_codes%rowtype;
  v_user_uses integer := 0;
  r record;
begin
  if v_user is null then
    raise exception 'Sign in to place an order';
  end if;

  -- Opportunistic expiry: clean up stale orders before proceeding
  perform public.expire_stale_orders();

  -- Rate limit check
  perform public.check_order_rate_limit(v_user);

  -- Idempotency: return existing order if key matches (no second used_count / redemption)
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

  -- Check minimum order value on merchandise subtotal (existing behavior)
  select minimum_order_cents into v_minimum
  from public.store_settings
  where id = 1;

  if v_subtotal < v_minimum then
    raise exception 'Minimum order is ₹%. Add ₹% more to continue.',
      round(v_minimum / 100.0, 2),
      round((v_minimum - v_subtotal) / 100.0, 2);
  end if;

  -- Lock discount row before re-check + quote so max_uses / per_user_limit are atomic
  if v_code is not null then
    select *
      into v_row
    from public.discount_codes
    where code = v_code
    for update;

    if not found then
      raise exception 'That discount code is not valid';
    end if;
    if v_row.active is not true then
      raise exception 'That discount code is not active';
    end if;
    if v_row.starts_at is not null and v_row.starts_at > now() then
      raise exception 'That discount code is not valid yet';
    end if;
    if v_row.ends_at is not null and v_row.ends_at <= now() then
      raise exception 'That discount code has expired';
    end if;
    if v_subtotal < v_row.min_subtotal_paise then
      raise exception 'That discount code needs a higher subtotal';
    end if;
    if v_row.max_uses is not null and v_row.used_count >= v_row.max_uses then
      raise exception 'That discount code has been fully used';
    end if;

    select count(*)::integer into v_user_uses
    from public.discount_redemptions
    where discount_code_id = v_row.id
      and user_id = v_user;

    if v_row.per_user_limit is not null and v_user_uses >= v_row.per_user_limit then
      raise exception 'That discount code has reached its limit for this customer';
    end if;

    v_discount_id := v_row.id;
  end if;

  select q.shipping_cents, q.tax_cents, q.discount_cents, q.total_cents, q.discount_code
    into v_ship, v_tax, v_discount, v_total, v_applied_code
  from public.quote_amounts(v_subtotal, v_code, v_user, v_email) q;

  -- Post-discount order total must remain >= minimum (Owner decision 4)
  if v_total < v_minimum then
    raise exception 'Order total after discount is below the minimum';
  end if;

  insert into public.orders (
    user_id, email, full_name, line1, city, region, postal_code, country, phone,
    subtotal_cents, shipping_cents, tax_cents, discount_code, discount_cents, total_cents,
    status, idempotency_key
  )
  values (
    v_user, v_email, trim(p_full_name), trim(p_line1), trim(p_city), trim(p_region),
    trim(p_postal_code), trim(p_country), trim(p_phone),
    v_subtotal, v_ship, v_tax, v_applied_code, coalesce(v_discount, 0), v_total,
    'placed',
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

  insert into public.stock_ledger (product_id, delta, reason, order_id, actor)
  select ci.product_id, -ci.quantity, 'place', v_order, coalesce((select auth.uid())::text, 'guest')
  from public.cart_items ci
  where ci.cart_id = v_cart;

  if v_discount_id is not null then
    update public.discount_codes
    set used_count = used_count + 1,
        updated_at = now()
    where id = v_discount_id;

    insert into public.discount_redemptions (
      discount_code_id, order_id, user_id, customer_email, discount_cents
    )
    values (
      v_discount_id, v_order, v_user, coalesce(v_email, ''), coalesce(v_discount, 0)
    );
  end if;

  delete from public.cart_items where cart_id = v_cart;
  return v_order;
end;
$$;

revoke all on function public.place_order(text, text, text, text, text, text, text, text, text) from public;
revoke all on function public.place_order(text, text, text, text, text, text, text, text, text) from anon;
grant execute on function public.place_order(text, text, text, text, text, text, text, text, text) to authenticated;

comment on function public.place_order(text, text, text, text, text, text, text, text, text) is
  'Place an order with optional p_discount_code (default null). Enforces minimum on subtotal and post-discount total, idempotency (no double used_count), rate limit, stock_ledger place rows, and atomic discount redemption.';
