-- Phase 3 Wave 3C PR 3C.1 — saved customer addresses (owner-only CRUD).
-- Separate table; never overload profiles (Owner decision 1).
-- Phone ≥10 digits matches checkout / Shiprocket / place_order.
-- Applied on hosted EARTHHITTA during 3C.1 screenshot verification (additive).
-- Wave 3A/3B migrations remain unapplied on hosted until the owner applies them.

create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null default 'Home',
  full_name text not null,
  line1 text not null,
  city text not null,
  region text not null,
  postal_code text not null,
  country text not null default 'India',
  phone text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_addresses_phone_digits_chk check (
    length(regexp_replace(phone, '[^0-9]', '', 'g')) >= 10
  ),
  constraint customer_addresses_label_nonempty_chk check (length(trim(label)) > 0),
  constraint customer_addresses_full_name_nonempty_chk check (length(trim(full_name)) > 0),
  constraint customer_addresses_line1_nonempty_chk check (length(trim(line1)) > 0),
  constraint customer_addresses_city_nonempty_chk check (length(trim(city)) > 0),
  constraint customer_addresses_region_nonempty_chk check (length(trim(region)) > 0),
  constraint customer_addresses_postal_code_nonempty_chk check (length(trim(postal_code)) > 0),
  constraint customer_addresses_country_nonempty_chk check (length(trim(country)) > 0),
  constraint customer_addresses_phone_nonempty_chk check (length(trim(phone)) > 0)
);

create index customer_addresses_user_id_idx
  on public.customer_addresses (user_id, created_at desc);

-- At most one default address per user.
create unique index customer_addresses_one_default_per_user
  on public.customer_addresses (user_id)
  where (is_default);

comment on table public.customer_addresses is
  'Saved delivery addresses for a signed-in customer. Owner-only RLS; never stored on profiles.';

comment on column public.customer_addresses.phone is
  'Delivery phone; at least 10 digits after stripping non-digits (checkout / Shiprocket).';

comment on column public.customer_addresses.is_default is
  'Single default per user enforced by partial unique index + clear-other-defaults trigger / RPC.';

-- Keep updated_at fresh on row changes.
create or replace function public.set_customer_addresses_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger customer_addresses_set_updated_at
  before update on public.customer_addresses
  for each row
  execute function public.set_customer_addresses_updated_at();

-- When inserting/updating with is_default = true, clear any other default for that user
-- so the partial unique index is never violated mid-statement.
create or replace function public.customer_addresses_clear_other_defaults()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.is_default then
    update public.customer_addresses
    set is_default = false
    where user_id = new.user_id
      and is_default = true
      and id is distinct from new.id;
  end if;
  return new;
end;
$$;

create trigger customer_addresses_one_default
  before insert or update of is_default on public.customer_addresses
  for each row
  execute function public.customer_addresses_clear_other_defaults();

-- Atomic set-default for the account UI (ownership + session checks).
create or replace function public.set_default_customer_address(p_address_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_owner uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if p_address_id is null then
    raise exception 'Address id is required';
  end if;

  select user_id into v_owner
  from public.customer_addresses
  where id = p_address_id
  for update;

  if v_owner is null then
    raise exception 'Address not found';
  end if;
  if v_owner is distinct from v_uid then
    raise exception 'Address not found';
  end if;

  update public.customer_addresses
  set is_default = false
  where user_id = v_uid
    and is_default = true
    and id is distinct from p_address_id;

  update public.customer_addresses
  set is_default = true
  where id = p_address_id
    and user_id = v_uid;
end;
$$;

revoke all on function public.set_default_customer_address(uuid) from public;
revoke all on function public.set_default_customer_address(uuid) from anon;
grant execute on function public.set_default_customer_address(uuid) to authenticated;

-- Trigger helpers are not callable by clients.
revoke all on function public.set_customer_addresses_updated_at() from public;
revoke all on function public.set_customer_addresses_updated_at() from anon;
revoke all on function public.set_customer_addresses_updated_at() from authenticated;
revoke all on function public.customer_addresses_clear_other_defaults() from public;
revoke all on function public.customer_addresses_clear_other_defaults() from anon;
revoke all on function public.customer_addresses_clear_other_defaults() from authenticated;

alter table public.customer_addresses enable row level security;

-- Owner-only CRUD. Anon has zero policies. Another signed-in user sees 0 rows.
create policy customer_addresses_select_own on public.customer_addresses
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy customer_addresses_insert_own on public.customer_addresses
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy customer_addresses_update_own on public.customer_addresses
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy customer_addresses_delete_own on public.customer_addresses
  for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.customer_addresses to authenticated;
revoke all on public.customer_addresses from anon;
