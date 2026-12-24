# Business logic

Rules live in `store_settings` and in the SQL functions, not in page components.

## Money

Prices are integer paise and every screen prints them as rupees. The seed prices match the formulations on the flagship screen: Kumkumadi ₹68, ubtan ₹44, hair oil ₹52, mindful tea ₹32, digestive tea ₹30, lip oil ₹26. Those are the stored amounts, not a conversion from dollars.

## Delivery and tax

`quote_amounts` reads the single settings row (and optional promo args).

- Subtotal is the sum of price times quantity for published lines.
- Shipping is `shipping_cents` when the subtotal is above zero and below `free_shipping_threshold_cents`. Otherwise shipping is zero.
- Tax is `subtotal * tax_rate_bps / 10000`.
- Optional `p_discount_code` (default null) applies one SQL-computed percent or fixed discount on the subtotal (`discount_cents`); total is `subtotal + shipping + tax - discount_cents`. Clients never supply a discount amount or total. Single code only (no stacking). Invalid / inactive / not-yet-started / expired / below-`min_subtotal_paise` / exhausted / per-user-exceeded codes raise clear errors.
- The seeded shop charges ₹8 delivery under ₹75 and no tax. Both numbers are rows, so a later change does not require a code edit. Checkout enforces `minimum_order_cents` on merchandise subtotal (seed default 19900 paise) and again on the **post-discount** order total (Owner decision 4). `/admin/settings` edits the announcement, the free-shipping threshold, the shipping amount, the minimum order, the tax basis points, and the low-stock threshold. That save does not write `currency`. `store_settings.currency` is `INR`.
- Announcement copy may include `{{minimum_order}}`. `formatAnnouncement` in `lib/announcement.ts` replaces that token from `minimum_order_cents` when the chrome and home load settings. If the minimum is missing or not positive, the helper drops the `over {{minimum_order}}` phrase. Seed does not hardcode a complimentary-sample threshold below the real minimum.

## Bag

A line quantity is 1 to 10. The stock trigger rejects a quantity the batch cannot fill. `place_order` locks the product rows, checks stock again, writes the order, copies the name and unit price onto `order_items`, decrements stock, appends `stock_ledger` `place` rows (`delta = -qty`) in the same transaction, and empties the bag. A failure before the commit leaves stock, the bag, and the ledger as they were.

## Wishlist

`wishlist_items` stores saved formulations per signed-in owner (unique per user and product). Saving or removing a wishlist row never reserves or decrements stock. Account reads list only published products; unpublished rows stay hidden. Add to bag from `/account/wishlist` uses the normal cart path.

## Orders

New orders are `placed` with `payment_status` `unpaid`. Checkout stores a phone with at least 10 digits on the order. The catalog currency is INR. While the Razorpay key id or secret is missing, checkout does not open Razorpay and the page says no card is charged. When both keys are set, checkout creates a Razorpay order for the SQL `orders.total_cents` (post-discount) and opens Checkout.js. The client cannot forge the charge amount. The webhook is the only writer of `payment_status = paid`, and that is what queues the courier. A failed payment is `failed` and does not book a courier. The booking rules are in `docs/OPERATIONS.md`.

`place_order` (address, phone, idempotency key, optional `p_discount_code` default null) reserves stock and writes matching `stock_ledger` `place` rows. When a code is present it locks the `discount_codes` row (`FOR UPDATE`), re-checks limits, stores `discount_code` / `discount_cents` on `orders`, increments `used_count`, and inserts one `discount_redemptions` row (unique `order_id` — no stacking). Idempotent retries return the existing order without a second redemption. It enforces `minimum_order_cents` on subtotal and on the post-discount total, a unique `(user_id, idempotency_key)` so retries return the same order, and `check_order_rate_limit` — **5 orders per buyer per 10 minutes** via the internal `order_attempts` table. `expire_stale_orders` releases that reservation for `placed` orders still `unpaid` or `failed` after 30 minutes (exactly once; paid orders are never expired) and appends `stock_ledger` `expire` rows (`actor = cron`) alongside the stock restore. While the order is still `placed`, `payment_status` is `unpaid` or `failed`, `expired_at` is null, and age is strictly under 30 minutes, the owner may **Pay again** on `/account/orders/[id]` (`resumeOrderPayment`). That path never calls `place_order` and never changes stock or the ledger; it reuses an existing unpaid `razorpay_order_id` when present (Owner decision 6) or creates and stamps one atomically. A capture while still `placed` and under 30 minutes (including failed → paid) remains allowed; late capture after expiry still hits the webhook refund-required path. Cancel also restores stock (and writes `stock_ledger` `cancel` rows) for unpaid placed orders when the RPC allows it.

The buyer or an admin can cancel a `placed` unpaid order. Stock goes back and `stock_ledger` records `cancel` deltas. Cancel is refused when `payment_status` is `paid`, or when a blocking shipment exists (any shipment that is not `queued`/`failed` with a null airway bill). An unpaid order with only a mistaken pre-booking shipment (`queued` or `failed`, null `awb`) can still be cancelled; that shipment row is marked `cancelled` in the same transaction. An admin can mark a `placed` **paid** order `fulfilled`. Fulfilled and cancelled orders stay that way.

Refunds stay manual and out of band. The desk order detail page (`/admin/orders/[id]`) has an append-only `order_refund_notes` ledger (amount in paise plus a note) for recording those refunds (`20261224120000_order_refund_notes.sql` — local/CI until owner applies on hosted). Saving a note does not call the Razorpay Refund API and does not change `payment_status`. Paid cancel remains refused.

Post-ship returns are confirmed by an admin on `/admin/orders/[id]` via `mark_order_returned` (`20261224130000_mark_order_returned.sql`, ledger wire in `20261224230000_stock_ledger.sql` — local/CI until owner applies on hosted). Shiprocket RTO may set `shipments.status = 'returned'` without restoring stock; stock restore, `orders.returned_at`, and `stock_ledger` `return` rows happen only on admin confirmation. The RPC is idempotent (`returned_at` already set → no second stock restore or ledger write). Unpaid or unshipped orders are refused. Paid cancel stays refused.

Customers may submit a return request on `/account/orders/[id]` for their own **paid** order whose shipment is **delivered**, within **7 days** of delivery (`now() <= shipments.updated_at + interval '7 days'` when `status = 'delivered'`; there is no `orders.delivered_at`), with `returned_at` null and no blocking `open` / `approved` / `completed` request on that order. `is_order_return_eligible` enforces that matrix in SQL; the account UI reads `get_own_order_return_window`. Max one `open` request per order (partial unique index). Rejected requests do not block a later intake. The desk queue is `/admin/returns` (`approve_return_request` / `reject_return_request` / `complete_return_request`). Completing an **approved** request calls `mark_order_returned` once in the same transaction so stock is never double-restored. Migration `20261224190000_return_requests.sql` is local/CI until the owner applies on hosted.

## Reviews

`submit_review` requires a signed-in buyer with a **paid** (`payment_status = 'paid'`) and non-cancelled order that contains the formulation, a rating from 1 to 5, and at least 20 characters. Unpaid, pending, failed, and expired orders are rejected. One review per person per formulation. `list_reviews` returns a `verified_buyer` flag when the reviewer still has a paid non-cancelled order for that product. The home reflections list reads `list_reviews`. An empty list stays empty. Moderation is a hard delete through `delete_review` (author or admin); there is no soft-hide flag. Deleted reviews stay out of public averages and counts. The desk screen is `/admin/reviews` and shows matching order id, order status, payment status, and verified-buyer context.

## Stock

Each seeded formulation starts at 40, the batch cap named on the flagship screen. That number is inventory, not a sold-unit count. Every stock mover appends an immutable `stock_ledger` row in the same transaction: `place` (negative), `cancel` / `expire` / `return` (positive), and desk `adjust` / future `bulk` via `admin_adjust_product_stock`. Direct client insert/update/delete on `stock_ledger` is denied; a BEFORE UPDATE trigger rejects mutation except the FK `orders` `ON DELETE SET NULL` that nulls `order_id` after the order is deleted. Formulations desk `saveProduct` sets stock through `admin_adjust_product_stock` (existing products when stock changes; new products with `stock > 0` insert at 0 then adjust so the initial `+stock` `adjust` row is recorded). Dashboard revenue, average order value, customer spentCents, and units sold (`product_units_sold` / `unitsSold`) count only orders with `payment_status = paid`, `status <> cancelled`, and `returned_at` null (`isPaidRevenueOrder`). A paid order that is later cancelled or admin-confirmed returned counts 0. Dashboard order count and customer checkout count still mean non-cancelled checkouts (including unpaid and expired), on purpose.
