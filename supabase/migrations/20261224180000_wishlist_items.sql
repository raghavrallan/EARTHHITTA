-- Phase 3 Wave 3C PR 3C.3 — wishlist / saved items (owner-only).
-- Separate table; never overload profiles (Owner decision 1).
-- Wishlist never reserves or decrements stock.
-- Local/CI until the owner applies on hosted Supabase (do not db push from this PR).

create table public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create index wishlist_items_user_created_idx
  on public.wishlist_items (user_id, created_at desc);

comment on table public.wishlist_items is
  'Saved formulations for a signed-in customer. Owner-only RLS; never reserves stock.';

alter table public.wishlist_items enable row level security;

-- Owner-only SELECT / INSERT / DELETE. Anon has zero policies. No UPDATE.
-- Split by command (never FOR ALL) so policies do not overlap per fix_overlapping_policies.
create policy wishlist_items_select_own on public.wishlist_items
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy wishlist_items_insert_own on public.wishlist_items
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy wishlist_items_delete_own on public.wishlist_items
  for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, delete on public.wishlist_items to authenticated;
revoke all on public.wishlist_items from anon;
