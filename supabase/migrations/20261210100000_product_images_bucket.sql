-- Public product/journal image bucket. Declared in SQL (not config.jsonc) so
-- `supabase db reset` and CI recreate it with the same policies.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']::text[]
)
on conflict (id) do update
set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Public read: world-readable object URLs for shop next/image.
drop policy if exists product_images_select on storage.objects;
create policy product_images_select on storage.objects
  for select
  using (bucket_id = 'product-images');

-- Admin-only writes. Customers and anon cannot insert/update/delete.
drop policy if exists product_images_insert on storage.objects;
create policy product_images_insert on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'product-images' and (select public.is_admin()));

drop policy if exists product_images_update on storage.objects;
create policy product_images_update on storage.objects
  for update
  to authenticated
  using (bucket_id = 'product-images' and (select public.is_admin()))
  with check (bucket_id = 'product-images' and (select public.is_admin()));

drop policy if exists product_images_delete on storage.objects;
create policy product_images_delete on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'product-images' and (select public.is_admin()));
