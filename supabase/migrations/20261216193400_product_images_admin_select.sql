drop policy if exists product_images_select on storage.objects;
create policy product_images_select on storage.objects
  for select
  using (bucket_id = 'product-images' and (select public.is_admin()));
