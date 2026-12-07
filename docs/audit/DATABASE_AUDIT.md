# Database audit

Migration `supabase/migrations/20261206180000_earthhitta.sql` applied on local Postgres 17. `supabase/seed.sql` loaded the catalog, essays, botanicals, editorial pages, SEO rows, and the one settings row. It did not load customers or orders.

Foreign keys on cart items, order items, products, and reviews are indexed. Money is integer cents. Order lines keep the name and unit price from the moment of purchase.

`review_rating_rows()` is security definer and returns only product id and rating, so the public catalog can show an average without exposing account ids. `list_reviews` returns the display name a reviewer chose to publish.

The first migration attempt failed because `is_admin()` was created before `profiles`. The function now follows the table. `npx supabase start` then applied the migration and the seed.
