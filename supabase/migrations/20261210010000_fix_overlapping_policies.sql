-- Fix overlapping RLS policies by splitting FOR ALL into INSERT, UPDATE, DELETE
-- DO NOT APPLY TO HOSTED - for review only

-- =============================================================================
-- COLLECTIONS: Split collections_write (FOR ALL) into INSERT, UPDATE, DELETE
-- =============================================================================

drop policy if exists collections_write on public.collections;

create policy collections_insert on public.collections
  for insert to authenticated
  with check ((select public.is_admin()));

create policy collections_update on public.collections
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy collections_delete on public.collections
  for delete to authenticated
  using ((select public.is_admin()));

-- =============================================================================
-- PRODUCTS: Split products_write (FOR ALL) into INSERT, UPDATE, DELETE
-- =============================================================================

drop policy if exists products_write on public.products;

create policy products_insert on public.products
  for insert to authenticated
  with check ((select public.is_admin()));

create policy products_update on public.products
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy products_delete on public.products
  for delete to authenticated
  using ((select public.is_admin()));

-- =============================================================================
-- BOTANICALS: Split botanicals_write (FOR ALL) into INSERT, UPDATE, DELETE
-- =============================================================================

drop policy if exists botanicals_write on public.botanicals;

create policy botanicals_insert on public.botanicals
  for insert to authenticated
  with check ((select public.is_admin()));

create policy botanicals_update on public.botanicals
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy botanicals_delete on public.botanicals
  for delete to authenticated
  using ((select public.is_admin()));

-- =============================================================================
-- CRAFT_STEPS: Split craft_write (FOR ALL) into INSERT, UPDATE, DELETE
-- =============================================================================

drop policy if exists craft_write on public.craft_steps;

create policy craft_insert on public.craft_steps
  for insert to authenticated
  with check ((select public.is_admin()));

create policy craft_update on public.craft_steps
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy craft_delete on public.craft_steps
  for delete to authenticated
  using ((select public.is_admin()));

-- =============================================================================
-- EDITORIAL_PAGES: Split editorial_write (FOR ALL) into INSERT, UPDATE, DELETE
-- =============================================================================

drop policy if exists editorial_write on public.editorial_pages;

create policy editorial_insert on public.editorial_pages
  for insert to authenticated
  with check ((select public.is_admin()));

create policy editorial_update on public.editorial_pages
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy editorial_delete on public.editorial_pages
  for delete to authenticated
  using ((select public.is_admin()));

-- =============================================================================
-- JOURNAL_POSTS: Split journal_write (FOR ALL) into INSERT, UPDATE, DELETE
-- =============================================================================

drop policy if exists journal_write on public.journal_posts;

create policy journal_insert on public.journal_posts
  for insert to authenticated
  with check ((select public.is_admin()));

create policy journal_update on public.journal_posts
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy journal_delete on public.journal_posts
  for delete to authenticated
  using ((select public.is_admin()));

-- =============================================================================
-- SEO_ENTRIES: Split seo_write (FOR ALL) into INSERT, UPDATE, DELETE
-- =============================================================================

drop policy if exists seo_write on public.seo_entries;

create policy seo_insert on public.seo_entries
  for insert to authenticated
  with check ((select public.is_admin()));

create policy seo_update on public.seo_entries
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy seo_delete on public.seo_entries
  for delete to authenticated
  using ((select public.is_admin()));

