-- Narrow Storage SELECT so anon cannot list every product-images key via the
-- Storage API. Public object URLs (/storage/v1/object/public/...) still serve
-- shop images. Admin SELECT remains so desk update/delete/signed-upload paths
-- can resolve objects under RLS.

drop policy if exists product_images_select on storage.objects;
create policy product_images_select on storage.objects
  for select
  using (bucket_id = 'product-images' and (select public.is_admin()));
