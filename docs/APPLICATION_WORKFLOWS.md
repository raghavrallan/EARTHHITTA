# Application workflows

## Visit and shop

1. Home, shop, collection, ingredients, story, and journal load published rows through `createPublicClient()`. The query keeps `published = true`.
2. A formulation card links to `/products/[slug]`. That page shows the photograph, the stored rupee price, the batch badge, stock, product-field fact chips near add to bag, the use notes, a botanicals accordion when botanicals are named in the copy, craft steps styled as phases, Four Pillar Botanicals from copy, Designed to Pair companions, a review summary built from stored ratings, and the review list. Catalog now returns gallery images, variants, ritual steps, and the results panel when those columns and tables exist; this page still shows the primary photograph and does not render those panels or scent/dosha copy.
3. Add to bag requires a session. A visitor is sent to `/login?next=` and returns to the same path.
4. The bag is one row in `carts` per profile, created when the account is created.
5. Quantity is checked against current stock before it is saved.
6. Cart changes stay in Postgres. The header count reads that cart.

## Checkout

1. The bag page and `/checkout` list the lines, with photos, beside the delivery form. The quote comes from `cart_quote`. Placing the order from either page calls `place_order`.
2. The quote uses `store_settings`: shipping is `shipping_cents` until the subtotal reaches `free_shipping_threshold_cents`, then shipping is zero. Tax is `subtotal * tax_rate_bps / 10000`. Every amount on the page is rupees.
3. The form collects the delivery address and a phone number. The action checks both with Zod. The phone needs at least 10 digits after non-digits are stripped.
4. `place_order` checks the address and the same phone rule, locks the product rows, rejects a line that is unpublished or short on stock, writes the order, the phone, and a price snapshot, decrements stock, and clears the bag. `payment_status` stays `unpaid`.
5. A failure inside `place_order` leaves the bag and the stock unchanged.
6. While `store_settings.currency` is not INR, or `RAZORPAY_KEY_ID` or `RAZORPAY_KEY_SECRET` is missing, the page says no card is charged and the customer lands on `/account/orders/[id]`.
7. When the currency is INR and both keys are set, the server creates a Razorpay order for `total_cents` paise, stores `razorpay_order_id` with the service-role client, and the browser opens Razorpay Checkout with the key id. The secret stays on the server. If `SUPABASE_SERVICE_ROLE_KEY` is missing, the stamp and `markPaymentFailed` return a plain checkout error (no env names) and never leave a half-written `razorpay_order_id`; the webhook still returns 5xx so Razorpay retries. The webhook is the only writer of `payment_status = paid`, and that write queues `book_shipment`. A failed payment sets `payment_status` to `failed` and does not book a courier. Cancelling the `placed` order still restores the stock. Webhook error responses stay generic (details logged server-side only).

## Order life

1. New orders are `placed` and `unpaid`.
2. The customer can cancel a `placed` unpaid order. Stock returns. Paid orders cannot be cancelled from the shop or desk (refunds stay out of band). A blocking shipment also refuses cancel; a pre-booking `queued`/`failed` row with null `awb` does not block unpaid cancel, and that shipment row is marked `cancelled` in the same transaction.
3. An admin can fulfill a `placed` paid order, or cancel a `placed` unpaid order with the same stock return when no blocking shipment exists.
4. `placed` orders that stay `unpaid` or `failed` for 30+ minutes are expired by `expire_stale_orders` (checkout opportunistic + `earthhitta-expire-stale-orders` every 15 minutes). Stock is restored once. Paid orders are never expired.
5. Fulfilled, cancelled, and expired orders do not change again via the shop flows.

## Reviews

1. A signed-in customer can review a formulation after a non-cancelled order that contains it.
2. One review per customer per formulation.
3. The home reflections section lists those reviews. With none, it says so. Sample patron quotes from the Stitch artboard are not inserted.
4. An admin moderates on `/admin/reviews`: recent reviews with formulation, rating, excerpt, reviewer, and date. Remove confirms with the product and reviewer names, then calls `delete_review` (hard delete). Customer author-delete rules stay the same.

## Account

1. Register writes `auth.users`. A trigger writes `profiles` with role `customer` and an empty cart. On the hosted project, email confirmation is on, so the session starts after the person confirms the email.
2. Login creates the session cookie. An unconfirmed email is reported as such.
3. `/account` shows order count, open orders, amount spent, and the recent orders.
4. `/account/profile` shows those figures plus the bag count, the name form, sign out, the delivery address and phone from the latest order that is not cancelled, the current bag, the person's own reviews, the formulations on those orders, and the order cards. A missing phone is shown as "No phone". The password form asks for the current password and a confirmation. A wrong current password does not change anything. A successful change signs out other sessions.
5. `/account/orders/[id]` shows the lead photo, each line with the formulation summary, the address, the phone, order status (including **Expired**), payment label (including **Failed**), own shipment status/courier/awb when present (`get_own_order_shipment` — never `last_error` or `label_url`), and subtotal, delivery, tax, and total. Cancel appears only when `cancel_order` would succeed: `placed`, not paid, and no blocking shipment (pre-booking `queued`/`failed` with null `awb` is allowed). Other orders for the same person are listed under it (cards show status · payment and a short shipment line when present). With no other order, the page links to the shop.
6. The person icon in the header opens a menu. A signed-in person sees their name, account, orders, profile, bag, shop, the desk when they are an admin, and sign out. A visitor sees sign in and create account. The account sidebar lists the same destinations, plus open orders, amount spent, and the bag count.
7. Sign out clears the session.
8. Password recovery from the hosted project goes to the person's inbox. The mail catcher at `http://127.0.0.1:54324` only sees mail from the local Docker stack.

## Staff

1. Role lives on `profiles.role` and is only `customer` or `admin`. A customer cannot change it.
2. `/admin` requires role `admin`. The proxy redirects everyone else.
3. Server actions check the role again. Reads use the cookie client after `requireAdmin()`.
4. The desk shell is shared. On a wide screen the rail is about 16rem. On a phone the same links sit in a horizontal nav. The Orders link shows how many orders are still `placed`. The Formulations link shows a low-stock badge when any product is at or under the threshold and opens `/admin/products?stock=low`. The top bar names the section, shows the signed-in name and email, and Sign out (same `signOut` as the shop). Search submits `q` to the current list on customers, orders, formulations, collections, reviews, journal, and search entries. Desk lists page with an incomplete warning when more rows exist than the page size (`DESK_PAGE_SIZE` 100 from `lib/desk-helpers`).
5. Each desk page calls `requireAdmin()` inside its own `<Suspense>` boundary. The layout boundary is not enough.
6. `/admin` keeps the date range as `from` and `to` (real `YYYY-MM-DD` calendar days via `isCalendarDate` / `dayParam`; nonsense days like `2026-13-40` fall back to the default 30-day window and never 500). Revenue and average order value count orders with `payment_status = paid` and `status <> cancelled` (`isPaidRevenueOrder`); the Orders card counts non-cancelled checkouts (including unpaid—differs from revenue on purpose). The page also counts new accounts, orders in the range that are still `placed`, placed orders awaiting payment, formulations at or under `low_stock_threshold`, and new newsletter subscribers. Under the cards: paid non-cancelled revenue by day, matching line revenue by collection, a recent-orders table, and the low-stock list with links to `/admin/products?stock=low`. A previous window of the same length is compared only when that earlier window has orders. An incomplete warning appears when the ranged order or product fetch cannot load every matching row.
7. `/admin/customers` is a table: name, email, phone from the latest order, non-cancelled checkout count, paid non-cancelled spend (`isPaidRevenueOrder`), last order date, and role. Search matches name or email. Role change asks for confirmation naming the person. The action still calls `set_customer_role`, which refuses to change the caller's own role and refuses to demote the last admin. Lists page when over the desk page size.
8. `/admin/orders` is a table: date, name, email, address (street, city, region, postal code), phone, items, total, payment status, order status, and shipment (airway bill or shipment status). The status filter stays. Optional `from` / `to` (`YYYY-MM-DD` via shared `isCalendarDate`) limit `created_at` on each side that is set: an invalid or impossible end (e.g. `2026-02-30`) counts as blank for that end only; `from` alone is on or after that day, `to` alone is up to and including that day, both set is a bounded window (reversed ends swap), both blank means no date limit. The list and CSV share `applyOrdersDateWindow` so they cannot drift. Fulfill shows only for placed+paid; Cancel shows for placed unpaid without a blocking shipment. Confirms name the customer. Search matches generated `orders.id_text`, name, email, address fields, city, phone, and item name (item hits become `id.in` on the server, capped at 200 line items with a note when capped). Items and shipments load only for the current page’s order ids. Empty states say when a filter or search is active. The list uses DB paging (`DESK_PAGE_SIZE` 100). Export CSV via `/admin/orders/export` after `requireAdmin()` includes pack columns (email + address) for the full filtered set via `fetchAllCsvRows` (stable `created_at, id` order; paged item reads); formula-risk cells are prefixed with `'`.
9. `/admin/products` is a table: name, collection, price, stock, published, and units sold on paid non-cancelled orders (from `product_units_sold`, same `isPaidRevenueOrder` rule as revenue / spentCents). Stock at or under the low-stock threshold is marked. `?stock=low` applies `.lte("stock", threshold)` on the paged query. New and Edit open a dialog with the formulation fields, including weight. The image field accepts an HTTPS URL paste or a browser-direct upload into `product-images` (signed URL after admin metadata check; bytes never go through the Server Action). Save confirms the storage path and object, then stores the public URL (`validateImageUrl`). Failed saves remove only validated orphan paths, show the first Zod message (or a mapped DB sentence), and reopen with the typed draft for that edit key (cookie when it fits; sessionStorage when it does not). Archive asks for confirmation. Delete asks for confirmation. If the formulation is already on an order, delete archives it instead.
10. `/admin/reviews` lists recent reviews for moderation. Remove uses `delete_review` after confirm; there is no soft-hide flag.
11. `/admin/collections` is a table of nav name and optional page headline. Search matches name, slug, or headline. `/admin/journal` is a table of title, optional author, and published state. Essay image fields use the same signed-upload control and shared `product-images` bucket under a `journal/` prefix. Saving sets `published_at` only when an essay first becomes published; edits to an already-published essay keep the prior timestamp; unpublishing clears it. Failed essay saves reopen the editor with the typed draft for that edit key. `/admin/seo` is a table of path and title. Saving an existing entry updates by the original path so a rename does not leave a stale row; a new path inserts and rejects duplicates; delete removes after confirm and reports not found when no row matched. Search matches title, slug, or author on the journal, and path or title on search entries.
12. `/admin/settings` edits the announcement, free-shipping threshold, shipping amount, tax basis points, and low-stock threshold on `store_settings`. The update does not write `currency`.
13. `/admin/operations` lists formulation weights, the latest orders, and `ops_jobs`. The same formulation dialog can add, edit, archive, or delete a row. The weight form stays. Queue shipment is offered only for placed+paid orders and asks for confirm; a blank phone keeps the stored value, a non-blank phone must have at least 10 digits; failures map to short desk sentences (no raw provider text). It writes the phone with the service-role client when provided, upserts a queued shipment, then inserts a `book_shipment` job. A missing service-role key surfaces as a plain desk notice (no env names). `node scripts/run-jobs.mjs` asks `POST /api/ops/jobs` to claim and run that job. `book_shipment` refuses until the currency is INR, the order is paid, the phone has 10 digits, and the Shiprocket settings are set. See `docs/OPERATIONS.md`.
14. `node scripts/create-admin.mjs <email> <password> [full name]` creates that account if needed and sets `profiles.role` to `admin`. The email and password are command arguments. They are not read from `.env.local`. The script does not place an order.

## Newsletter

1. The sanctuary form inserts a lowercased email.
2. A duplicate email is reported as already subscribed.
3. Addresses are visible to admins, not to the public.
