-- Earthhitta shop: catalog, carts, orders, journal, and staff access.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

create table public.store_settings (
  id integer primary key check (id = 1),
  announcement text not null,
  free_shipping_threshold_cents integer not null check (free_shipping_threshold_cents >= 0),
  shipping_cents integer not null check (shipping_cents >= 0),
  tax_rate_bps integer not null check (tax_rate_bps >= 0 and tax_rate_bps <= 10000),
  low_stock_threshold integer not null check (low_stock_threshold >= 0),
  currency text not null default 'USD',
  sanctuary_eyebrow text not null,
  sanctuary_title text not null,
  sanctuary_body text not null,
  sanctuary_note text not null,
  footer_blurb text not null,
  footer_origin_label text not null,
  footer_origin text not null,
  newsletter_title text not null,
  newsletter_body text not null
);

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  eyebrow text not null,
  description text not null,
  image_url text not null,
  image_alt text not null,
  sort_order integer not null default 0
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections (id),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  ritual text not null check (ritual in ('skincare', 'teas')),
  latin text not null,
  badge text not null,
  badge_tone text not null check (badge_tone in ('primary', 'secondary', 'tertiary')),
  price_cents integer not null check (price_cents > 0),
  stock integer not null check (stock >= 0),
  summary text not null,
  description text not null,
  image_url text not null,
  image_alt text not null,
  published boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index products_collection_id_idx on public.products (collection_id);
create index products_published_sort_idx on public.products (published, sort_order);

create table public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  body text not null,
  location text not null default '',
  created_at timestamptz not null default now(),
  unique (product_id, user_id)
);

create index product_reviews_product_id_idx on public.product_reviews (product_id);
create index product_reviews_user_id_idx on public.product_reviews (user_id);

create table public.botanicals (
  id uuid primary key default gen_random_uuid(),
  origin text not null,
  name text not null,
  latin text not null,
  body text not null,
  icon text not null,
  sort_order integer not null default 0
);

create table public.craft_steps (
  id uuid primary key default gen_random_uuid(),
  step_number text not null,
  title text not null,
  body text not null,
  icon text not null,
  label text not null,
  sort_order integer not null default 0
);

create table public.editorial_pages (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kicker text not null default '',
  title text not null,
  subtitle text not null default '',
  body text not null,
  image_url text,
  image_alt text not null default '',
  extra jsonb not null default '{}'::jsonb
);

create table public.journal_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category text not null,
  title text not null,
  excerpt text not null,
  body text not null,
  read_minutes integer not null check (read_minutes > 0),
  image_url text not null,
  image_alt text not null,
  published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create index journal_posts_published_idx on public.journal_posts (published, published_at desc);

create table public.seo_entries (
  path text primary key,
  title text not null,
  description text not null,
  updated_at timestamptz not null default now()
);

create table public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  quantity integer not null check (quantity between 1 and 10),
  unique (cart_id, product_id)
);

create index cart_items_cart_id_idx on public.cart_items (cart_id);
create index cart_items_product_id_idx on public.cart_items (product_id);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  email text not null,
  full_name text not null,
  line1 text not null,
  city text not null,
  region text not null,
  postal_code text not null,
  country text not null,
  subtotal_cents integer not null check (subtotal_cents >= 0),
  shipping_cents integer not null check (shipping_cents >= 0),
  tax_cents integer not null check (tax_cents >= 0),
  total_cents integer not null check (total_cents >= 0),
  status text not null default 'placed' check (status in ('placed', 'fulfilled', 'cancelled')),
  created_at timestamptz not null default now()
);

create index orders_user_created_idx on public.orders (user_id, created_at desc);
create index orders_status_idx on public.orders (status);
create index orders_created_at_idx on public.orders (created_at desc);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete restrict,
  name text not null,
  quantity integer not null check (quantity > 0),
  unit_price_cents integer not null check (unit_price_cents >= 0)
);

create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_product_id_idx on public.order_items (product_id);

create table public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), '')
  );
  insert into public.carts (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.protect_profile()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.id is distinct from old.id then
    raise exception 'Profile id cannot change';
  end if;
  if new.email is distinct from old.email and coalesce(auth.role(), '') is distinct from 'service_role' then
    raise exception 'Email is managed by the sign-in account';
  end if;
  if new.role is distinct from old.role
     and coalesce(auth.role(), '') is distinct from 'service_role'
     and not public.is_admin() then
    raise exception 'Only an administrator can change a role';
  end if;
  return new;
end;
$$;

create trigger profiles_protect
  before update on public.profiles
  for each row execute function public.protect_profile();

create or replace function public.enforce_cart_quantity()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_stock integer;
  v_published boolean;
begin
  select stock, published into v_stock, v_published
  from public.products
  where id = new.product_id;

  if not found or v_published is not true then
    raise exception 'This formulation is not available';
  end if;
  if new.quantity > v_stock then
    raise exception 'Only % left in this batch', v_stock;
  end if;
  return new;
end;
$$;

create trigger cart_items_stock
  before insert or update on public.cart_items
  for each row execute function public.enforce_cart_quantity();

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
      else (p_subtotal * s.tax_rate_bps) / 10000
    end,
    p_subtotal
      + case
          when p_subtotal <= 0 then 0
          when p_subtotal >= s.free_shipping_threshold_cents then 0
          else s.shipping_cents
        end
      + case
          when p_subtotal <= 0 then 0
          else (p_subtotal * s.tax_rate_bps) / 10000
        end
  from public.store_settings s
  where s.id = 1;
$$;

create or replace function public.cart_quote()
returns table (
  subtotal_cents integer,
  shipping_cents integer,
  tax_cents integer,
  total_cents integer,
  item_count integer
)
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_subtotal integer := 0;
  v_count integer := 0;
  v_ship integer;
  v_tax integer;
  v_total integer;
begin
  if (select auth.uid()) is null then
    subtotal_cents := 0;
    shipping_cents := 0;
    tax_cents := 0;
    total_cents := 0;
    item_count := 0;
    return next;
    return;
  end if;

  select coalesce(sum(ci.quantity * p.price_cents), 0), coalesce(sum(ci.quantity), 0)
    into v_subtotal, v_count
  from public.carts c
  join public.cart_items ci on ci.cart_id = c.id
  join public.products p on p.id = ci.product_id
  where c.user_id = (select auth.uid())
    and p.published;

  select q.shipping_cents, q.tax_cents, q.total_cents
    into v_ship, v_tax, v_total
  from public.quote_amounts(v_subtotal) q;

  subtotal_cents := v_subtotal;
  shipping_cents := v_ship;
  tax_cents := v_tax;
  total_cents := v_total;
  item_count := v_count;
  return next;
end;
$$;

create or replace function public.place_order(
  p_full_name text,
  p_line1 text,
  p_city text,
  p_region text,
  p_postal_code text,
  p_country text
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
    user_id, email, full_name, line1, city, region, postal_code, country,
    subtotal_cents, shipping_cents, tax_cents, total_cents, status
  )
  values (
    v_user, v_email, trim(p_full_name), trim(p_line1), trim(p_city), trim(p_region),
    trim(p_postal_code), trim(p_country), v_subtotal, v_ship, v_tax, v_total, 'placed'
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
begin
  if v_user is null then
    raise exception 'Sign in to place an order';
  end if;

  select user_id, status into v_owner, v_status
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

  update public.products p
  set stock = p.stock + i.quantity
  from public.order_items i
  where i.order_id = p_order
    and i.product_id = p.id;

  update public.orders set status = 'cancelled' where id = p_order;
end;
$$;

create or replace function public.fulfill_order(p_order uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if not public.is_admin() then
    raise exception 'Only an administrator can fulfill an order';
  end if;

  select status into v_status from public.orders where id = p_order for update;
  if not found then
    raise exception 'Order not found';
  end if;
  if v_status is distinct from 'placed' then
    raise exception 'Only a placed order can be fulfilled';
  end if;

  update public.orders set status = 'fulfilled' where id = p_order;
end;
$$;

create or replace function public.submit_review(
  p_product uuid,
  p_rating integer,
  p_body text,
  p_location text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Sign in to place an order';
  end if;
  if p_rating < 1 or p_rating > 5 then
    raise exception 'Choose a rating from 1 to 5';
  end if;
  if char_length(trim(p_body)) < 20 then
    raise exception 'Write at least 20 characters';
  end if;
  if not exists (
    select 1
    from public.orders o
    join public.order_items i on i.order_id = o.id
    where o.user_id = v_user
      and o.status <> 'cancelled'
      and i.product_id = p_product
  ) then
    raise exception 'Order this formulation before reviewing it';
  end if;

  insert into public.product_reviews (product_id, user_id, rating, body, location)
  values (p_product, v_user, p_rating, trim(p_body), coalesce(trim(p_location), ''))
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.delete_review(p_review uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  select user_id into v_owner from public.product_reviews where id = p_review;
  if not found then
    raise exception 'Review not found';
  end if;
  if v_owner is distinct from (select auth.uid()) and not public.is_admin() then
    raise exception 'Review not found';
  end if;
  delete from public.product_reviews where id = p_review;
end;
$$;

create or replace function public.list_reviews(p_product uuid default null, p_limit integer default 12)
returns table (
  id uuid,
  product_id uuid,
  product_name text,
  rating integer,
  body text,
  location text,
  reviewer text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select r.id, r.product_id, p.name, r.rating, r.body, r.location, pr.full_name, r.created_at
  from public.product_reviews r
  join public.products p on p.id = r.product_id
  join public.profiles pr on pr.id = r.user_id
  where p_product is null or r.product_id = p_product
  order by r.created_at desc
  limit greatest(1, least(coalesce(p_limit, 12), 50));
$$;

create or replace function public.set_customer_role(p_user uuid, p_role text)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_current text;
  v_admins integer;
begin
  if not public.is_admin() then
    raise exception 'Only an administrator can change a role';
  end if;
  if p_role not in ('customer', 'admin') then
    raise exception 'Unknown role';
  end if;
  if p_user = (select auth.uid()) and p_role <> 'admin' then
    raise exception 'You cannot remove your own admin access';
  end if;

  select role into v_current from public.profiles where id = p_user;
  if not found then
    raise exception 'Customer not found';
  end if;

  if v_current = 'admin' and p_role = 'customer' then
    select count(*) into v_admins from public.profiles where role = 'admin';
    if v_admins < 2 then
      raise exception 'The shop needs at least one administrator';
    end if;
  end if;

  update public.profiles set role = p_role where id = p_user;
end;
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.quote_amounts(integer) from public;
revoke all on function public.cart_quote() from public;
revoke all on function public.place_order(text, text, text, text, text, text) from public;
revoke all on function public.cancel_order(uuid) from public;
revoke all on function public.fulfill_order(uuid) from public;
revoke all on function public.submit_review(uuid, integer, text, text) from public;
revoke all on function public.delete_review(uuid) from public;
revoke all on function public.list_reviews(uuid, integer) from public;
revoke all on function public.set_customer_role(uuid, text) from public;
revoke all on function public.handle_new_user() from public;
revoke all on function public.protect_profile() from public;
revoke all on function public.enforce_cart_quantity() from public;

grant execute on function public.cart_quote() to authenticated;
grant execute on function public.place_order(text, text, text, text, text, text) to authenticated;
grant execute on function public.cancel_order(uuid) to authenticated;
grant execute on function public.fulfill_order(uuid) to authenticated;
grant execute on function public.submit_review(uuid, integer, text, text) to authenticated;
grant execute on function public.delete_review(uuid) to authenticated;
grant execute on function public.list_reviews(uuid, integer) to anon, authenticated;
grant execute on function public.set_customer_role(uuid, text) to authenticated;

alter table public.profiles enable row level security;
alter table public.store_settings enable row level security;
alter table public.collections enable row level security;
alter table public.products enable row level security;
alter table public.product_reviews enable row level security;
alter table public.botanicals enable row level security;
alter table public.craft_steps enable row level security;
alter table public.editorial_pages enable row level security;
alter table public.journal_posts enable row level security;
alter table public.seo_entries enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.newsletter_subscribers enable row level security;

create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy profiles_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()))
  with check (id = (select auth.uid()) or (select public.is_admin()));

create policy settings_select on public.store_settings
  for select to anon, authenticated
  using (true);

create policy settings_update on public.store_settings
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy collections_select on public.collections
  for select to anon, authenticated
  using (true);

create policy collections_write on public.collections
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy products_select on public.products
  for select to anon, authenticated
  using (published or (select public.is_admin()));

create policy products_write on public.products
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy reviews_select_own on public.product_reviews
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create or replace function public.review_rating_rows()
returns table (product_id uuid, rating integer)
language sql
stable
security definer
set search_path = public
as $$
  select product_id, rating
  from public.product_reviews;
$$;

revoke all on function public.review_rating_rows() from public;
grant execute on function public.review_rating_rows() to anon, authenticated;
revoke select on public.product_reviews from anon;

create policy botanicals_select on public.botanicals
  for select to anon, authenticated
  using (true);

create policy botanicals_write on public.botanicals
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy craft_select on public.craft_steps
  for select to anon, authenticated
  using (true);

create policy craft_write on public.craft_steps
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy editorial_select on public.editorial_pages
  for select to anon, authenticated
  using (true);

create policy editorial_write on public.editorial_pages
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy journal_select on public.journal_posts
  for select to anon, authenticated
  using (published or (select public.is_admin()));

create policy journal_write on public.journal_posts
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy seo_select on public.seo_entries
  for select to anon, authenticated
  using (true);

create policy seo_write on public.seo_entries
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy carts_select on public.carts
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy cart_items_all on public.cart_items
  for all to authenticated
  using (
    exists (
      select 1 from public.carts c
      where c.id = cart_id and c.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.carts c
      where c.id = cart_id and c.user_id = (select auth.uid())
    )
  );

create policy orders_select on public.orders
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy order_items_select on public.order_items
  for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.user_id = (select auth.uid()) or (select public.is_admin()))
    )
  );

create policy newsletter_insert on public.newsletter_subscribers
  for insert to anon, authenticated
  with check (true);

create policy newsletter_select on public.newsletter_subscribers
  for select to authenticated
  using ((select public.is_admin()));

revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, role) on public.profiles to authenticated;

revoke insert, update, delete on public.orders from anon, authenticated;
revoke insert, update, delete on public.order_items from anon, authenticated;
revoke insert, update, delete on public.product_reviews from anon, authenticated;
revoke insert, update, delete on public.carts from anon, authenticated;

grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.enforce_cart_quantity() to authenticated;
grant execute on function public.protect_profile() to authenticated;
grant execute on function public.handle_new_user() to supabase_auth_admin;
