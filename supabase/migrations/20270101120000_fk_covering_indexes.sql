-- v2.0.3 item 4b — covering indexes for unindexed foreign keys.
-- Additive only: create index if not exists. No RLS, policy, function,
-- grant, or data changes. Do not edit older migrations.
-- Hosted apply is owner/devops at release time (not this PR).

-- customer_notes.author_id (FK profiles) — only (customer_id, created_at) existed
create index if not exists customer_notes_author_id_idx
  on public.customer_notes (author_id);

-- order_refund_notes.created_by (FK auth.users) — only (order_id, created_at) existed
create index if not exists order_refund_notes_created_by_idx
  on public.order_refund_notes (created_by);

-- wishlist_items.product_id (FK products) — unique (user_id, product_id) does not
-- cover product_id-leading lookups / ON DELETE CASCADE parent scans
create index if not exists wishlist_items_product_id_idx
  on public.wishlist_items (product_id);
