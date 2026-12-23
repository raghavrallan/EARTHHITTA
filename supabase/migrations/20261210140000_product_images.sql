-- PDP gallery images. Display-only; does not change cart or stock.
-- url host allow-list matches lib/validation.ts productImageUrlSchema (lh3 + supabase.co).

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  url text not null check (
    url ~ '^https://lh3\.googleusercontent\.com/'
    or url ~ '^https://[a-z0-9-]+\.supabase\.co/'
  ),
  alt text not null default '',
  sort_order integer not null default 0
);

create index product_images_product_id_idx on public.product_images (product_id);
create index product_images_product_sort_idx on public.product_images (product_id, sort_order);

alter table public.product_images enable row level security;

create policy product_images_select on public.product_images
  for select to anon, authenticated
  using (
    exists (
      select 1
      from public.products p
      where p.id = product_id
        and (p.published or (select public.is_admin()))
    )
  );

create policy product_images_insert on public.product_images
  for insert to authenticated
  with check ((select public.is_admin()));

create policy product_images_update on public.product_images
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy product_images_delete on public.product_images
  for delete to authenticated
  using ((select public.is_admin()));
