-- Public object URLs (/storage/v1/object/public/...) do not need a broad
-- storage.objects SELECT policy. Dropping it stops anon listing of every
-- product-images key via the Storage API while keeping public URL reads.

drop policy if exists product_images_select on storage.objects;
