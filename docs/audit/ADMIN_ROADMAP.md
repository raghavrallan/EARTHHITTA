# Admin desk roadmap

**Date:** 2026-12-09 (walk). **Status update:** 2026-12-24 on `shop-on-supabase` (Waves **3A–3G** complete; tip `5996ac9e`; Phase 3 **36/36**; release-parity ready for `v2.0.0`).
**Branch reviewed:** `shop-on-supabase`
**Scope:** product and UX of the admin desk. Catalog prices are seeded placeholders. This review does not propose price changes.

## Shipped since this walk (do not re-open as bugs)

Phase 1 ([phase-1.md](../phases/phase-1.md)) closed the walk bugs and the listed enhancements:

| Item | Shipped |
| --- | --- |
| B1–B5 (address, fulfill/cancel UI, queue+cancel, paid revenue, journal `published_at`) | [#30](https://github.com/raghavrallan/EARTHHITTA/pull/30) |
| B6–B10 (SEO rename/delete, draft/errors, role confirm, paging + id search + `product_units_sold`, sign out) | [#32](https://github.com/raghavrallan/EARTHHITTA/pull/32) |
| 2.2 / 3.1 low-stock filter + badge; 3.2 id/date search + CSV (`DESK_PAGE_SIZE` 100, `fetchAllCsvRows`, search includes `line1` / `region` / `postal_code`) | [#23](https://github.com/raghavrallan/EARTHHITTA/pull/23) |
| 3.4 review moderation (`/admin/reviews` → `delete_review`) | [#24](https://github.com/raghavrallan/EARTHHITTA/pull/24) |
| 3.13 product image upload (`product-images`, 5 MB jpeg/png/webp/avif) | [#25](https://github.com/raghavrallan/EARTHHITTA/pull/25) |
| Journal `author` + collection `headline` desk editors | [#29](https://github.com/raghavrallan/EARTHHITTA/pull/29) |

Phase 2 shipped 5/5 (not desk-roadmap bugs, but related): no anon→service-role fallback (#56), customer shipment tracking (#61), failed-payment expiry (#59), admin pack slip + print §2.1 / §3.5 (#58), SEO foundations (#62).

Phase 3 Wave **3A** shipped 5/5 into `shop-on-supabase` (see [phase-3.md](../phases/phase-3.md#wave-3a-shipped-55)):

| Item | Shipped |
| --- | --- |
| 1.16 jobs payload link + Retry + Run now | [#72](https://github.com/raghavrallan/EARTHHITTA/pull/72) (3A.1) |
| 1.11 expired filter + fulfill/cancel query preserve | [#75](https://github.com/raghavrallan/EARTHHITTA/pull/75) (3A.2) |
| 3.3 manual refund notes ledger (`order_refund_notes`) | [#73](https://github.com/raghavrallan/EARTHHITTA/pull/73) (3A.3) |
| 3.9 post-ship return confirm + stock restore (`mark_order_returned`); revenue excludes `returned_at` | [#78](https://github.com/raghavrallan/EARTHHITTA/pull/78) (3A.4) |
| 1.15 admin `error.tsx` + ops diagnostics strip + ops 5xx generic body | [#80](https://github.com/raghavrallan/EARTHHITTA/pull/80) (3A.5) |

Phase 3 Wave **3B** shipped 5/5 (transactional email outbox / Resend / cron / hooks / `/admin/email` — see [phase-3.md](../phases/phase-3.md#wave-3b-shipped-55)).

Phase 3 Wave **3C** shipped 5/5 into `shop-on-supabase` (customer self-serve; desk impact is the returns queue):

| Item | Shipped |
| --- | --- |
| Customer addresses + checkout picker (storefront /account) | [#97](https://github.com/raghavrallan/EARTHHITTA/pull/97) / [#99](https://github.com/raghavrallan/EARTHHITTA/pull/99) (3C.1–3C.2) |
| Wishlist (storefront) | [#101](https://github.com/raghavrallan/EARTHHITTA/pull/101) (3C.3) |
| Customer return-request intake + `/admin/returns` queue (complete → `mark_order_returned`) | [#103](https://github.com/raghavrallan/EARTHHITTA/pull/103) (3C.4) |
| Pay again for unpaid/failed placed orders (&lt;30m) | [#106](https://github.com/raghavrallan/EARTHHITTA/pull/106) (3C.5) |

Phase 3 Wave **3D** shipped 5/5 into `shop-on-supabase` (storefront discovery + desk engagement; see [phase-3.md](../phases/phase-3.md#wave-3d-shipped-55)):

| Item | Shipped |
| --- | --- |
| Shop collection / in-stock facets (storefront `/shop`) | [#109](https://github.com/raghavrallan/EARTHHITTA/pull/109) (3D.1) |
| Verified-buyer reviews + `/admin/reviews` order/payment context | [#111](https://github.com/raghavrallan/EARTHHITTA/pull/111) (3D.2) |
| Ritual-pairing companions on PDP (storefront) | [#113](https://github.com/raghavrallan/EARTHHITTA/pull/113) (3D.3) |
| 3.6 Newsletter desk + CSV export + signed unsubscribe | [#115](https://github.com/raghavrallan/EARTHHITTA/pull/115) (3D.4) |
| Contact inquiries + `/admin/inquiries` inbox | [#118](https://github.com/raghavrallan/EARTHHITTA/pull/118) (3D.5) |

Phase 3 Wave **3E** shipped 5/5 into `shop-on-supabase` (inventory ledger, promos, checkout guardrails; see [phase-3.md](../phases/phase-3.md#wave-3e-shipped-55)):

| Item | Shipped |
| --- | --- |
| 3.8 Immutable `stock_ledger` + `admin_adjust_product_stock` | [#121](https://github.com/raghavrallan/EARTHHITTA/pull/121) (3E.1) |
| 3.10 Bulk publish & stock adjust on `/admin/products` | [#125](https://github.com/raghavrallan/EARTHHITTA/pull/125) (3E.2) |
| 3.11 `discount_codes` in `quote_amounts` & `place_order` (₹199 floor) | [#127](https://github.com/raghavrallan/EARTHHITTA/pull/127) (3E.3) |
| Admin promo desk `/admin/promos` | [#129](https://github.com/raghavrallan/EARTHHITTA/pull/129) (3E.4) |
| Cart & checkout stock/promo UX guardrails | [#131](https://github.com/raghavrallan/EARTHHITTA/pull/131) (3E.5) |

Phase 3 Wave **3F** shipped 5/5 into `shop-on-supabase` (admin CMS, settings, customer desk, reporting; see [phase-3.md](../phases/phase-3.md#wave-3f-shipped-55)):

| Item | Shipped |
| --- | --- |
| 2.3 Settings sanctuary/footer/newsletter copy editors | [#134](https://github.com/raghavrallan/EARTHHITTA/pull/134) (3F.1) |
| 3.12 Home botanicals / craft steps / editorial CMS (`/admin/content`) | [#136](https://github.com/raghavrallan/EARTHHITTA/pull/136) (3F.2) |
| 2.4 / 3.7 Customer detail + admin-only `customer_notes` | [#138](https://github.com/raghavrallan/EARTHHITTA/pull/138) (3F.3) |
| 1.14 Asia/Kolkata IST reporting window | [#140](https://github.com/raghavrallan/EARTHHITTA/pull/140) (3F.4) |
| 1.12–1.13 Desk phone layout, a11y labels & orphan `product-images` cleanup | [#142](https://github.com/raghavrallan/EARTHHITTA/pull/142) (3F.5) |

Phase 3 Wave **3G** shipped 6/6 into `shop-on-supabase` (security / a11y / CWV / OAuth / docs parity; see [phase-3.md](../phases/phase-3.md#wave-3g-shipped-66)):

| Item | Shipped |
| --- | --- |
| Security headers, CSP, redirect & CSRF | [#145](https://github.com/raghavrallan/EARTHHITTA/pull/145) (3G.1) |
| Full RLS & `SECURITY DEFINER` audit + hardening | [#148](https://github.com/raghavrallan/EARTHHITTA/pull/148) (3G.2) |
| Storefront mobile, keyboard & a11y | [#150](https://github.com/raghavrallan/EARTHHITTA/pull/150) (3G.3) |
| CWV, brand icons/favicon, image sizing & caching | [#152](https://github.com/raghavrallan/EARTHHITTA/pull/152) (3G.4) |
| Supabase OAuth 2.1 Server consent (`/oauth/consent`) | [#154](https://github.com/raghavrallan/EARTHHITTA/pull/154) (3G.5) |
| Release-parity docs sweep | [#156](https://github.com/raghavrallan/EARTHHITTA/pull/156) (3G.6) |

**Still open from this roadmap:** none for Phase 3 desk/storefront scope. Hosted cutover (Vault / Auth / **15** Phase 3 migrations) and Phase 4+ remain outside this walk.

Security findings that are already fixed (payment check on fulfill, self-role and last-admin guards, minimum order on the settings form, image host checks, `enqueue_ops_job` limited to the service role) stay in [ADMIN_AUDIT.md](ADMIN_AUDIT.md). Sections below keep the original walk wording as the historical record.

## How this was reviewed

The desk was walked in a browser against the local Supabase stack and `next dev` on `localhost:3000`. No hosted project keys were used. Screenshots are in [admin-screens/](admin-screens/). The red **N** mark in some shots is the local Next.js dev indicator.

Routes that existed and were opened on the walk: `/admin`, `/admin/products` (new, edit, validation, slug clash, stock), `/admin/orders` (list, search, fulfill, cancel), `/admin/operations` (weights, queue shipment, jobs), `/admin/customers` (role change), `/admin/settings`, `/admin/journal`, `/admin/seo`, plus the same desk at 390px wide. At walk time there was no `/admin/orders/[id]`, no reviews screen, and no sign-out control in the desk chrome. **Today on `shop-on-supabase`:** reviews (verified-buyer context #111), sign-out, `/admin/orders/[id]` pack slip + print (#58), expired filter + query preserve (#75), refund notes (#73), return confirm (#78), ops Retry/Run now + diagnostics (#72 / #80), desk `error.tsx` (#80), `/admin/email` outbox (#93), `/admin/returns` queue (#103), `/admin/newsletter` + CSV (#115), `/admin/inquiries` (#118), formulations bulk actions (#125), `/admin/promos` (#129), settings sanctuary/footer/newsletter copy (#134), `/admin/content` CMS (#136), `/admin/customers/[id]` + notes (#138), IST reporting (#140), and desk phone/a11y + orphan media cleanup (#142) shipped.

Effort: **S** is one screen, a label, or a query filter, with no migration. **M** is a new screen or a careful change to an existing RPC. **L** is a new table, a checkout change, or new RLS.

Risk names what a fix would touch. **Read** means a `select` or a label. **Commerce** means `place_order`, `cancel_order`, `fulfill_order`, stock, or payment. **RLS** and **migration** mean a policy or a schema change.

## Bugs found on this walk

These are wrong in the running desk, separate from the enhancements below.

| # | What happened | Where | Priority |
| --- | --- | --- | --- |
| B1 | The orders list has no street, region, postal code, or email. A queued shipment still shows airway bill **None**. | `/admin/orders` | P0 |
| B2 | Every placed order offers both Fulfill and Cancel. Unpaid fulfill fails with the raw database error. A shipment row makes Cancel fail the same way. | `/admin/orders` | P0 |
| B3 | Queue shipment is on the latest 12 orders of any status. It inserts a `shipments` row before the courier is booked, and that row makes `cancel_order` refuse. | `/admin/operations` | P0 |
| B4 | Revenue, order count, average, customer spend, and units sold include unpaid and expired orders. An expired order has its stock back and still counts as revenue. | `/admin` | P0 |
| B5 | Saving a published essay sets `published_at` to now, so the public journal reorders. Observed `2026-12-06` become `2026-12-09`. The row was restored after the walk. | `/admin/journal` | P0 |
| B6 | Changing an SEO path inserts a new row and leaves the old path. There is no delete. Observed `/search` and `/search-renamed` together. The extra row was removed after the walk. | `/admin/seo` | P1 |
| B7 | A bad image host and a duplicate slug both come back as a generic sentence. The dialog closes and the typed draft is gone. | `/admin/products` | P1 |
| B8 | Make admin is one click, with no confirmation. The signed-in admin has no button on their own row. | `/admin/customers` | P1 |
| B9 | Lists load every row. PostgREST `max_rows` is 1000, so the desk can silently drop the rest. Order search does not match the order id. | desk lists | P1 |
| B10 | The desk chrome has no Sign out. | `desk-chrome.tsx` | P1 |

![Unpaid fulfill returns the database exception, and Cancel is still offered](admin-screens/20-fulfill-unpaid.png)

![Queue shipment is offered on expired, cancelled, unpaid, and fulfilled orders. The job row has no order.](admin-screens/24-queue-shipment.png)

![Cancelling an order that only has a queued shipment is refused](admin-screens/25-cancel-blocked.png)

![Revenue stays ₹612 after one of the three orders has expired and its stock has been returned](admin-screens/27-dashboard-expired.png)

The walked orders were local test checkouts (Kumkumadi Face Oil × 3, ₹204 each). One was marked paid in the local database so fulfill could succeed. One unpaid order was aged two hours and passed through `expire_stale_orders()`. Rosehip stock was set to 2 so the Low mark would show.

## 1. Flow problems to fix

### 1.1 The packer cannot see the address — P0 — M

**Where:** [`app/admin/orders/page.tsx`](../../app/admin/orders/page.tsx) (`/admin/orders`). There is no `app/admin/orders/[id]`.

**What:** The query loads `email` and never renders it. The table shows date, name, city, phone, item names, total, payment, status, and airway bill. Street, region, postal code, line prices, subtotal, shipping, tax, and Razorpay ids are absent. The account order page already shows the street (`app/account/orders/[id]/page.tsx`). On this walk the street was `14 Basil Lane` and it did not appear on the desk. Ship Block had a `shipments` row in status `queued` and the airway-bill column still said **None**.

**Why:** A small apothecary ships from this screen. City and phone are not a label.

**Effort:** M for a read-only order page. S if the missing columns are added to the existing table.

**Risk:** Read. The page must keep using the admin client and `requireAdmin()`.

**Priority:** P0.

### 1.2 Fulfill and Cancel are offered when the database will reject them — P0 — S

**Where:** [`app/admin/orders/page.tsx`](../../app/admin/orders/page.tsx), [`app/admin/actions.ts`](../../app/admin/actions.ts) (`fulfillOrderAction`, `cancelOrderAction`). Guards: `fulfill_order` in `supabase/migrations/20261210020000_admin_security_fixes.sql`, `cancel_order` in `supabase/migrations/20261209180000_checkout_hardening.sql`.

**What:** Both buttons render for every order with status `placed`, including unpaid and expired-looking rows that are still placed. Confirm copy is `Mark this order fulfilled?` and `Cancel this order and return the stock?` It does not name the customer. Walk results:

- Unpaid fulfill: `Only a paid order can be fulfilled. Payment status is unpaid.`
- Unpaid cancel: `Order cancelled.` and stock returned.
- Paid fulfill: the order became `fulfilled`.
- Cancel after Queue shipment: `This order has a shipment and cannot be cancelled. Contact support.`

The paid-order cancel message (`This order is paid and cannot be cancelled. Contact support for a refund.`) is in the RPC. The walk did not click it, because fulfill removes the buttons once the order is fulfilled.

One paid fulfill committed in the database, and the dashboard then showed **Fulfilled**, but the orders response captured immediately after the click still showed **Placed** with both buttons and no success notice. The failure and cancel notices did render. The success path needs a reload before the row can be trusted.

**Why:** The person at the desk learns the rule by failing. A confirm that does not name the order is easy to accept on the wrong row.

**Effort:** S. Hide Fulfill unless `payment_status` is `paid`. Hide Cancel when a shipment exists or payment is `paid`. Put the order name in the confirm. Map the RPC errors to a short sentence.

**Risk:** Read plus the existing RPCs. Leave the SQL guards in place.

**Priority:** P0.

### 1.3 Queue shipment blocks cancel, including for orders that were never booked — P0 — M

**Where:** [`app/admin/operations/page.tsx`](../../app/admin/operations/page.tsx), [`app/admin/operations/actions.ts`](../../app/admin/operations/actions.ts) (`queueShipment`), [`lib/ops/jobs.ts`](../../lib/ops/jobs.ts) (`enqueueShipment`).

**What:** The intro says "unpaid orders". The query is the latest 12 orders of any status, with no payment or status filter. The walk showed Queue shipment on a placed unpaid order, a fulfilled paid order, a cancelled order, and an expired order. There is no confirm. The action writes `orders.phone` with the service client, then upserts `shipments` (`status: queued`) and enqueues `book_shipment`. `cancel_order` treats any `shipments` row as final. The job list shows kind, status, attempts, and last error, and not the order. The first paint after queue said "No jobs yet" while the row already existed; a later load showed `book_shipment` / `queued`.

**Why:** One click on an unpaid order makes that order impossible to cancel from the desk, and the courier is still not booked (`bookShipment` requires a placed, paid order, a 10-digit phone, and Shiprocket settings).

**Effort:** M. Offer the button only for placed and paid orders, confirm it, and insert the shipment row when the booking succeeds, or let cancel remove a `queued` row that has no airway bill.

**Risk:** Commerce. This touches shipment writes and `cancel_order`.

**Priority:** P0.

### 1.4 Revenue counts orders that were not paid — P0 — S

**Where:** [`app/admin/page.tsx`](../../app/admin/page.tsx), [`app/admin/desk.ts`](../../app/admin/desk.ts) (`dashboardFigures`, `unitsSold`, `customerOrderStats`).

**What:** Figures keep every order whose status is not `cancelled`. That includes `unpaid`, `failed`, and `expired`. On this walk three ₹204 orders (paid fulfilled, unpaid placed, unpaid expired) showed revenue **₹612**, orders **3**, average **₹204**. The cancelled order was excluded. After expiry, "Still placed" fell from 2 to 1 and revenue stayed ₹612. The day bar and the collection bar used the same ₹612. Customer spend for the desk user was ₹612. Units sold uses the same "not cancelled" rule, so an expired order still counts as sold after its stock is restored.

The cards say "Excludes cancelled". The previous-period comparison is omitted when that window has zero orders (`showComparison = earlierRows.length > 0`), so a quiet month has no baseline at all.

**Why:** The owner will treat reserved and abandoned checkouts as sales. Expiry already returned the stock.

**Effort:** S. Count `payment_status = paid` and status not `cancelled` for money. Keep a separate "awaiting payment" count.

**Risk:** Read. The definitions should match `docs/OPERATIONS.md`.

**Priority:** P0.

### 1.5 Saving an essay moves it to the top of the journal — P0 — S

**Where:** [`app/admin/actions.ts`](../../app/admin/actions.ts) `saveJournal` (sets `published_at` to `new Date()` whenever `published` is true). Public lists order by `published_at` (`lib/queries/content.ts`, `lib/queries/home.ts`).

**What:** Saving "The Art of Slow Evening Tea" moved `published_at` from `2026-12-06 21:44:45+00` to `2026-12-09 22:10:22+00`. The desk table does not show the date, so the change is invisible there. The walk restored the original timestamp.

**Why:** A typo fix republishes the essay as if it were new.

**Effort:** S. Set `published_at` only when the essay goes from draft to published.

**Risk:** Content only.

**Priority:** P0.

### 1.6 An edited SEO path leaves the old path in place — P1 — S

**Where:** [`app/admin/actions.ts`](../../app/admin/actions.ts) `saveSeo`, [`app/admin/seo/page.tsx`](../../app/admin/seo/page.tsx).

**What:** Save upserts on the submitted path. The editor's original path is not the conflict key, so renaming `/search` to `/search-renamed` kept both rows. There is no delete. The walk deleted the extra row afterwards. The editor's three fields use placeholders and have no `<label>` (the walk counted 0 labels).

**Why:** The shop keeps serving the stale title on the old path, and the desk cannot remove it.

**Effort:** S. Update by the original path, and add a delete that confirms.

**Risk:** Content. `seo_entries` is already admin-writable under RLS.

**Priority:** P1.

### 1.7 Failed formulation saves hide the reason and drop the draft — P1 — S

**Where:** [`app/admin/actions.ts`](../../app/admin/actions.ts) `saveProduct` and `saveJournal`. Schema messages in [`lib/validation.ts`](../../lib/validation.ts).

**What:** Any Zod failure becomes `Check the formulation fields.` (essays: `Check the essay fields.`). Any database error becomes `The formulation could not be saved. The slug may already exist.` The walk saw both sentences: an `https://example.com` image, then a slug that already belonged to Kumkumadi. The image rule is HTTPS plus `lh3.googleusercontent.com` or the host of `NEXT_PUBLIC_SUPABASE_URL`. The error string still names only the Google host. `notice()` redirects to the bare list, the dialog is closed, and the typed values are gone. Archive (`setProductListed`) has no confirm. Delete does.

**Why:** The person fixing a batch cannot tell a bad image host from a short description, and they have to type the form again. The security audit left the slug sentence as "adequate". On this walk that sentence is also what every other database failure says.

**Effort:** S. Return the first Zod message. Map unique-violation on `slug` to the slug sentence and leave other database errors as a generic save failure. Reopen the dialog with the submitted values. Confirm archive.

**Risk:** None for the copy. Keep the host allow-list.

**Priority:** P1.

### 1.8 Admin role is one click — P1 — S

**Where:** [`app/admin/customers/page.tsx`](../../app/admin/customers/page.tsx), `setRole` in [`app/admin/actions.ts`](../../app/admin/actions.ts), `set_customer_role` in `supabase/migrations/20261210030000_admin_audit_complete.sql`.

**What:** The button says Make admin or Make customer and submits immediately. The walk promoted a customer and saw `Role updated.` with no confirm dialog, then demoted them back. The signed-in admin's own row has no button (`roleChangeAllowed`). The RPC also blocks removing the last admin.

**Why:** Admin can change catalog, orders, and other people's roles. The SQL guard is the right backstop. The desk should still ask.

**Effort:** S. Use the existing confirm component and name the person.

**Risk:** Low. Do not weaken the RPC.

**Priority:** P1.

### 1.9 Lists stop at 1000 rows and search cannot find an order id — P1 — M

**Where:** [`supabase/config.jsonc`](../../supabase/config.jsonc) `api.max_rows` is 1000. [`app/admin/products/page.tsx`](../../app/admin/products/page.tsx) loads every product, every `order_items` row, and every order to compute units sold. [`app/admin/orders/page.tsx`](../../app/admin/orders/page.tsx) loads every order (optionally by status), every line, and every shipment. [`app/admin/customers/page.tsx`](../../app/admin/customers/page.tsx) loads every profile and every order. [`app/admin/page.tsx`](../../app/admin/page.tsx) loads every order in the date window, then every line for those orders. Search is `matchesQuery` in memory after the fetch (`app/admin/desk.ts`). Order search fields are name, email, city, phone, and item name (`qFields`). The id is not one of them.

**What:** Past 1000 rows PostgREST returns a short page and no error. Units sold, spend, and the dashboard bars are then wrong. The orders search box cannot look up the id printed on the customer's order page.

**Why:** The shop is small today (6 formulations). The failure shows up as missing orders, not as an error.

**Effort:** M. Page the lists, filter `q` in the query, and add the order id to the search. Aggregate units sold in SQL.

**Risk:** Read. A bad filter can hide orders, so the empty state must say that a filter is on.

**Priority:** P1.

### 1.10 The desk has no sign out — P1 — S

**Where:** [`app/admin/desk-chrome.tsx`](../../app/admin/desk-chrome.tsx). Sign out exists on the shop account menu (`app/auth/actions.ts`).

**What:** The walk counted 0 sign-out links and 0 sign-out buttons on the desk. The header shows the name and email only. Search is disabled on Dashboard and Delivery, with placeholder `Open a list to search`.

**Why:** A shared counter keeps the admin session until the cookie dies.

**Effort:** S. Add the existing sign-out action to the desk header.

**Risk:** Auth session only.

**Priority:** P1.

### 1.11 Actions throw away the filter, and Expired is not a filter — P1 — S — **Shipped** ([#75](https://github.com/raghavrallan/EARTHHITTA/pull/75) / 3A.2)

**Where:** `notice()` in [`app/admin/actions.ts`](../../app/admin/actions.ts) redirects to the bare path. `orderStatusParam` in [`app/admin/desk.ts`](../../app/admin/desk.ts) allows `placed`, `fulfilled`, and `cancelled`.

**What:** After fulfill, cancel, save, or a role change, `q`, `status`, and `edit` are dropped. A failed product or essay save also lands on the list, so the draft is gone (see 1.7). The status menu on the walk was All, Placed, Fulfilled, Cancelled. Expired orders still appear in the table ([shot 28](admin-screens/28-orders-with-expired.png)) and cannot be isolated. The nav badge (`app/admin/layout.tsx`) counts every `placed` order, while the dashboard card "Still placed" counts only the selected dates. Those two numbers disagree on purpose and the UI does not say so.

**Why:** Filtering to placed orders and then fulfilling one dumps the operator back on the full list.

**Effort:** S. Keep the current query on the redirect. Add `expired` to the status allow-list. Label the badge "placed, any date".

**Risk:** None.

**Priority:** P1.

### 1.12 Phone layout hides the actions — P1 — S — **Shipped (Phase 3 PR 3F.5)**

**Where:** [`app/admin/desk-chrome.tsx`](../../app/admin/desk-chrome.tsx), [`app/admin/desk-ui.tsx`](../../app/admin/desk-ui.tsx). Orders table is `min-w-[64rem]`.

**What:** At 390×844 the horizontal nav clips to "Formulati" and the rest of the destinations (Delivery, Journal, Search, Settings, Shop) sit off-screen with no scroll hint. The formulations table measured 832px inside a 356px scroller, so price, stock, the Low mark, and Edit are off-screen until a sideways scroll. Orders show date, name, city, and phone; Fulfill and Cancel are off-screen. Dashboard cards stack and remain usable ([shot 31](admin-screens/31-mobile-dashboard.png), [shot 32](admin-screens/32-mobile-orders.png), [shot 33](admin-screens/33-mobile-products.png)).

**Why:** A packing day happens on a phone. The action is the part that is missing.

**Effort:** S for a wrapping nav and a stacked order row. M if every table becomes a card list.

**Risk:** None.

**Priority:** P1.

**Shipped:** Wrapping mobile desk nav; stacked order / formulation / delivery cards on phone width so Fulfill, Cancel, and Edit stay visible without horizontal clip. Orphan `product-images` cleanup panel on `/admin/operations`.

### 1.13 Several controls have no unique name — P1 — S — **Shipped (Phase 3 PR 3F.5)**

**Where:** Journal editor ([shot 13](admin-screens/13-journal-editor.png)): 9 inputs or textareas with a placeholder and no label, and one real label (Published). SEO editor ([shot 16](admin-screens/16-seo-editor.png)): 3 unlabeled fields. Delivery queue: every phone box has `aria-label="Phone for this delivery"`. Every product row has an Edit button with the same accessible name. Each formulation dialog is in the DOM even while closed (`components/admin/formulation-dialog.tsx`).

**What:** A screen reader hears "Edit" six times and "Phone for this delivery" once per queued order, with no product or customer attached. Placeholders disappear while typing.

**Why:** The desk is operated as a form. The Low mark is already text, and the metric cards are a real `dl`, so the pattern to copy exists in `desk-ui.tsx`.

**Effort:** S. Associate labels, and include the row name in the button's accessible name.

**Risk:** None.

**Priority:** P1.

**Shipped (desk lists in scope for 3F.5):** Formulation Edit/Archive/Delete, order Fulfill/Cancel, and delivery phone/queue controls include the product name or order id in `aria-label`. Journal/SEO unlabeled fields remain for later storefront/a11y wave work where noted.

### 1.14 The reporting window is UTC — P2 — S — **Shipped (Phase 3 PR 3F.4)**

**Where:** `dashboardRange` and `windowBounds` in [`app/admin/desk.ts`](../../app/admin/desk.ts). Both use `toISOString()` and a `Z` suffix. The store is INR, and shipping is India (`docs/OPERATIONS.md`).

**What:** The walk ran on a UTC clock, so the default range was 2026-11-10 through 2026-12-09 and matched the civil day. An order placed at 01:00 IST is still the previous UTC date, and "today" follows the server clock.

**Why:** A morning order in India lands on yesterday's bar.

**Effort:** S. Bound the range in `Asia/Kolkata`.

**Risk:** Read. Historical totals for the same dates will move by a few hours once, which should be noted in the changelog when it ships.

**Priority:** P2.

**Shipped:** Phase 3 PR 3F.4 — `dashboardRange` / `windowBounds` / `ordersDateIsoBounds` and dashboard daily bars use Asia/Kolkata (`UTC+5:30`); From/To labeled `(IST)`. One-time historical bar shift noted in [CHANGELOG.md](CHANGELOG.md).

### 1.15 A thrown desk error uses the shop error page — P2 — S — **Shipped** ([#80](https://github.com/raghavrallan/EARTHHITTA/pull/80) / 3A.5)

**Where:** `app/error.tsx`. There is no `app/admin/error.tsx`. Failed Supabase reads `throw new Error(failure.message)` from the page.

**What:** A down database or a failed select renders the storefront "quiet moment" copy. RPC failures that are caught already show the Postgres sentence in the notice (1.2).

**Why:** The operator cannot tell a bug from an empty shop.

**Effort:** S. An admin error boundary that names the section and offers a reload.

**Risk:** None.

**Priority:** P2.

### 1.16 The jobs list cannot be acted on — P1 — S — **Shipped** ([#72](https://github.com/raghavrallan/EARTHHITTA/pull/72) / 3A.1; diagnostics strip [#80](https://github.com/raghavrallan/EARTHHITTA/pull/80) / 3A.5)

**Where:** [`app/admin/operations/page.tsx`](../../app/admin/operations/page.tsx). The runner is `runOpsJobs` in [`lib/ops/jobs.ts`](../../lib/ops/jobs.ts).

**What:** The desk shows the last 12 jobs: kind, status, attempts, last error. There is no order link, no retry, and no "run now". A failed `book_shipment` stays in that table until it ages out of the 12.

**Why:** The queue is how a paid order becomes a courier booking. A failed job with no order id is a dead end.

**Effort:** S for a link and a retry that re-enqueues. M if the desk also runs the worker.

**Risk:** Commerce if retry calls `enqueueShipment` again. A link alone is read-only.

**Priority:** P1.

## 2. Enhancements to existing screens

These improve screens that already work. The flow fixes above come first.

### 2.1 Order page with the pack slip — P1 — M

**Where:** new `app/admin/orders/[id]/page.tsx`, linked from the orders table and from the dashboard "Recent orders" name.

**What:** Show the address block the account page already shows, each line with quantity and unit price, subtotal, delivery, tax, total, payment status, Razorpay ids, shipment status, airway bill, and the legal next action from 1.2. Recent orders currently link to `/admin/orders?q=` plus the full name ([`app/admin/page.tsx`](../../app/admin/page.tsx)), which matches every order that shares the name.

**Why:** One order should open in one place. The list can stay a queue.

**Effort:** M.

**Risk:** Read.

**Priority:** P1.

### 2.2 Low stock should open the short list — P2 — S

**Where:** the Low stock list on [`app/admin/page.tsx`](../../app/admin/page.tsx) links to `/admin/products` with no query. The threshold and the Low mark already exist (`store_settings.low_stock_threshold`, `LowMark` in `desk-ui.tsx`). Settings edits the threshold. The walk set rosehip to 2 against a threshold of 8 and the mark showed on formulations and on delivery.

**What:** Link to `/admin/products?q=` is the wrong tool, because search is name and slug. Add `?stock=low` that uses `atOrUnderStock`.

**Why:** The dashboard already found the bottle. The next click should show that bottle, not all six.

**Effort:** S.

**Risk:** Read.

**Priority:** P2.

### 2.3 Settings can edit the copy the shop already stores — P2 — S — **Shipped** (3F.1 / `dev/p3-3f1-settings-copy`)

**Where:** [`app/admin/settings/page.tsx`](../../app/admin/settings/page.tsx). The form writes announcement, free-shipping threshold, shipping, minimum order, tax basis points, low-stock threshold, and sanctuary / newsletter / footer copy (`sanctuary_*`, `newsletter_*`, `footer_*` including origin label/origin). Currency is displayed and correctly omitted from the update. Storefront readers stay `lib/queries/frame.ts` and `lib/queries/home.ts`.

**What:** Those text fields are on the same form. Currency stays read-only. The tax field still says basis points. Announcement keeps the `{{minimum_order}}` token hint.

**Why:** Changing the footer or the newsletter intro no longer needs a database edit.

**Effort:** S.

**Risk:** Content. Do not write `currency` from this form.

**Priority:** P2.

### 2.4 Customers need a way into that person's orders — P2 — S — **Shipped** (Phase 3F.3)

**Where:** [`app/admin/customers/page.tsx`](../../app/admin/customers/page.tsx), [`app/admin/customers/[id]/page.tsx`](../../app/admin/customers/[id]/page.tsx).

**What (shipped):** Name links to `/admin/customers/[id]`. Detail page deep-links to `/admin/orders?q=<email>` and lists recent orders. Paid spend on the customers desk uses `isPaidRevenueOrder` (paid, non-cancelled, non-returned).

**Why:** Answering "what did this person buy?" meant retyping their name into Orders.

**Risk:** Read.

### 2.5 Formulations: preview the image and say which host is allowed — P2 — S

**Where:** [`components/admin/formulation-dialog.tsx`](../../components/admin/formulation-dialog.tsx), [`lib/validation.ts`](../../lib/validation.ts).

**What:** The image is a URL paste. The dialog does not show the current image. The rejection copy names only `lh3.googleusercontent.com` even though the Supabase storage host is also allowed. `next/image` remote patterns are HTTPS-only, so a local `http` storage URL would not render on the shop even if it were saved.

**Why:** A wrong URL is how a product tile breaks, and the message does not say what to paste.

**Effort:** S for the hint and a preview. Upload is a separate feature (3.6).

**Risk:** None. Do not widen the host list.

**Priority:** P2.

### 2.6 Journal and SEO tables should show the date and the path that will be saved — P2 — S

**Where:** [`app/admin/journal/page.tsx`](../../app/admin/journal/page.tsx), [`app/admin/seo/page.tsx`](../../app/admin/seo/page.tsx).

**What:** The journal table is title and published, with no date, so 1.5 is invisible. The SEO table is path, title, and description. After 1.6, show the path being replaced when the field changes.

**Why:** The operator can see the effect before they save.

**Effort:** S, together with the labels in 1.13.

**Risk:** None.

**Priority:** P2.

### 2.7 Delivery weights and the queue should share one status vocabulary — P2 — S

**Where:** [`app/admin/operations/page.tsx`](../../app/admin/operations/page.tsx).

**What:** Order status on this page is the raw value (`placed`, `expired`). The orders page title-cases it. The queue is capped at 12 with no search, and the header search is disabled. Weights save per row and that part worked as a form; this walk did not change a weight.

**Why:** The same order reads as two different statuses on two screens.

**Effort:** S.

**Risk:** None.

**Priority:** P2.

## 3. New features that fit this store

Included only where the schema or the desk already has a place to hang the work. Each note says what already exists.

### 3.1 A low-stock spot that stays visible — P1 — S

**Exists:** threshold in settings, a count and a named list on the dashboard, a Low mark on formulations and delivery.

**Missing:** anything that survives leaving the dashboard. There is no mailer in the repo, so an email alert would be a new system.

**What:** A badge on Formulations when `atOrUnderStock` is non-empty, and the filtered link from 2.2.

**Why:** Rosehip at 2 units is easy to miss once the operator is on Orders.

**Effort:** S.

**Risk:** Read.

**Priority:** P1.

### 3.2 Find an order by id, and export the current list — P1 — M

**Exists:** search on name, email, city, phone, and item name, plus a status filter for three of the four statuses.

**Missing:** id search (1.9), date filter on the orders page (the dashboard has dates), and any export.

**What:** Add the id to the query. A CSV of the rows currently on screen (the same columns as the pack list in 2.1) covers the accountant without a new table.

**Why:** Support mail quotes the short id from the account page. The books need a file.

**Effort:** M.

**Risk:** Read.

**Priority:** P1.

### 3.3 A manual refund note on the order — P1 — M — **Shipped** ([#73](https://github.com/raghavrallan/EARTHHITTA/pull/73) / 3A.3)

**Exists:** paid orders cannot be cancelled. The RPC says to contact support for a refund. The Razorpay webhook rejects a payment on an expired order and tells the operator a manual refund is required (`app/api/razorpay/webhook/route.ts`, `docs/OPERATIONS.md`). There is no refund table and no Razorpay refund call.

**What:** On the order page, record amount, date, and a note, stored on the order or in a small `order_notes` table. Do not call Razorpay from the desk until a refund API exists.

**Why:** The webhook already creates cases a person has to remember. Today that memory is the Postgres error text.

**Effort:** M. L if it becomes a real Razorpay refund.

**Risk:** Migration if a new column or table is added. Leave `cancel_order` refusing paid orders.

**Priority:** P1.

### 3.4 Hide or remove a review from the desk — P1 — S

**Exists:** customers can review after a purchase that is not cancelled. `list_reviews` feeds the product page and the home reflections. `delete_review` allows the author or an admin (`supabase/migrations/20261206180000_earthhitta.sql`). Admins can select every review under RLS. There is no desk screen.

**What:** A list of recent reviews with the product, the rating, and a delete that uses `delete_review` and confirms.

**Why:** A review on the home page is public, and the only removal path is SQL.

**Effort:** S. The RPC already exists.

**Risk:** Low. Call the existing RPC. Do not add a direct delete that skips it.

**Priority:** P1.

### 3.5 Printable invoice from the order page — P2 — S

**Exists:** the account order page already lays out lines, delivery, tax, and total. The desk has no print view and no PDF library.

**What:** A print stylesheet on the order page from 2.1, using the same figures. Skip a PDF dependency.

**Why:** Some buyers and the courier desk want a page they can print or save.

**Effort:** S once the order page exists.

**Risk:** Read.

**Priority:** P2.

### 3.6 Newsletter list, without a new marketing tool — P2 — S

**Exists:** `newsletter_subscribers` is admin-readable. The dashboard shows how many joined in the selected dates and nothing else.

**What:** A page that lists email and joined date, with the same CSV approach as 3.2.

**Why:** The footer form collects addresses the desk cannot see.

**Effort:** S.

**Risk:** Read. The list is personal data. Keep it behind `requireAdmin()`.

**Priority:** P2.

### 3.7 Customer note — P2 — M — **Shipped** (Phase 3F.3)

**Exists (shipped):** Separate `customer_notes` table (`20261225010000_customer_notes.sql`) with admin-only RLS via `is_admin()`. Desk timeline + add/delete on `/admin/customers/[id]`. Never a column on `profiles` (self-select). `set_customer_role` unchanged.

**Why:** "Allergic to sesame" and "call before delivery" needed somewhere admin-only to live.

**Risk:** Migration and RLS. Notes stay off `profiles`.

### 3.8 Stock history — P2 — L — **Shipped** ([#121](https://github.com/raghavrallan/EARTHHITTA/pull/121) / 3E.1)

**Exists:** stock is a single integer, overwritten by the formulation dialog, by `place_order`, by `cancel_order`, and by `expire_stale_orders`. There is no ledger.

**What:** An append-only table written from those four paths: product, delta, reason, actor, order id.

**Why:** When a count looks wrong, the desk cannot say whether a cancel, an expiry, or a hand edit did it.

**Effort:** L.

**Risk:** Commerce and a migration. A missed write on `place_order` is worse than no ledger. Ship it with the stock functions, not as a trigger that can fail a checkout.

**Priority:** P2.

### 3.9 Returns, using the shipment status that already exists — P2 — M — **Shipped** ([#78](https://github.com/raghavrallan/EARTHHITTA/pull/78) / 3A.4)

**Exists:** `shipments.status` allows `returned`. Nothing in the desk sets it. Cancel is refused once any shipment row exists.

**What:** On a booked order, an action that sets the shipment to `returned` and restores stock through the same path as cancel, with a confirm.

**Why:** A courier return currently needs SQL.

**Effort:** M.

**Risk:** Commerce. Stock must move once. Reuse the cancel restore or a shared function so the two paths cannot drift.

**Priority:** P2.

### 3.10 Bulk edit of published and stock — P2 — M — **Shipped** ([#125](https://github.com/raghavrallan/EARTHHITTA/pull/125) / 3E.2)

**Exists:** one dialog per formulation, plus a weight field per row on Delivery. Archive is per row and has no confirm (1.7).

**What:** Select rows to archive, or to set stock to a typed value, with a confirm that lists the names.

**Why:** Seasonal archive is six separate dialogs today and will be more later.

**Effort:** M.

**Risk:** Commerce, because stock is the live quantity. A bulk stock edit needs the same validation as the dialog and should write the ledger from 3.8 if that exists.

**Priority:** P2.

### 3.11 Discount codes — P2 — L — **Shipped** ([#127](https://github.com/raghavrallan/EARTHHITTA/pull/127) / 3E.3; desk [#129](https://github.com/raghavrallan/EARTHHITTA/pull/129) / 3E.4; UX [#131](https://github.com/raghavrallan/EARTHHITTA/pull/131) / 3E.5)

**Exists:** nothing. Checkout totals come from `place_order` and `store_settings` (shipping, tax, minimum). No coupon table.

**What:** A code with a fixed rupee amount or a percent, a minimum, and an expiry, applied inside `place_order` so the stored total is the charged total.

**Why:** A launch or a festival is the usual ask for a shop this size.

**Effort:** L.

**Risk:** Commerce, migration, and RLS. A code that is applied only in the browser will disagree with the Razorpay charge. Do this only together with the order total, and do not change the seeded catalog prices as part of it.

**Priority:** P2.

### 3.12 Editors for the home content the database already has — P2 — M — **shipped (Phase 3 PR 3F.2)**

**Exists:** admin write policies on `collections`, `botanicals`, `craft_steps`, and `editorial_pages`. The shop renders them. Collections already have `/admin/collections`. Botanicals, craft steps, and editorial pages now have `/admin/content` (tabs + CRUD) behind `requireAdmin()` with `lib/content-cms.ts` validation; anon stays read-only.

**What:** The same dialog pattern as formulations, for those four tables.

**Why:** Changing a collection name or a craft step is SQL today, while the policy already allows the desk to do it.

**Effort:** M.

**Risk:** Content. Follow the journal save rules, including 1.5 if any of those tables has a published timestamp.

**Priority:** P2.

### 3.13 Image upload into the existing storage bucket — P2 — M

**Exists:** URL paste with an allow-list. Storage is configured for the project. The public client already refuses to cache those reads.

**What:** An upload that writes to the project bucket and fills the image URL with the resulting HTTPS address.

**Why:** Pasting a Google image URL is how the seed data was built. It is a poor way to add next month's oil.

**Effort:** M.

**Risk:** Storage policies. The URL must still pass `validateImageUrl`.

**Priority:** P2.

## Screenshot index

| File | Screen |
| --- | --- |
| [01-dashboard.png](admin-screens/01-dashboard.png) | Dashboard before any orders. Search disabled. Range 11 Nov–9 Dec 2026. |
| [02-products.png](admin-screens/02-products.png) | Formulations list. |
| [03-product-edit.png](admin-screens/03-product-edit.png) | Edit Kumkumadi. |
| [04-product-new.png](admin-screens/04-product-new.png) | New formulation dialog. |
| [05-product-validation.png](admin-screens/05-product-validation.png) | `Check the formulation fields.` The dialog has closed. |
| [06-product-slug-conflict.png](admin-screens/06-product-slug-conflict.png) | Duplicate slug reported as "the slug may already exist." |
| [07-products-low-stock.png](admin-screens/07-products-low-stock.png) | Rosehip stock 2 with the Low mark. |
| [08-orders-empty.png](admin-screens/08-orders-empty.png) | Orders before the test checkouts. Status filter has no Expired. |
| [09-customers.png](admin-screens/09-customers.png) | Customers. The signed-in admin has no role button. |
| [10-settings.png](admin-screens/10-settings.png) | Settings. Currency is shown and not a field. |
| [11-settings-saved.png](admin-screens/11-settings-saved.png) | `Settings saved.` |
| [12-journal.png](admin-screens/12-journal.png) | Journal list. No dates. |
| [13-journal-editor.png](admin-screens/13-journal-editor.png) | New essay. Placeholders, one label. |
| [14-journal-saved.png](admin-screens/14-journal-saved.png) | `Essay saved.` This save rewrote `published_at`. |
| [15-seo.png](admin-screens/15-seo.png) | Search entries. |
| [16-seo-editor.png](admin-screens/16-seo-editor.png) | SEO editor. No labels. |
| [17-seo-path-duplicated.png](admin-screens/17-seo-path-duplicated.png) | `/search` and `/search-renamed` both present. |
| [18-operations.png](admin-screens/18-operations.png) | Delivery before orders. Intro mentions unpaid orders. |
| [19-orders.png](admin-screens/19-orders.png) | Four placed orders. No street, no email column. |
| [20-fulfill-unpaid.png](admin-screens/20-fulfill-unpaid.png) | Unpaid fulfill error. Both buttons still shown. |
| [21-cancel.png](admin-screens/21-cancel.png) | `Order cancelled.` |
| [22-fulfill-paid.png](admin-screens/22-fulfill-paid.png) | Paid order after fulfill, status Fulfilled, buttons gone. |
| [23-orders-search.png](admin-screens/23-orders-search.png) | Search `Ship`. |
| [24-queue-shipment.png](admin-screens/24-queue-shipment.png) | Queue on every recent order, and a job with no order id. |
| [25-cancel-blocked.png](admin-screens/25-cancel-blocked.png) | Cancel refused because a shipment row exists. Airway bill still None. |
| [26-dashboard-with-orders.png](admin-screens/26-dashboard-with-orders.png) | Revenue ₹612 including unpaid. Still placed 2. |
| [27-dashboard-expired.png](admin-screens/27-dashboard-expired.png) | Same ₹612 after one order expired. Still placed 1. |
| [28-orders-with-expired.png](admin-screens/28-orders-with-expired.png) | Expired is a status in the table and not in the filter. |
| [29-role-promoted.png](admin-screens/29-role-promoted.png) | Role updated with no confirm. The walk demoted this account again. |
| [30-products-search.png](admin-screens/30-products-search.png) | Formulations search `rosehip`. |
| [31-mobile-dashboard.png](admin-screens/31-mobile-dashboard.png) | Dashboard at 390px. Nav is clipped. |
| [32-mobile-orders.png](admin-screens/32-mobile-orders.png) | Orders at 390px. Actions are off the first screen. |
| [33-mobile-products.png](admin-screens/33-mobile-products.png) | Formulations at 390px. Price, stock, and Edit are off-screen. |
