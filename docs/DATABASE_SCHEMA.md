# Database schema

Migrations live in `supabase/migrations/`. Catalog seed: `supabase/seed.sql`.  
Hosted apply is owner/devops (`npx supabase db push`, or `npx supabase db push --include-all` when pending versions are out of order—see [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)). Newer files include `20261224000000_journal_posts_author.sql`, `20261224010000_collections_headline.sql`, `20261224120000_order_refund_notes.sql`, `20261224130000_mark_order_returned.sql`, `20261224140000_email_outbox.sql`, `20261224150000_email_outbox_cron.sql`, `20261224160000_expire_stale_orders_email.sql`, `20261224170000_customer_addresses.sql`, `20261224180000_wishlist_items.sql`, `20261224190000_return_requests.sql`, `20261224200000_verified_buyer_reviews.sql`, `20261224210000_newsletter_unsubscribe.sql`, and `20261224220000_inquiries.sql`. Hosted Supabase (`yagjnglohlhdazcabxvv`) currently has **28** `schema_migrations` rows: the **27** `main` migrations **plus** out-of-band `20261224132042` (`customer_addresses` applied during 3C.1 verification; additive table + owner-only RLS + `set_default_customer_address(uuid)`; 0 health lints; no prod impact). That hosted version **differs** from repo `20261224170000_customer_addresses.sql` (non-idempotent `create table` / `create policy`), so Phase 3 cutover must reconcile them with owner approval + `@earthhitta supabase` before applying the other queued Phase 3 migrations. Wave 3A/3B/3C migrations `20261224120000`–`20261224160000`, `20261224180000`, and `20261224190000`, plus Wave 3D `20261224200000_verified_buyer_reviews.sql`, `20261224210000_newsletter_unsubscribe.sql`, and `20261224220000_inquiries.sql`, remain **local/CI-only** until that approval. This repo still runs the full migration chain on the local stack from CI.


Money is integer cents. Identifiers on orders, carts, and profiles are `uuid`. Catalog tables use `uuid` plus a unique `slug`.

## Tables

| Table | Owns | Notes |
| --- | --- | --- |
| `profiles` | One row per `auth.users` id | `role` is `customer` or `admin` |
| `store_settings` | Single row `id = 1` | Announcement (may include `{{minimum_order}}`), shipping, `minimum_order_cents`, tax, low-stock threshold, currency `INR`, sanctuary and footer copy |
| `collections` | Tea, face, hair | Public. Optional `headline` is the collection page h1; `name` stays the nav label (`20261224010000_collections_headline.sql`) |
| `products` | Formulations | `published`, `stock`, `price_cents`, `weight_grams` (default 250). Nullable `ritual_steps` and `results_panel` jsonb for the PDP |
| `product_images` | PDP gallery | `product_id`, https `url` (host allow-list: `lh3.googleusercontent.com` or `*.supabase.co`), `alt`, `sort_order`. Read when the parent product is published (or caller is admin); admin write |
| `product_variants` | PDP vessel / size options | `label`, `price_cents`, `sku`, `sort_order`, `active`. Read when the parent is published and the row is active (or caller is admin). Display-only; cart and stock stay on `products` |
| `product_reviews` | One review per user per product | Written only by `submit_review` (paid non-cancelled order required; `20261224200000_verified_buyer_reviews.sql`). Desk moderation calls `delete_review` (hard delete) |
| `botanicals` | Ingredient cards | Public seed has six Stitch botanicals including Amla |
| `craft_steps` | Home method section | Public |
| `editorial_pages` | Story, policies, home section copy | Ingredients title is the Living Pharmacopoeia line; `extra` jsonb for hero and philosophy fields |
| `journal_posts` | Essays | `published`; seed `published_at` puts the three flagship home teasers first. Optional `author` byline (`20261224000000_journal_posts_author.sql`) |
| `seo_entries` | Path, title, description | Public read |
| `carts` | One per profile | Created with the profile |
| `cart_items` | Product and quantity | Unique per cart and product |
| `orders` | Address snapshot, phone, and totals | Status `placed`, `fulfilled`, `cancelled`, `expired`. Payment `unpaid`, `paid`, `failed`. `phone` is required on new checkout rows and null on older ones. `razorpay_order_id`, `razorpay_payment_id`, `idempotency_key`, `expired_at`. Nullable `returned_at` (admin-confirmed post-ship return; revenue exclusion + stock-restore idempotency). Generated `id_text` (`id::text`) for admin desk ilike search (`20261210180000_orders_id_text.sql`) |
| `order_items` | Name and unit price at purchase | Survives later price edits |
| `order_attempts` | Rate-limit ledger | Internal rows written by `check_order_rate_limit` inside `place_order` (5 attempts per buyer per 10 minutes). No public write policies; accessed via the function (`20261209200000_idempotency_expiry_rate_limit.sql`) |
| `order_refund_notes` | Manual / out-of-band refund ledger | `amount_paise` (> 0), `note` (trimmed non-empty), optional `created_by` (`on delete set null`), `created_at`. Index `(order_id, created_at desc)`. Admin select + insert only via `is_admin()`; no anon/customer access; no update/delete policies. Does not call Razorpay (`20261224120000_order_refund_notes.sql`) |
| `newsletter_subscribers` | Email | Unique lowercased email. Nullable `unsubscribed_at` set by the signed-token unsubscribe route (`20261224210000_newsletter_unsubscribe.sql`). Insert RLS for anon/authenticated and admin-only select unchanged; no public UPDATE policy (service-role update after HMAC verify) |
| `shipments` | One courier row per order | Provider `shiprocket`. Status `queued` through `failed` (plus `cancelled` after unpaid cancel hygiene). Customers do not select this table |
| `ops_jobs` | Background work | `book_shipment` and `sync_tracking`. Claimed with `for update skip locked` |
| `email_outbox` | Transactional email queue | `template`, `to_email`, nullable `order_id` (`on delete set null`), `payload` jsonb, `status` (`queued` \| `processing` \| `sent` \| `failed`), `attempts` (≥ 0), unique `idempotency_key`, `last_error`, `run_after`, `created_at`. Partial claim index `(status, run_after)` where `status = 'queued'`. Admin select only via `is_admin()`; no anon/customer select/insert/update/delete. Enqueue via service-role `enqueue_email_outbox` (`20261224140000_email_outbox.sql`). Claim via service-role `claim_email_outbox` + pg_cron `earthhitta-email-outbox` (`20261224150000_email_outbox_cron.sql`). App send path: `lib/email/outbox.ts` `sendOutboxRow` / `runEmailOutboxBatch` + Resend provider (`lib/email/provider.ts` / `templates.ts`). Payment/expiry hooks (3B.4): `lib/email/hooks.ts` + Razorpay webhook + `expire_stale_orders` enqueue `order:{id}:confirmation` / `:failed` / `:expired`. Ship/cancel/return hooks (3B.5): `bookShipment` / cancel callers / `markOrderReturnedAction` enqueue `order:{id}:shipment` / `:cancelled` / `:returned`. Admin desk `/admin/email` resend uses `resend:{sourceId}:{iso}` |
| `customer_addresses` | Saved delivery addresses per signed-in customer | Separate from `profiles` (Owner decision 1). `label` (default `Home`), `full_name`, `line1`, `city`, `region`, `postal_code`, `country` (default `India`), `phone` (CHECK ≥10 digits after stripping non-digits), `is_default`, `created_at`, `updated_at`. Partial unique index one default per `user_id`. Owner-only CRUD RLS (`(select auth.uid()) = user_id`); anon denied. `set_default_customer_address` RPC + before-insert/update trigger clear other defaults atomically. `updated_at` trigger on update (`20261224170000_customer_addresses.sql`) |
| `wishlist_items` | Saved formulations per signed-in customer | Separate from `profiles` / cart (Owner decision 1). `user_id`, `product_id` (FK `products` on delete cascade), `created_at`. Unique `(user_id, product_id)`. Index `(user_id, created_at desc)`. Owner-only SELECT/INSERT/DELETE RLS (`(select auth.uid()) = user_id`); no UPDATE policy; anon denied. Never reserves or decrements stock (`20261224180000_wishlist_items.sql`) |
| `return_requests` | Customer return intake + admin queue | Separate from `profiles` / `orders` (Owner decision 1). `order_id`, `user_id`, `reason` (trimmed 1..1000), `status` (`open` \| `approved` \| `rejected` \| `completed`), optional `admin_note` (≤1000), `created_at`, `updated_at`, `resolved_at`. Partial unique one `open` per `order_id`. Indexes `(user_id, created_at desc)`, `(status, created_at desc)`, `(order_id, created_at desc)`. Owner SELECT + INSERT (INSERT WITH CHECK: own `user_id`, `status=open`, null admin fields, and `is_order_return_eligible(order_id)`). Admin SELECT via `is_admin()`. No customer UPDATE/DELETE. Admin mutations via `approve_return_request` / `reject_return_request` / `complete_return_request` (latter calls `mark_order_returned` once). Anon denied (`20261224190000_return_requests.sql`) |
| `inquiries` | Public contact / apothecary inquiry intake | Separate from `profiles` / `orders` (Owner decision 1). `name` (2..80), lowercased `email` (3..254), optional `order_number` (≤64), `message` (10..2000), `status` (`open` \| `resolved`), `resolved_at` (null when open; set when resolved), `created_at`. Indexes `(status, created_at desc)`, `(created_at desc)`, `(email)`. No public INSERT policy — inserts only via `submit_inquiry`. Admin SELECT + UPDATE via `is_admin()`; anon and non-admin authenticated cannot SELECT/UPDATE/DELETE (`20261224220000_inquiries.sql`) |
| `inquiry_attempts` | Inquiry rate-limit ledger | Internal rows written by `check_inquiry_rate_limit` inside `submit_inquiry` (5 attempts per `rate_key` per 10 minutes). No public policies; accessed via the function (`20261224220000_inquiries.sql`) |
| `storage.buckets` / `storage.objects` | Object storage | Bucket `product-images` (`20261216193240_product_images_bucket.sql`): public bucket (HTTPS public URLs), 5 MB, MIME jpeg/png/webp/avif; admin-only insert/update/delete; SELECT dropped (`20261216193245`) then restored admin-only (`20261216193400` via `is_admin()`) |

## Functions

| Function | Who can call it | What it does |
| --- | --- | --- |
| `is_admin()` | Policies | True when the session profile is admin |
| `handle_new_user()` | Auth trigger | Inserts a customer profile and a cart |
| `cart_quote()` | Signed-in user | Subtotal, shipping, tax, total |
| `check_order_rate_limit(uuid)` | Internal (from `place_order`) | Enforces 5 orders per buyer per 10 minutes via `order_attempts`. Execute revoked from PUBLIC / anon / authenticated |
| `check_inquiry_rate_limit(text)` | Internal (from `submit_inquiry`) | Enforces 5 inquiries per `rate_key` per 10 minutes via `inquiry_attempts`. Execute revoked from PUBLIC / anon / authenticated (`20261224220000_inquiries.sql`) |
| `submit_inquiry(text × 5)` | Anon, authenticated, service_role | `p_name`, `p_email`, `p_order_number`, `p_message`, `p_rate_key`. Validates non-empty fields and length caps, lowercases email, rate-limits, inserts one `inquiries` row, returns the new `id`. `SECURITY DEFINER`, `search_path = public, pg_temp`, PUBLIC execute revoked; zero overloads (`20261224220000_inquiries.sql`) |
| `place_order(text × 8)` | Signed-in user | Address (6) + phone + `p_idempotency_key`. Checks rate limit and minimum order, writes the order / phone / price snapshot, moves stock, clears the bag, leaves `payment_status` `unpaid`. Same `(user_id, idempotency_key)` returns the existing order. Execute granted to `authenticated` only (7-arg overload dropped) |
| `cancel_order(uuid)` | Owner of a placed unpaid order, or admin | Restores stock; refuses paid; allows only non-blocking pre-booking shipments (`queued`/`failed`, null awb); marks those pre-booking shipment rows `cancelled` (`20261210120000_cancel_order_nonblocking_shipment.sql`) |
| `mark_order_returned(uuid)` | Admin | Post-ship return confirmation. Requires paid + shipment in `booked`/`in_transit`/`delivered`/`returned`. Sets `orders.returned_at`, marks eligible shipments `returned`, restores `order_items` stock once. Second call returns a clean no-op jsonb (`already_returned`). `SECURITY DEFINER`, fixed `search_path`, PUBLIC/anon execute revoked (`20261224130000_mark_order_returned.sql`) |

| `get_own_order_shipment(uuid)` | Authenticated owner of the order | Returns one row: `status`, `courier`, `awb` for the latest shipment on that order (`created_at` desc). Ownership via `auth.uid()` join—never trusts a caller user id. Does not return `last_error` or `label_url`. `SECURITY DEFINER`, fixed `search_path`, PUBLIC/anon execute revoked (`20261217110000_customer_order_shipment.sql`). No owner select policy on `shipments`. |
| `is_order_return_eligible(uuid)` | Authenticated caller | `SECURITY DEFINER` helper used by `return_requests` INSERT WITH CHECK. True when `auth.uid()` owns the order, `payment_status = paid`, `returned_at` is null, shipment `status = delivered` and `now() <= shipments.updated_at + interval '7 days'`, and that order has no `open`/`approved`/`completed` return request. Does not expose shipment secrets. `search_path = public, pg_temp`, PUBLIC/anon execute revoked (`20261224190000_return_requests.sql`) |
| `get_own_order_return_window(uuid)` | Authenticated owner of the order | Returns one row: `shipment_status`, `delivered_at` (`shipments.updated_at` when status is `delivered`, else null). Never returns `last_error` or `label_url`. Does not change `get_own_order_shipment`. `SECURITY DEFINER`, `search_path = public, pg_temp`, PUBLIC/anon execute revoked (`20261224190000_return_requests.sql`) |
| `approve_return_request(uuid, text)` | Admin | `open` → `approved`. Optional admin note. Idempotent when already approved. `SECURITY DEFINER`, `search_path = public, pg_temp`, PUBLIC/anon execute revoked (`20261224190000_return_requests.sql`) |
| `reject_return_request(uuid, text)` | Admin | `open` \| `approved` → `rejected`; sets `resolved_at`. Idempotent when already rejected. Same security posture as approve |
| `complete_return_request(uuid, text)` | Admin | `approved` → `completed`; calls `mark_order_returned` once in the same transaction (stock restore only via 3A.4). Idempotent when already completed. Same security posture as approve |
| `fulfill_order(uuid)` | Admin | Moves `placed`+`paid` to `fulfilled` |
| `submit_review(...)` | Buyer | Inserts one review when the buyer has a paid non-cancelled order containing the product; refuses unpaid/failed/expired (`20261224200000_verified_buyer_reviews.sql`). `SECURITY DEFINER`, `search_path = public, pg_temp`, PUBLIC/anon execute revoked |
| `delete_review(uuid)` | Author or admin | Removes a review (hard delete; desk `/admin/reviews` uses this) |
| `list_reviews(...)` | Public | Review text, display name (not email), and `verified_buyer` boolean (paid non-cancelled order for that product). Return signature replaced in `20261224200000_verified_buyer_reviews.sql` (`SECURITY DEFINER`, `search_path = public, pg_temp`) |
| `set_customer_role(uuid, text)` | Admin | Changes a role, and refuses to demote the last admin |
| `product_units_sold()` | Admin | Units sold per product where `payment_status = paid`, `status <> cancelled`, and `returned_at` is null (same `isPaidRevenueOrder` rule as desk revenue / spentCents; `SECURITY DEFINER`, fixed `search_path`, PUBLIC execute revoked) |
| `expire_stale_orders()` | Service role | Expires `placed` + `unpaid`/`failed` older than 30 minutes; restores stock once (`expired_at`); best-effort enqueues `order:{id}:expired` into `email_outbox` (enqueue errors swallowed). Paid never touched. Fixed `search_path`; PUBLIC/anon/authenticated execute revoked (`20261217100000_expire_failed_payment_orders.sql`, email enqueue in `20261224160000_expire_stale_orders_email.sql`) |
| `enqueue_ops_job(...)` | Service role | Inserts a queued job |
| `claim_ops_jobs(integer)` | Service role | Locks due jobs and marks them running |
| `enqueue_email_outbox(text, text, text, uuid, jsonb, timestamptz)` | Service role | Idempotent insert into `email_outbox`. Duplicate `idempotency_key` returns the existing row id without a second insert. `SECURITY DEFINER`, `search_path = public, pg_temp`, PUBLIC/anon/authenticated execute revoked (`20261224140000_email_outbox.sql`) |
| `claim_email_outbox(integer)` | Service role | Locks due `queued` rows with `FOR UPDATE SKIP LOCKED` (`run_after <= now()`, `attempts < 5`), sets `status = 'processing'`, increments `attempts` once, returns claimed rows. Batch size clamped 1..10. `SECURITY DEFINER`, `search_path = public, pg_temp`, PUBLIC/anon/authenticated execute revoked (`20261224150000_email_outbox_cron.sql`). pg_cron job `earthhitta-email-outbox` (`* * * * *`) POSTs `/api/ops/email` using vault secret **names** `earthhitta_site_url` and `earthhitta_cron_secret` |
| `set_default_customer_address(uuid)` | Authenticated owner | Sets one `customer_addresses` row as default for `auth.uid()` after verifying ownership; clears any other default for that user in the same transaction. Raises when unauthenticated or address missing/not owned. `SECURITY DEFINER`, `search_path = public, pg_temp`, PUBLIC/anon execute revoked (`20261224170000_customer_addresses.sql`) |

## Access

Row Level Security is on for every table above. Anon can read published catalog, editorial, journal, and SEO rows, and can insert a newsletter address (cannot update or select `newsletter_subscribers`; unsubscribe is a signed-token route that uses the service-role client). Anon can read `product_images` and `product_variants` only for published parent products; inactive variants are hidden from anon. Customers read and write their own cart and read their own orders. They do not insert or update orders. Customers own `customer_addresses` rows (`user_id = auth.uid()`) for select/insert/update/delete; anon and other users see zero rows and cannot mutate. Customers own `wishlist_items` rows (`user_id = auth.uid()`) for select/insert/delete (no update); anon and other users see zero rows and cannot mutate. Wishlist reads filter to published products in the app; saving never moves stock. Customers own `return_requests` rows for select and eligible insert (paid + delivered within 7 days); they cannot update or delete. Admins select `return_requests` via `is_admin()` and mutate via approve/reject/complete RPCs. Public contact inquiries insert only through `submit_inquiry` (rate-limited); anon and non-admin authenticated cannot SELECT/UPDATE/DELETE `inquiries`. Admins select and update `inquiries` via `is_admin()` (mark resolved / reopen). `inquiry_attempts` has no public policies. Admins read and write the catalog (including images, variants of unpublished products, inactive variants, and PDP jsonb fields), journal, SEO, settings, and customer roles, and can read `shipments`, `ops_jobs`, and `email_outbox`. Admins can select and insert `order_refund_notes` (append-only ledger); anon and customers cannot. Admins can select `email_outbox` only (no insert/update/delete via RLS); anon and customers cannot select or write it. Customers cannot select `shipments` directly; they read status/courier/awb for their own order only through `get_own_order_shipment`. Stock moves through `place_order`, `cancel_order`, `expire_stale_orders`, and `mark_order_returned`, which lock product rows. Authenticated `UPDATE` on `orders` is revoked, so the desk phone correction, `razorpay_order_id`, and `payment_status` are written with the service-role client. `payment_status = paid` is written only by the Razorpay webhook. Only the service role can enqueue or claim ops jobs, and only the service role can enqueue or claim `email_outbox` rows.

Foreign keys are indexed. `orders(user_id, created_at desc)` supports the account history. `customer_addresses(user_id, created_at desc)` and the partial unique default index support account address CRUD. `wishlist_items(user_id, created_at desc)` and unique `(user_id, product_id)` support saved items. `return_requests` indexes `(user_id, created_at desc)`, `(status, created_at desc)`, `(order_id, created_at desc)` plus partial unique one open per order support intake and the desk queue. `order_refund_notes(order_id, created_at desc)` supports the desk ledger. `email_outbox(order_id)` (partial, non-null) and `email_outbox(status, run_after)` where `queued` support order lookup and the claim runner. `products(slug)` and `journal_posts(slug)` support routes. `product_images(product_id)` and `product_variants(product_id)` support the PDP.

## Product PDP jsonb shapes

Validated in `lib/validation.ts` (`productRitualStepsSchema`, `productResultsPanelSchema`). Empty or invalid values parse to `null` so pages can omit the sections.

`products.ritual_steps`:

```json
{
  "title": "The Evening Radiance Ritual",
  "intro": "…",
  "steps": [{ "number": "1", "title": "…", "body": "…" }]
}
```

`products.results_panel`:

```json
{
  "eyebrow": "Documented Efficacy",
  "title": "Observed Over 28 Lunar Days",
  "intro": "…",
  "attribution": "Independent Third-Party Dermatological Panel",
  "stats": [{ "value": "96%", "body": "…" }]
}
```
