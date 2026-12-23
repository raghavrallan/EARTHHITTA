-- PDP size / vessel options. Display-only in this migration; cart and stock stay on products.

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  label text not null,
  price_cents integer not null check (price_cents > 0),
  sku text not null,
  sort_order integer not null default 0,
  active boolean not null default true,
  unique (product_id, sku)
);

create index product_variants_product_id_idx on public.product_variants (product_id);
create index product_variants_product_sort_idx on public.product_variants (product_id, sort_order);

alter table public.product_variants enable row level security;

create policy product_variants_select on public.product_variants
  for select to anon, authenticated
  using (
    exists (
      select 1
      from public.products p
      where p.id = product_id
        and (p.published or (select public.is_admin()))
    )
    and (active or (select public.is_admin()))
  );

create policy product_variants_insert on public.product_variants
  for insert to authenticated
  with check ((select public.is_admin()));

create policy product_variants_update on public.product_variants
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy product_variants_delete on public.product_variants
  for delete to authenticated
  using ((select public.is_admin()));
