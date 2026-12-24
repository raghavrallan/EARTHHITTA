# API and services

The app mutates data through Server Actions. The JSON route handlers are the only calls that belong in Apidog. Import [apidog/earthhitta.openapi.json](apidog/earthhitta.openapi.json) with Apidog’s OpenAPI import. The local server is `http://localhost:3000`. Copy the `sb-yagjnglohlhdazcabxvv-auth-token` cookie from a signed-in browser for the bag. Leave `JOBS_SECRET` and the Razorpay webhook secret out of a shared project.

Server Actions are not in that file. Next.js posts them as a flight body with an action id that changes on each build, so a saved curl stops working after the next compile. Checkout, the desk, the profile forms, and OAuth consent Approve/Deny (`app/oauth/consent/actions.ts`) stay in the browser. Cookie JSON mutations on `POST /api/cart` and `POST /api/newsletter` require same-origin `Origin` or `Referer` (Phase **3G.1**); see [SECURITY.md](SECURITY.md).

## Route handlers

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/api/home` | Published home content from Postgres. |
| GET | `/api/cart` | The signed-in bag and quote. Empty when signed out. |
| POST | `/api/cart` | `{ productId, quantity? }`. Requires same-origin `Origin` or `Referer` (403 otherwise). 401 when signed out. |
| POST | `/api/newsletter` | `{ email }`. Requires same-origin `Origin` or `Referer` (403 otherwise). 400 for a bad address. Duplicate returns `{ created: false }`. |
| GET/POST | `/api/newsletter/unsubscribe` | Signed token query/body (`token`). HMAC-SHA256 with env **name** `NEWSLETTER_UNSUBSCRIBE_SECRET`; missing/malformed/tampered → 400 clean HTML (no secrets). Valid token sets `unsubscribed_at` via service-role client (idempotent; unknown email does not leak). |
| GET | `/admin/newsletter/export` | Admin session required (`requireAdmin()`). CSV of the filtered harvest list (`status`, `q`); formula-risk cells escaped; `text/csv; charset=utf-8`, attachment `newsletter-subscribers.csv`, `Cache-Control: no-store`. |
| POST | `/api/razorpay/webhook` | Checks `X-Razorpay-Signature`. `payment.captured` sets `payment_status` to `paid`, best-effort enqueues `order_confirmation` (`order:{id}:confirmation`) via `lib/email/hooks.ts`, then queues `book_shipment`. `payment.failed` sets `failed` on an unpaid match, best-effort enqueues `payment_failed` only when the order is still `placed` and `failed`, and does not queue a courier. Enqueue failures never change the webhook `{ ok: true }` ack on those paths. DB failures return a plain error body (no `details` / Postgres message); details are logged server-side. |
| POST | `/api/ops/jobs` | Bearer `CRON_SECRET` or `JOBS_SECRET`. Claims up to 10 jobs and runs them. Returns `{ claimed, done, retried }`. Missing/bad bearer → 401. Unhandled runner failure → 500 with `{ error: "Failed to process ops jobs" }` only (no Postgres/`error.message` leak; logged server-side). |
| GET/POST | `/api/ops/email` | Bearer `CRON_SECRET` only (constant-time). Claims up to 10 due `email_outbox` rows via `claim_email_outbox` and sends them. Returns `{ claimed, sent, retried, failed, skipped }` (counts only; no PII/secrets). Missing/bad bearer → 401 `{ error: "Unauthorized" }`. Unhandled runner failure → 500 with `{ error: "Failed to process email outbox" }` only. |
| GET | `/auth/callback` | Browser redirect. Exchanges the email `code` and sends the person to `next`. |
| GET | `/admin/orders/export` | Admin session required (`requireAdmin()`). CSV of the filtered orders desk set (`status`, `q`, `from`, `to`; each blank or invalid date end is open on that side, both blank = no date limit; reversed ends swap). Uses the same `applyOrdersDateWindow` helper as `/admin/orders`. Pack columns include email and address; `fetchAllCsvRows` pages the full filtered set with stable `created_at, id` order past PostgREST max_rows; order-item reads are paged per id chunk; formula-risk cells are escaped. The orders list page itself uses `lib/desk-helpers` (`DESK_PAGE_SIZE` 100), not this CSV pager. |

## Server actions

| Action | File | Effect |
| --- | --- | --- |
| `addToCart`, `setCartQuantity`, `removeCartItem` | `app/actions.ts` | Bag lines for the signed-in cart. |
| `subscribeToSanctuary` | `app/actions.ts` | Newsletter insert. |
| `submitInquiryAction` | `app/contact/actions.ts` | Public contact form. Zod `inquiryInputSchema`; calls `submit_inquiry`. SQL derives the throttle key from request IP / email (`p_rate_key` ignored). Rate-limit and validation errors are user-facing only (no stack traces). No acknowledgement email in this PR. |
| `resolveInquiryAction`, `reopenInquiryAction` | `app/admin/inquiries/actions.ts` | Admin only (`requireAdmin()`). Mark an inquiry resolved or reopen it via cookie-session UPDATE (`is_admin()` RLS). |
| `signIn`, `signUp`, `requestPasswordReset`, `updatePassword`, `signOut` | `app/auth/actions.ts` | Auth. |
| `placeOrder`, `previewCheckoutQuote`, `resumeOrderPayment`, `markPaymentFailed`, `refreshAfterCheckout`, `submitReview` | `app/checkout/actions.ts` | `placeOrder` checks the address and phone, optional `discountCode` (single-code Zod), then calls 9-arg `place_order` (idempotency key + SQL rate limit + optional `p_discount_code`). Discount SQL errors map through `mapDiscountError` only when a code was submitted; other failures use `dbMessage`. When INR and both Razorpay keys are set, it creates `createServiceClient()` **before** `createRazorpayOrder` for SQL `orders.total_cents` (post-discount), then stamps `razorpay_order_id`. Missing service-role key → plain checkout error (no env names); webhook missing key still 5xx. Unpaid `place_order` enqueues no mail. `previewCheckoutQuote` runs 4-arg `quote_amounts` via the service client for the signed-in cart (execute revoked from authenticated). `resumeOrderPayment` resumes Checkout for an own `placed` unpaid/failed order under 30 minutes: validates a UUID first, requires `checkoutChargesCard()`, never calls `place_order` / never changes stock; reuses existing `razorpay_order_id` or creates and stamps atomically (race re-reads stamped id). `markPaymentFailed` sets `failed` on that person's unpaid Razorpay order and does not book a courier. `refreshAfterCheckout` revalidates the shop after checkout. |
| `updateName`, `changePassword`, `cancelOrder` | `app/account/actions.ts` | Profile and password. `cancelOrder` calls `cancel_order` then best-effort enqueues `order_cancelled` (`order:{id}:cancelled`); enqueue failure never fails the cancel action. |
| `createCustomerAddress`, `updateCustomerAddress`, `deleteCustomerAddress`, `setDefaultCustomerAddress` | `app/account/addresses/actions.ts` | Owner saved addresses. Zod create/update matching checkout (phone ≥10 digits); delete / set-default by id. Set-default calls `set_default_customer_address`. Revalidates `/account/addresses`, `/account/profile`, `/account`. Owner-only RLS. |
| `toggleWishlistItem`, `removeWishlistItem` | `app/account/wishlist/actions.ts` | Owner wishlist. Zod `productId`; insert or delete `wishlist_items`; revalidates `/account/wishlist`, `/shop`, and the product page. Never moves stock. Signed-out toggle returns `code: "auth"`. |
| `submitReturnRequest` | `app/account/orders/actions.ts` | Owner return intake. Zod order id + reason (1..1000); reads `get_own_order_return_window`; eligibility (paid + delivered within 7 days + no blocking request); inserts `return_requests` as `open`. RLS calls `is_order_return_eligible`. Insert failures map to user-safe copy. |
| `approveReturnRequestAction`, `rejectReturnRequestAction`, `completeReturnRequestAction` | `app/admin/returns/actions.ts` | Admin only. Zod request id + optional note. Call `approve_return_request` / `reject_return_request` / `complete_return_request`. Complete calls `mark_order_returned` once inside SQL; best-effort `order_returned` mail after success. |
| `saveProduct`, `deleteProduct`, `setProductListed`, `bulkPublishProducts`, `bulkArchiveProducts`, `bulkSetProductStock`, `saveCollection`, `saveJournal`, `saveSeo`, `deleteSeo`, `saveSettings`, `setRole`, `fulfillOrderAction`, `cancelOrderAction`, `deleteReviewAction`, `createCatalogImageUpload`, `deleteOrphanMedia` | `app/admin/actions.ts` | Desk. Admin only. `deleteReviewAction` calls `delete_review` only (no direct table delete). `saveCollection` updates nav name, optional page headline, and the other collection fields. `saveJournal` accepts an optional author and sets `published_at` only on first publish. `saveSeo` updates by original path; `deleteSeo` removes a row. Failed product/journal saves preserve a short-lived draft cookie. Fulfill/cancel map RPC errors to desk sentences and redirect with the active orders list filters (`status`, `q`, `from`, `to`, `page`) plus notice. After `cancel_order` succeeds, `cancelOrderAction` best-effort enqueues `order_cancelled`. `bulkPublishProducts` / `bulkArchiveProducts` / `bulkSetProductStock` update selected product ids only (zod via `lib/bulk-catalog`); stock set calls `admin_adjust_product_stock` with reason `bulk` when stock changes. `saveSettings` writes the announcement, free-shipping threshold, shipping amount, **minimum order**, tax basis points, the low-stock threshold, and sanctuary / newsletter / footer copy. It does not write `currency`. `createCatalogImageUpload` validates file metadata (name, MIME jpeg/png/webp/avif, size ≤ 5 MB) after `requireAdmin()` and returns a signed upload URL for the browser; it does not accept file bytes. `saveProduct` / `saveJournal` accept optional `imageStoragePath`, confirm the path under `products/` or `journal/` and that the object exists, then write the public HTTPS URL. Upload-then-close without save can leave an orphan in `product-images`. `deleteOrphanMedia` (`requireAdmin()` first) accepts selected paths under `products/` or `journal/`, re-queries all image URL columns (`products`, `product_images`, `journal_posts`, `editorial_pages`, `collections`), intersects with `filterDeletableOrphanPaths`, deletes only confirmed orphans from Storage `product-images`, and redirects with a safe `?notice=` (never raw storage/SQL). Prefers `SUPABASE_SERVICE_ROLE_KEY` for list/remove when set; otherwise uses the admin cookie session. Missing service-role key does not leak env values. |
| `saveWeight`, `queueShipment` | `app/admin/operations/actions.ts` | Operations desk. Admin only (`requireAdmin()`). `queueShipment` for placed+paid. |
| `retryFailedJob`, `runJobsNow` | `app/admin/operations/job-actions.ts` | Operations desk. Admin only (`requireAdmin()`). `retryFailedJob` re-queues a failed `ops_jobs` row (or marks done when shipment `awb` exists — no Shiprocket re-book). `runJobsNow` calls `runOpsJobs(10)` via the service-role runner. |
| `appendOrderRefundNote` | `app/admin/orders/actions.ts` | Admin only. Zod-validated amount (rupees → paise) and note; inserts into `order_refund_notes` with `created_by`. Does not call Razorpay and does not change `payment_status`. |
| `addCustomerNote`, `deleteCustomerNote` | `app/admin/customers/[id]/actions.ts` | Admin only (`requireAdmin()`). Zod-validated customer/note UUIDs and trimmed body (1..2000). Inserts/deletes `customer_notes` via the cookie-session client (`is_admin()` RLS). Sets `author_id` from the signed-in admin. Revalidates `/admin/customers/[id]` and `/admin/customers`. Never writes notes onto `profiles`; `set_customer_role` untouched. |
| `markOrderReturnedAction` | `app/admin/orders/actions.ts` | Admin only. Zod-validated order id; calls `mark_order_returned`. Maps RPC errors to desk sentences; revalidates order detail, orders list, and dashboard. Idempotent stock restore. After RPC success (including already-returned), best-effort enqueues `order_returned` (`order:{id}:returned`); RPC failure never enqueues. |
| `resendEmailOutbox` | `app/admin/email/actions.ts` | Admin only (`requireAdmin()`). Loads a selected `email_outbox` row and service-role enqueues a **new** row copying template/recipient/order_id/payload with idempotency key `resend:{sourceId}:{iso}`. Original row stays for audit. |
| `createPromoCode`, `updatePromoCode`, `togglePromoCodeActive` | `app/admin/promos/actions.ts` | Admin only (`requireAdmin()`). Insert/update/toggle `discount_codes` via cookie-session client (`is_admin()` RLS). Validates code charset, percent 1–100 / fixed rupees→paise, optional max uses & per-user limit, min subtotal rupees→paise, and starts/ends window. Duplicate code (`23505`) maps to a clean notice. Revalidates `/admin/promos`. |
| `createBotanical`, `updateBotanical`, `deleteBotanical`, `createCraftStep`, `updateCraftStep`, `deleteCraftStep`, `createEditorialPage`, `updateEditorialPage`, `deleteEditorialPage` | `app/admin/content/actions.ts` | Admin only (`requireAdmin()`). CRUD for `botanicals`, `craft_steps`, and `editorial_pages` via cookie-session client (`is_admin()` RLS). Validates slugs, sort orders (strict non-coercing int), trimmed strings, optional editorial image URL, and editorial `extra` JSON. Duplicate slug (`23505`) maps to a clean notice. Revalidates `/`, storefront editorial routes, and `/admin/content`. |


## SQL functions

`cart_quote`, `quote_amounts` (4-arg; optional discount; PUBLIC/anon/authenticated execute revoked), `increment_cart_quantity`, `upsert_cart_item`, `check_order_rate_limit`, `check_inquiry_rate_limit`, `submit_inquiry`, `place_order` (9-arg; optional `p_discount_code`), `cancel_order`, `mark_order_returned`, `admin_adjust_product_stock`, `get_own_order_shipment`, `set_default_customer_address`, `is_order_return_eligible`, `get_own_order_return_window`, `approve_return_request`, `reject_return_request`, `complete_return_request`, `fulfill_order`, `expire_stale_orders` (best-effort `order_expired` enqueue + `stock_ledger` expire rows), `enqueue_email_outbox`, `claim_email_outbox`, `submit_review`, `delete_review`, `list_reviews`, `review_rating_rows`, `set_customer_role`, `product_units_sold`.

### upsert_cart_item

**Type**: Security definer function  
**Returns**: void  
**Grants**: authenticated only  
**Added**: 2026-12-09 (migration 20261209180000)

Atomically adds a product to cart or increments existing quantity, using `INSERT...ON CONFLICT` to prevent unique constraint violations on concurrent first-add.

**Parameters**:
- `p_cart_id` (uuid): User's cart ID
- `p_product_id` (uuid): Product to add
- `p_add_quantity` (integer): Amount to add (1-10)

**Behavior**:
1. Validates cart ownership (must belong to auth.uid())
2. Performs atomic upsert:
   - If cart_item doesn't exist: INSERT with p_add_quantity
   - If cart_item exists: UPDATE quantity = least(10, quantity + p_add_quantity)
3. Validates that new quantity ≤ 10
4. Validates against product stock and published status
5. Rolls back (deletes cart_item) if validation fails

**Use case**: Prevents race conditions when two concurrent requests try to add the same product for the first time (both would see no existing row and try INSERT, causing unique constraint violation).

**Example**:
```typescript
const { error } = await supabase.rpc("upsert_cart_item", {
  p_cart_id: "cart-uuid",
  p_product_id: "product-uuid",
  p_add_quantity: 1,
});
```

**Replaces**: The read-then-write pattern in `app/actions.ts:addToCart`

### increment_cart_quantity

`increment_cart_quantity(uuid, integer)` atomically increments a cart item quantity. Checks stock availability and enforces max quantity of 10. Authenticated only. **Note**: Superseded by `upsert_cart_item` for complete solution including first-add case.

### Order and review functions

Customers cannot insert or update `orders`, and they cannot insert into `product_reviews` directly. Those writes go through the functions, which run as the owner and check `auth.uid()` themselves. `razorpay_order_id` and `payment_status` are written with the service-role client. `paid` comes from the webhook only.
