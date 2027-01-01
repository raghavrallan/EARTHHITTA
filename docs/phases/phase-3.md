# Phase 3 — Major release (ops, email, accounts, discovery, ledger, CMS, readiness)

**Status:** Approved (owner sign-off 2026-12-24) for all thirty-six PRs across seven waves. Spec (docs only). Dev builds each PR against this document. The auditor reviews each PR against it. The test monitor turns the expected-behavior lists into tests. Auditor approval of the spec text is separate from this owner sign-off.

**Wave progress:** **3A–3G complete (36/36)** — merged into `shop-on-supabase` through tip `5996ac9e` (2026-12-24; Wave **3G** feature PRs through `5996ac9e`; **3G.6** docs PR [#156](https://github.com/raghavrallan/EARTHHITTA/pull/156)). Phase 3 is **release-parity ready** for `v2.0.0` cutover (hosted migrations + owner yes still required). See [Wave 3A shipped](#wave-3a-shipped-55), [Wave 3B shipped](#wave-3b-shipped-55), [Wave 3C shipped](#wave-3c-shipped-55), [Wave 3D shipped](#wave-3d-shipped-55), [Wave 3E shipped](#wave-3e-shipped-55), [Wave 3F shipped](#wave-3f-shipped-55), and [Wave 3G shipped](#wave-3g-shipped-66).

**Base branch:** `shop-on-supabase`

**Release alignment:** Targets `release/v2.0.0` under devops Scheme A (`v1.0.0` live on `main` at `9f0cc1ca` → `v1.1.0` Phase 2 finish + Stitch PRs → `v2.0.0` Phase 3). The owner may optionally relabel Phase 3 as `v3.0.0`. Release-tagging and branch workflow live in [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md) and [OPERATIONS.md](../OPERATIONS.md)—this phase doc does not redefine them.

**Source of scope:** Deferred Phase 2 / [ADMIN_ROADMAP.md](../audit/ADMIN_ROADMAP.md) items (jobs retry 1.16, expired filter + filter retention 1.11, refund notes 3.3, returns 3.9, transactional email, customer addresses/wishlist/pay-again, shop facets, reviews tighten, newsletter desk, inquiries, stock ledger 3.8, bulk catalog 3.10, discount codes 3.11, settings/CMS editors 2.3 / 3.12, customer detail + notes 2.4 / 3.7, Asia/Kolkata window 1.14, desk phone/a11y 1.12–1.13, security headers, RLS audit, CWV, FEATURE_MAP parity). Current behavior was confirmed against `app/admin/**`, `app/account/**`, `app/api/**`, `lib/**`, `components/storefront/**`, and `supabase/migrations/**` on `shop-on-supabase`.

**Owner ask:** Docs writes `phase-3.md`. Owner signed off 2026-12-24 for all thirty-six PRs, the [Owner decisions](#owner-decisions), and the wave gating below. Each Dev PR branches off `shop-on-supabase` as `dev/p3-<wave><n>-...` (example: `dev/p3-3a1-ops-jobs-retry`).

**Prerequisite:** Phase 2 PR4 ([#58](https://github.com/raghavrallan/EARTHHITTA/pull/58) — `/admin/orders/[id]` pack slip) must land before **3A.1**, **3A.3**, and **3A.4** start (those PRs extend the order-detail page that #58 introduces).

---

## Scope

Phase 3 is exactly **thirty-six** PRs into `shop-on-supabase`, shipped in **seven waves** (`3A`–`3G`; waves `3A`–`3F` five PRs each, wave `3G` six PRs) so Dev, auditor, and test monitor work in wave batches:

| Wave | Focus | PRs |
| --- | --- | --- |
| **3A** | Ops resilience, jobs, post-ship returns | 3A.1–3A.5 |
| **3B** | Transactional email pipeline | 3B.1–3B.5 |
| **3C** | Customer accounts, addresses, self-serve | 3C.1–3C.5 |
| **3D** | Storefront discovery, search, engagement | 3D.1–3D.5 |
| **3E** | Inventory ledger, promotions, checkout guardrails | 3E.1–3E.5 |
| **3F** | Admin CMS, settings, customer desk, reporting | 3F.1–3F.5 |
| **3G** | Security, performance, a11y, release readiness | 3G.1–3G.6 |

| PR | Branch prefix | Priority | Title |
| --- | --- | --- | --- |
| 3A.1 | `dev/p3-3a1-ops-jobs-retry` | P0 | Ops jobs payload link, retry failed, run-now |
| 3A.2 | `dev/p3-3a2-orders-expired-filter` | P0 | `/admin/orders` expired filter + preserve query on actions |
| 3A.3 | `dev/p3-3a3-refund-notes` | P0 | Manual refund notes ledger on `/admin/orders/[id]` |
| 3A.4 | `dev/p3-3a4-mark-order-returned` | P0 | Post-ship `mark_order_returned` + idempotent stock restore |
| 3A.5 | `dev/p3-3a5-admin-error-diagnostics` | P1 | Admin `error.tsx` + webhook/ops diagnostics strip |
| 3B.1 | `dev/p3-3b1-email-outbox-schema` | P0 | `email_outbox` schema, RLS & idempotent enqueue |
| 3B.2 | `dev/p3-3b2-resend-provider` | P0 | Email provider adapter (Resend) + dry-run mode |
| 3B.3 | `dev/p3-3b3-email-cron` | P0 | `pg_cron` outbox runner + retries |
| 3B.4 | `dev/p3-3b4-payment-email-hooks` | P1 | Order confirmation, payment-failed & expired email hooks |
| 3B.5 | `dev/p3-3b5-ship-cancel-return-email` | P1 | Shipping/AWB, cancel & return hooks + admin outbox view |
| 3C.1 | `dev/p3-3c1-customer-addresses` | P1 | `customer_addresses` table, RLS & `/account` CRUD |
| 3C.2 | `dev/p3-3c2-checkout-address-picker` | P1 | Checkout saved-address picker |
| 3C.3 | `dev/p3-3c3-wishlist` | P2 | Wishlist / saved items |
| 3C.4 | `dev/p3-3c4-return-requests` | P1 | Customer return-request intake + admin queue |
| 3C.5 | `dev/p3-3c5-pay-again` | P0 | “Pay again” for unpaid/failed `placed` orders before 30-min expiry |
| 3D.1 | `dev/p3-3d1-shop-facets` | P1 | `/shop` collection facet, in-stock filter & pagination polish |
| 3D.2 | `dev/p3-3d2-verified-reviews` | P1 | Verified-buyer review tightening + moderation polish |
| 3D.3 | `dev/p3-3d3-ritual-companions` | P2 | Ritual-pairing recommendations on PDP |
| 3D.4 | `dev/p3-3d4-newsletter-admin` | P1 | Newsletter admin list, CSV export & unsubscribe |
| 3D.5 | `dev/p3-3d5-inquiries` | P2 | Contact / apothecary inquiry form + rate limit + admin inbox |
| 3E.1 | `dev/p3-3e1-stock-ledger` | P0 | Immutable `stock_ledger` wired into all stock movers |
| 3E.2 | `dev/p3-3e2-bulk-catalog` | P1 | Bulk publish & stock adjust on `/admin/products` |
| 3E.3 | `dev/p3-3e3-discount-codes` | P0 | `discount_codes` in `quote_amounts` & `place_order` (respect ₹199 min) |
| 3E.4 | `dev/p3-3e4-promo-desk` | P1 | Admin promo CRUD + usage limits |
| 3E.5 | `dev/p3-3e5-checkout-promo-ux` | P1 | Cart & checkout stock/promo UX guardrails |
| 3F.1 | `dev/p3-3f1-settings-copy` | P1 | `store_settings` sanctuary/footer/newsletter copy editors |
| 3F.2 | `dev/p3-3f2-home-cms` | P1 | Home botanicals, craft steps & editorial CMS editors |
| 3F.3 | `dev/p3-3f3-customer-detail` | P1 | Customer detail page, orders deep-link & admin-only notes |
| 3F.4 | `dev/p3-3f4-ist-reporting` | P2 | `Asia/Kolkata` IST reporting window |
| 3F.5 | `dev/p3-3f5-desk-phone-a11y` | P1 | Desk phone layout, a11y labels & orphan `product-images` cleanup |
| 3G.1 | `dev/p3-3g1-security-headers` | P0 | Security headers, CSP, redirect & CSRF audit |
| 3G.2 | `dev/p3-3g2-rls-audit` | P0 | Full RLS & `SECURITY DEFINER` audit + negative DB tests |
| 3G.3 | `dev/p3-3g3-storefront-a11y` | P1 | Storefront mobile, keyboard & a11y audit |
| 3G.4 | `dev/p3-3g4-cwv-caching` | P1 | Core Web Vitals, brand icons/favicon, image sizing & caching on Vercel Hobby |
| 3G.5 | `dev/p3-3g5-oauth-consent` | P1 | Supabase OAuth 2.1 Server consent flow (`/oauth/consent`) |
| 3G.6 | `dev/p3-3g6-docs-parity` | P0 | `FEATURE_MAP.md` & docs/changelog parity for release tag |

Hard constraints for every PR in this phase:

- Do not weaken RLS. Prefer narrow `SECURITY DEFINER` RPCs (fixed `search_path`, `PUBLIC` execute revoked) over broadening table policies.
- Admin-only mutations stay behind `requireAdmin()` in server actions and `is_admin()` in SQL.
- Minimum order remains `store_settings.minimum_order_cents` with migration default **19900** paise (₹199). Post-discount order total must still be ≥ **19900** paise (Owner decision 4).
- Catalog / seed dummy prices stay untouched. No price redesign in Phase 3.
- Cron continues via Supabase `pg_cron` (Vercel Hobby has no reliable long-running cron). No external email workers.
- Env var **names** only in docs and code comments—never values or secrets.
- Separate tables for new domains (`email_outbox`, `order_refund_notes`, `customer_addresses`, `wishlist_items`, `return_requests`, `stock_ledger`, `discount_codes`, `discount_redemptions`, `inquiries`, `customer_notes`)—never overload `profiles` or `orders` (Owner decision 1).
- Manual refund notes only—**no** Razorpay Refund API (Owner decision 5).
- Skip Supabase leaked-password protection (Pro feature).

## Explicit non-goals

- No dummy-price or seed-amount changes ([PRICING_FINDINGS.md](../PRICING_FINDINGS.md)).
- No Supabase leaked-password protection (Pro).
- Never weaken RLS.
- No secrets in code, docs, PRs, or chat (env **names** only).
- Stay on Vercel Hobby + Supabase `pg_cron` (no external email workers, no always-on side services).
- No Razorpay Refund API integration.
- Do not stack discount codes; single code per order only.

## Out of scope (not in the 36 PRs)

Anything not listed in the wave tables above stays out of Phase 3, including future pricing redesign, multi-warehouse inventory, and marketplace connectors.

---

## Current behavior anchors (do not guess)

Verified on `shop-on-supabase` after Wave 3G feature PRs merged (`5996ac9e`). Wave 3A / 3B / 3C / 3D / 3E / 3F / 3G rows below reflect **shipped** code (not the pre-wave snapshot from the original spec draft).

| Concern | Code today |
| --- | --- |
| Ops jobs desk | `app/admin/operations/page.tsx` selects `payload`; order link when `payload.orderId` is a UUID; **Retry** / **Run now**; read-only Ops diagnostics strip (failed/queued/running counts + latest failure/run timestamps). Shipped in **3A.1** / **3A.5**. |
| Ops job runner | `lib/ops/jobs.ts` (`bookShipment`, `syncTracking`, `runOpsJobs`, `retryFailedOpsJob`, `enqueueShipment`); `app/api/ops/jobs/route.ts` bearer-gates with `JOBS_SECRET` / `CRON_SECRET`; 5xx body is `{ error: "Failed to process ops jobs" }` (no `error.message` leak). |
| `ops_jobs` schema | `supabase/migrations/20261207233000_operations.sql`: `payload jsonb`, `claim_ops_jobs`, admin RLS. |
| Shiprocket RTO | `lib/ops/jobs.ts` `shipmentStatus`: RTO/return → `shipments.status = 'returned'` only. Admin confirms via `mark_order_returned` (**3A.4**) to set `orders.returned_at` and restore stock once. |
| Orders desk filter | `orderStatusParam` / `parseOrdersDeskQuery` accept `placed` \| `fulfilled` \| `cancelled` \| `expired`. Fulfill/cancel redirects keep `status` / `q` / `from` / `to` / `page` via `ordersActionReturnQuery` (**3A.2**). |
| Order actions | `fulfillOrderAction` / `cancelOrderAction` live in **`app/admin/actions.ts`**. Refund-note append and `markOrderReturnedAction` live in **`app/admin/orders/actions.ts`** (**3A.3** / **3A.4**). Cancel and return actions best-effort enqueue mail after RPC success (**3B.5**). |
| Admin order detail | `app/admin/orders/[id]/page.tsx` pack slip (#58) plus refund notes ledger (**3A.3**) and Confirm return & restore stock (**3A.4**). |
| Refund notes | `order_refund_notes` table + admin-only RLS (`20261224120000_order_refund_notes.sql`) — **local/CI until owner applies on hosted**. Late capture on expired still logs refund-required in the webhook. |
| Revenue rule | `isPaidRevenueOrder`: `payment_status = 'paid'` AND `status <> 'cancelled'` AND `returned_at` null (**3A.4**). `product_units_sold` matches. |
| Admin errors | `app/admin/error.tsx` desk boundary (**3A.5**); storefront `app/error.tsx` unchanged. |
| Transactional email | `email_outbox` + `enqueue_email_outbox` / `claim_email_outbox` (`20261224140000_*`, `20261224150000_*`); `lib/email/{outbox,provider,templates,hooks,admin-outbox}.ts`; `GET/POST /api/ops/email` (`CRON_SECRET` only); pg_cron `earthhitta-email-outbox`; `/admin/email` outbox desk. Hooks: confirmation / payment-failed / expired / shipment / cancel / return. **Local/CI migrations until owner applies on hosted.** |
| Expiry cron pattern | `supabase/migrations/20261210050000_schedule_ops_crons.sql`: vault secrets `earthhitta_site_url`, `earthhitta_cron_secret`; jobs hit `/api/ops/jobs`. Email outbox cron uses the same vault secret **names** (`20261224150000_email_outbox_cron.sql`). |
| Checkout / place | `app/checkout/actions.ts` calls 9-arg `place_order` (optional `p_discount_code`) then `createRazorpayOrder` (`lib/payments/razorpay.ts` charges SQL `orders.total_cents`). `previewCheckoutQuote` runs 4-arg `quote_amounts` via the service client. Cart/checkout gate via `lib/checkout-ux.ts`. **No** `lib/commerce/orders.ts`. **No** `app/api/razorpay/order/route.ts`. |
| Account address | `customer_addresses` + `/account/addresses` CRUD + `set_default_customer_address` (**3C.1**). Hosted has out-of-band version `20261224132042` (reconcile vs repo `20261224170000_customer_addresses.sql` at Phase 3 cutover). Profile still shows latest order address snapshot. |
| Checkout address picker | `/checkout` + `/cart` load owner addresses into `CheckoutForm`; picker prefills / edit-before-submit; still plain-text snapshot into `place_order` (no FK) (**3C.2**). |
| Wishlist | `wishlist_items` + `/account/wishlist` + PDP/shop hearts (**3C.3**). Local/CI migration until owner applies on hosted. Never reserves stock. |
| Return requests | `return_requests` + `/admin/returns` + account intake on `/account/orders/[id]` (**3C.4**). Eligibility via `is_order_return_eligible` / window via `get_own_order_return_window`; `get_own_order_shipment` untouched. Local/CI until owner applies on hosted. |
| Pay-again | Own `placed` + `unpaid`/`failed` with `expired_at` null and age &lt;30m show **Pay again** on `app/account/orders/[id]/page.tsx` via `resumeOrderPayment` / `lib/payments/pay-again.ts` (reuses `razorpay_order_id`, zero stock change). Shipped in **3C.5**. |
| Shop facets | `shopFacetsQuery` / `shopPageHref` / `shopClearHref` in `lib/catalog.ts` (`q`, `ritual`, `collection`, `in_stock`, `sort`, `page`); `listCatalog` filters by `collectionSlug` and optional `inStock` (`products.stock > 0`). `/shop` has collection facet chips/select + in-stock toggle (shipped in **3D.1**). |
| Companions | `listCompanionProducts` in `lib/queries/catalog.ts` ranks same-`ritual` first via `rankCompanionProducts` (`lib/catalog.ts`), then same-collection fallback, capped at 3 (PR **3D.3**). |
| Reviews | `submit_review` tightened in `20261224200000_verified_buyer_reviews.sql` to `payment_status = 'paid'` and `status <> 'cancelled'`; `list_reviews` returns `verified_buyer`; `delete_review` hard-deletes; desk at `app/admin/reviews/page.tsx` shows order/payment context; PDP verified-buyer badge (**3D.2**). |
| Newsletter | `newsletter_subscribers` + nullable `unsubscribed_at` (`20261224210000_newsletter_unsubscribe.sql`); public insert via `app/api/newsletter/route.ts` / `app/actions.ts`; `/admin/newsletter` + `/admin/newsletter/export`; signed-token `GET`/`POST /api/newsletter/unsubscribe` (`NEWSLETTER_UNSUBSCRIBE_SECRET` env **name**); no public UPDATE policy (**3D.4**). |
| Inquiries | `inquiries` + `inquiry_attempts` + `submit_inquiry` / `check_inquiry_rate_limit` / `inquiry_client_ip_from_headers` (`20261224220000_inquiries.sql`); public `/contact`; `/admin/inquiries` inbox (**3D.5**). |
| Stock | Append-only `stock_ledger` (`20261224230000_stock_ledger.sql`) written same-txn by `place_order` / `cancel_order` / `expire_stale_orders` / `mark_order_returned` and `admin_adjust_product_stock` (`adjust` / `bulk`). Admin SELECT via `is_admin()`; BEFORE UPDATE rejects mutation except orders `ON DELETE SET NULL` of `order_id`. Formulations desk is **`/admin/products`** (`saveProduct` + bulk actions in `app/admin/actions.ts`; `lib/bulk-catalog.ts`), not `/admin/catalog`. |
| Discounts | `discount_codes` + `discount_redemptions` + `orders.discount_code` / `discount_cents` (`20261225000000_discount_codes.sql`). 4-arg `quote_amounts` + 9-arg `place_order` (optional `p_discount_code` default null; zero overloads). Admin-only RLS; `REVOKE ALL FROM anon`. Desk `/admin/promos` (`lib/promo-desk.ts`). Post-discount total ≥ `minimum_order_cents` (19900). |
| Settings copy | `/admin/settings` edits `sanctuary_*`, `footer_*`, `newsletter_*` via `settingsFormSchema` / `settingsWrite` / `saveSettings` (`lib/validation.ts` + `app/admin/actions.ts`). Optional copy keys omitted from the write when not provided; `currency` stays non-writable. Announcement `{{minimum_order}}` intact (**3F.1**). |
| Home CMS | `/admin/content` CRUD for `botanicals`, `craft_steps`, `editorial_pages` (`lib/content-cms.ts`, `app/admin/content/actions.ts`, `components/admin/content-forms.tsx`). Admin write RLS unchanged; anon stays read-only (**3F.2**). |
| Customers | `/admin/customers` list links to `/admin/customers/[id]`; detail deep-links `/admin/orders?q=<email>`; admin-only `customer_notes` (`20261225010000_customer_notes.sql`, `lib/customer-notes.ts`, `[id]/actions.ts`). `set_customer_role` untouched (**3F.3**). |
| Reporting TZ | `dashboardRange` / `windowBounds` / `ordersDateIsoBounds` / `istCalendarDay` in `app/admin/desk.ts` use Asia/Kolkata (`UTC+5:30`) civil days for `/admin`, `/admin/orders`, CSV export, and customer last-order dates. From/To labeled `(IST)` (**3F.4**). |
| Desk phone / orphan media | Responsive desk nav + stacked mobile order/formulation cards; unique `productRowActionLabel` / `orderRowActionLabel`; single edit `FormulationDialog` per page; `/admin/operations` orphan `product-images` scan + confirmed `deleteOrphanMedia` (`lib/orphan-media.ts`, `lib/orphan-media-scan.ts`) (**3F.5**). |
| Security headers | `lib/security-headers.ts` + `next.config.ts` `headers()` for `/(.*)`: nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options, HSTS when `VERCEL=1`, enforceable CSP (Razorpay / Supabase / images / Next+Tailwind / Vercel vitals). `sanitizeNextPath` + same-origin mutation gate for `POST /api/cart` and `POST /api/newsletter`. `vercel.json` remains ignoreCommand / deployment allowlist only (**3G.1**). |
| Favicon / brand icons | Earthhitta botanical mark: `app/favicon.ico`, `app/icon.svg`, `app/apple-icon.png` (wordmark leaf on cream). `lib/cwv-config.ts` + `Photo` `preload` / `IMAGE_SIZES`; AVIF+WebP + 31-day `minimumCacheTTL` (**3G.4**). |
| Storefront a11y | `lib/storefront-a11y.ts`; `#main-content` skip link; nav drawer focus trap + Escape/focus return; `useId()` forms; wrapping mobile account nav (**3G.3**). |
| OAuth consent | `/oauth/consent` + `lib/oauth.ts`; `/oauth` in `privatePrefixes` / `robots.txt`; hosted Auth Authorization Path note at cutover (**3G.5**). |
| RLS audit | `lib/rls-audit.ts` + `20261225020000_rls_security_definer_hardening.sql` (revoke execute on `set_return_requests_updated_at`) (**3G.2**). |
| Rate limit precedent | `check_order_rate_limit` in `20261209200000_idempotency_expiry_rate_limit.sql` (5 / 10 min)—template for inquiry inserts. |

---

## Dependency order (wave gating)

| Gate | Blocks |
| --- | --- |
| Phase 2 PR4 [#58](https://github.com/raghavrallan/EARTHHITTA/pull/58) | **3A.1**, **3A.3**, **3A.4** |
| **3A.4** (`mark_order_returned`) | **3C.4** (return completion wires to that RPC) |
| **3B.1**–**3B.3** (outbox + provider + cron) | **3B.4**–**3B.5** (hooks + admin view) |
| **3E.1** (`stock_ledger`) | **3E.2** and any return ledger writes from **3A.4** / **3C.4** that must emit ledger rows (coordinate: 3A.4 may land first with a follow-up ledger wire in 3E.1, or 3E.1 lands before return stock movers—auditor enforces same-txn ledger rows for every stock mover that ships in Phase 3) |
| **3E.3** (discount SQL) | **3E.4**–**3E.5** (desk + checkout UX) |
| All new Phase 3 tables/RPCs | **3G.2** runs **last** across them (hard release gate) |

Preferred merge cadence: finish a wave’s P0s before starting the next wave’s commerce-critical P0s when they share tables/RPCs. Parallel waves are allowed when file ownership does not collide (e.g. 3D storefront vs 3F settings) after rebase onto the latest `shop-on-supabase`.

---

## Wave 3A shipped (5/5)

Merged into `shop-on-supabase` (newest first on the branch tip `4b27abc7`):

| PR id | GitHub | Merge SHA | Title | Migration |
| --- | --- | --- | --- | --- |
| **3A.1** | [#72](https://github.com/raghavrallan/EARTHHITTA/pull/72) | `19bdb3d3` | Ops jobs payload link, Retry, Run now | None |
| **3A.2** | [#75](https://github.com/raghavrallan/EARTHHITTA/pull/75) | `cc989e5e` | `/admin/orders` expired filter + preserve query on actions | None |
| **3A.3** | [#73](https://github.com/raghavrallan/EARTHHITTA/pull/73) | `87d299eb` | Manual refund notes ledger on `/admin/orders/[id]` | `20261224120000_order_refund_notes.sql` |
| **3A.4** | [#78](https://github.com/raghavrallan/EARTHHITTA/pull/78) | `39e35767` | Post-ship `mark_order_returned` + idempotent stock restore | `20261224130000_mark_order_returned.sql` |
| **3A.5** | [#80](https://github.com/raghavrallan/EARTHHITTA/pull/80) | `4b27abc7` | Admin `error.tsx` + ops diagnostics strip | None |

**Hosted Supabase (`yagjnglohlhdazcabxvv`) today:** **31** `schema_migrations` rows (devops 2027-01-01), including out-of-band `20261224132042` (`customer_addresses`, applied during 3C.1 verification; additive table + owner-only RLS + `set_default_customer_address(uuid)`) and v2.0.3 **4b** `20270101120000_fk_covering_indexes`. Hosted `20261224132042` **differs** from repo file `20261224170000_customer_addresses.sql` and uses non-idempotent `create table` / `create policy`, so Phase 3 hosted cutover must **reconcile `20261224132042` vs `20261224170000_customer_addresses.sql`** with owner approval + `@earthhitta supabase` alongside the other queued Phase 3 migrations.

**Queued Phase 3 migrations on `shop-on-supabase` (15 files through `20261225020000_rls_security_definer_hardening.sql`; local/CI-only until the owner explicitly approves hosted apply):**

| Migration | Wave | Hosted note |
| --- | --- | --- |
| `20261224120000_order_refund_notes.sql` | 3A.3 | Not on hosted |
| `20261224130000_mark_order_returned.sql` | 3A.4 | Not on hosted |
| `20261224140000_email_outbox.sql` | 3B.1 | Not on hosted |
| `20261224150000_email_outbox_cron.sql` | 3B.3 | Not on hosted |
| `20261224160000_expire_stale_orders_email.sql` | 3B.4 | Not on hosted |
| `20261224170000_customer_addresses.sql` | 3C.1 | Reconcile vs hosted `20261224132042` (do not blind `create table` / `create policy`) |
| `20261224180000_wishlist_items.sql` | 3C.3 | Not on hosted |
| `20261224190000_return_requests.sql` | 3C.4 | Not on hosted |
| `20261224200000_verified_buyer_reviews.sql` | 3D.2 | Not on hosted |
| `20261224210000_newsletter_unsubscribe.sql` | 3D.4 | Not on hosted |
| `20261224220000_inquiries.sql` | 3D.5 | Not on hosted |
| `20261224230000_stock_ledger.sql` | 3E.1 | Not on hosted |
| `20261225000000_discount_codes.sql` | 3E.3 | Not on hosted |
| `20261225010000_customer_notes.sql` | 3F.3 | Not on hosted |
| `20261225020000_rls_security_definer_hardening.sql` | 3G.2 | Not on hosted |

Do not `db push` these to hosted as part of Wave 3A–3G merge.

**Production cutover (`www.earthhitta.com`):** Phase 3 feature work is **complete** on `shop-on-supabase` (**36/36**). Cutover still deferred pending hosted migrations + owner yes (owner decision 2026-12-24). Checklist lives in [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md#wwwearthhittacom-production-cutover-deferred) and [OPERATIONS.md](../OPERATIONS.md#wwwearthhittacom-production-cutover-deferred). Summary:

1. Hosted Supabase Vault (**pending** owner confirmation in 1:1 chat with `@earthhitta supabase`): switch `earthhitta_site_url` (used by `earthhitta-ops-jobs` / `earthhitta-email-outbox` pg_cron) from `https://earthhitta.vercel.app` to `https://www.earthhitta.com`.
2. Hosted Supabase Auth (**done** 2027-01-01): Site URL `https://www.earthhitta.com`; Redirect URLs include `https://www.earthhitta.com/auth/callback**` (tight allow-list). When OAuth 2.1 Server is enabled, set Authorization Path to `/oauth/consent`. See [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md#hosted-auth-url-configuration-standing-prod-requirement).
3. Hosted migration reconcile (**pending** owner + `@earthhitta supabase`): `20261224132042` vs repo `20261224170000_customer_addresses.sql`, then apply the remaining Phase 3 migrations above (through `20261225020000_rls_security_definer_hardening.sql` — **15** files).
4. Vercel production bake (**done** on `main` at `f0c558ce`, [#84](https://github.com/raghavrallan/EARTHHITTA/pull/84)): `NEXT_PUBLIC_SITE_URL=https://www.earthhitta.com` is already live in the prod build.
5. Optional DNS cleanup: GoDaddy `www` CNAME can be pointed from `earthhitta.com.` to Vercel’s rank-1 target `f7a8aad3f118220a.vercel-dns-017.com.`.

---

## Wave 3B shipped (5/5)

Merged into `shop-on-supabase` (newest first on the branch tip `5fa76524`). Feature PRs and their test-monitor companions:

| PR id | Feature PR | Tests PR | Merge SHA | Title | Migration |
| --- | --- | --- | --- | --- | --- |
| **3B.1** | [#82](https://github.com/raghavrallan/EARTHHITTA/pull/82) | [#86](https://github.com/raghavrallan/EARTHHITTA/pull/86) | `8b5de58` | `email_outbox` schema, RLS & idempotent enqueue | `20261224140000_email_outbox.sql` |
| **3B.2** | [#87](https://github.com/raghavrallan/EARTHHITTA/pull/87) | [#88](https://github.com/raghavrallan/EARTHHITTA/pull/88) | `c4e7848` | Email provider adapter (Resend) + dry-run mode | None |
| **3B.3** | [#89](https://github.com/raghavrallan/EARTHHITTA/pull/89) | [#90](https://github.com/raghavrallan/EARTHHITTA/pull/90) | `3c29017` | `pg_cron` outbox runner + retries | `20261224150000_email_outbox_cron.sql` |
| **3B.4** | [#91](https://github.com/raghavrallan/EARTHHITTA/pull/91) | [#92](https://github.com/raghavrallan/EARTHHITTA/pull/92) | `dd3d786` | Order confirmation, payment-failed & expired email hooks | `20261224160000_expire_stale_orders_email.sql` |
| **3B.5** | [#93](https://github.com/raghavrallan/EARTHHITTA/pull/93) | [#94](https://github.com/raghavrallan/EARTHHITTA/pull/94) | `5fa76524` | Shipping/AWB, cancel & return hooks + admin outbox view | None |

**Shipped symbols / paths (verified on tip):**

| Area | Paths / symbols |
| --- | --- |
| Schema + enqueue | `email_outbox` table; `enqueue_email_outbox`; admin-select RLS via `is_admin()`; `lib/email/outbox.ts` `enqueueEmailOutbox` |
| Provider + templates | `lib/email/provider.ts` (`sendEmail`, `isEmailDryRun`, `parseEmailProviderConfig`); `lib/email/templates.ts` (`renderEmailTemplate`, six templates); `sendOutboxRow` |
| Runner + cron | `claim_email_outbox`; `runEmailOutboxBatch` / `clampEmailOutboxBatchSize` / `isEmailOutboxCronAuthorized`; `app/api/ops/email/route.ts`; pg_cron `earthhitta-email-outbox` |
| Payment / expiry hooks | `lib/email/hooks.ts`; Razorpay webhook `order_confirmation` / `payment_failed` (latter only when `status='placed'` and `payment_status='failed'`); `expire_stale_orders` best-effort `order_expired` |
| Ship / cancel / return + desk | `bookShipment` → `shipment_booked`; `cancelOrderAction` + `app/account/actions.ts` → `order_cancelled`; `markOrderReturnedAction` → `order_returned`; `/admin/email` + `resendEmailOutbox` (`resend:{sourceId}:{iso}`) |

**Env var names (never values):** `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_DRY_RUN` (plus existing `CRON_SECRET` for `/api/ops/email`). Dry-run when API key blank, `EMAIL_DRY_RUN=true`, or `VERCEL_ENV=preview` unless `EMAIL_DRY_RUN=false`.

**Idempotency keys:** `order:{id}:confirmation` \| `:failed` \| `:expired` \| `:shipment` \| `:cancelled` \| `:returned`; admin resend `resend:{sourceId}:{iso}`.

**Retry / batch:** five attempts, 60s `run_after` backoff (matches `ops_jobs`); claim batch clamped 1..10; claim increments `attempts` once; `sendOutboxRow` does not double-increment on `processing`.

---

## Wave 3C shipped (5/5)

Merged into `shop-on-supabase` (newest first on the branch tip `f4f21a68`). Feature PRs and their test-monitor companions:

| PR id | Feature PR | Tests PR | Merge SHA | Title | Migration |
| --- | --- | --- | --- | --- | --- |
| **3C.1** | [#97](https://github.com/raghavrallan/EARTHHITTA/pull/97) | [#98](https://github.com/raghavrallan/EARTHHITTA/pull/98) | `8a3e2f19` | `customer_addresses` table, RLS & `/account` CRUD | `20261224170000_customer_addresses.sql` (hosted also has out-of-band `20261224132042` — reconcile at cutover) |
| **3C.2** | [#99](https://github.com/raghavrallan/EARTHHITTA/pull/99) | [#100](https://github.com/raghavrallan/EARTHHITTA/pull/100) | `b5c9fac8` | Checkout saved-address picker | None |
| **3C.3** | [#101](https://github.com/raghavrallan/EARTHHITTA/pull/101) | [#102](https://github.com/raghavrallan/EARTHHITTA/pull/102) | `8d9eaa02` | Wishlist / saved items | `20261224180000_wishlist_items.sql` |
| **3C.4** | [#103](https://github.com/raghavrallan/EARTHHITTA/pull/103) | [#104](https://github.com/raghavrallan/EARTHHITTA/pull/104), [#105](https://github.com/raghavrallan/EARTHHITTA/pull/105) | `7405c366` | Customer return-request intake + admin queue | `20261224190000_return_requests.sql` |
| **3C.5** | [#106](https://github.com/raghavrallan/EARTHHITTA/pull/106) | [#107](https://github.com/raghavrallan/EARTHHITTA/pull/107) | `f4f21a68` | “Pay again” for unpaid/failed `placed` orders (&lt;30m) | None |

**Shipped symbols / paths (verified on tip `f4f21a68`):**

| Area | Paths / symbols |
| --- | --- |
| Addresses | `customer_addresses`; `set_default_customer_address(uuid)`; `/account/addresses`; `createCustomerAddress` / `updateCustomerAddress` / `deleteCustomerAddress` / `setDefaultCustomerAddress` |
| Checkout picker | `app/checkout/page.tsx`, `app/cart/page.tsx`, `components/storefront/checkout-form.tsx` — prefill/edit-before-submit snapshot; no address FK on `orders` |
| Wishlist | `wishlist_items` (split SELECT/INSERT/DELETE RLS; anon revoked); `/account/wishlist`; PDP/shop hearts; published-only reads; never reserves stock |
| Return requests | `return_requests`; partial unique open-per-order; `is_order_return_eligible` + `get_own_order_return_window` (`SECURITY DEFINER`; `shipments` stay admin-only; `get_own_order_shipment` untouched); `approve_return_request` / `reject_return_request` / `complete_return_request` (complete → `mark_order_returned` once); `lib/returns.ts`; `/admin/returns` |
| Pay-again | `lib/payments/pay-again.ts` (`PAY_AGAIN_WINDOW_MS`, `isOrderPayAgainEligible`); `resumeOrderPayment` in `app/checkout/actions.ts` (owner-only via service client + `user_id`, reuses `razorpay_order_id`, conditional stamp + race re-read, zero stock decrement, UUID before `requireProfile`); `lib/payments/open-checkout.ts`; `PayAgainButton` on `/account/orders/[id]` |

**FEATURE_MAP (test monitor):** `customer-addresses`, `checkout-address-picker`, `wishlist`, `return-requests`, and `pay-again` are `tested` (do not edit `FEATURE_MAP.md` from docs-only syncs).

---

## Wave 3D shipped (5/5)

Merged into `shop-on-supabase` (newest first on the branch tip `de036589`). Feature PRs and their test-monitor companions:

| PR id | Feature PR | Tests PR | Merge SHA | Title | Migration |
| --- | --- | --- | --- | --- | --- |
| **3D.1** | [#109](https://github.com/raghavrallan/EARTHHITTA/pull/109) | [#110](https://github.com/raghavrallan/EARTHHITTA/pull/110) | `0c4d247e` | `/shop` collection facet, in-stock filter & pagination polish | None |
| **3D.2** | [#111](https://github.com/raghavrallan/EARTHHITTA/pull/111) | [#112](https://github.com/raghavrallan/EARTHHITTA/pull/112) | `b401e8f9` | Verified-buyer review tightening + moderation polish | `20261224200000_verified_buyer_reviews.sql` |
| **3D.3** | [#113](https://github.com/raghavrallan/EARTHHITTA/pull/113) | [#114](https://github.com/raghavrallan/EARTHHITTA/pull/114) | `6b27a8ab` | Ritual-pairing recommendations on PDP | None |
| **3D.4** | [#115](https://github.com/raghavrallan/EARTHHITTA/pull/115) | [#116](https://github.com/raghavrallan/EARTHHITTA/pull/116) | `2923bc85` | Newsletter admin list, CSV export & unsubscribe | `20261224210000_newsletter_unsubscribe.sql` |
| **3D.5** | [#118](https://github.com/raghavrallan/EARTHHITTA/pull/118) | [#119](https://github.com/raghavrallan/EARTHHITTA/pull/119) | `de036589` | Contact / apothecary inquiry form + rate limit + admin inbox | `20261224220000_inquiries.sql` |

**Shipped symbols / paths (verified on tip `de036589`):**

| Area | Paths / symbols |
| --- | --- |
| Shop facets | `shopFacetsQuery` / `shopCollectionParam` / `shopInStockParam` / `shopPageHref` / `shopClearHref` in `lib/catalog.ts`; `listCatalog` `inStock` (`products.stock > 0`); `/shop` collection chips/select + **In stock only** |
| Verified reviews | `submit_review` / `list_reviews` (`verified_buyer`); `lib/reviews.ts`; PDP Verified buyer badge; `/admin/reviews` order/payment context |
| Ritual companions | `rankCompanionProducts` (`lib/catalog.ts`); `listCompanionProducts` (`lib/queries/catalog.ts`); PDP **Ritual pairing** / **Designed to Pair** (≤3, exclude self) |
| Newsletter desk | `unsubscribed_at`; `lib/newsletter.ts` (HMAC with env **name** `NEWSLETTER_UNSUBSCRIBE_SECRET`); `/admin/newsletter` + `/admin/newsletter/export`; `GET`/`POST /api/newsletter/unsubscribe` |
| Inquiries | `inquiries` + `inquiry_attempts`; `submit_inquiry` / `check_inquiry_rate_limit` / `inquiry_client_ip_from_headers` (`SECURITY DEFINER`, `search_path = public, pg_temp`); `lib/inquiries.ts`; `/contact`; `/admin/inquiries` |

**Env var names (never values):** `NEWSLETTER_UNSUBSCRIBE_SECRET` (plus existing `NEXT_PUBLIC_SITE_URL` for absolute unsubscribe URLs). Missing/blank secret fails closed (HTTP 400) on the unsubscribe route.

**FEATURE_MAP (test monitor):** `shop-facets`, `reviews` (verified-buyer), `ritual-companions`, `newsletter-admin`, and `inquiries` are `tested` (do not edit `FEATURE_MAP.md` from docs-only syncs).

---

## Wave 3E shipped (5/5)

Merged into `shop-on-supabase` (newest first on the branch tip `d1304008`). Feature PRs and their test-monitor companions:

| PR id | Feature PR | Tests PR | Merge SHA | Title | Migration |
| --- | --- | --- | --- | --- | --- |
| **3E.1** | [#121](https://github.com/raghavrallan/EARTHHITTA/pull/121) | [#123](https://github.com/raghavrallan/EARTHHITTA/pull/123) | `5142ab22` | Immutable `stock_ledger` wired into all stock movers | `20261224230000_stock_ledger.sql` |
| **3E.2** | [#125](https://github.com/raghavrallan/EARTHHITTA/pull/125) | [#126](https://github.com/raghavrallan/EARTHHITTA/pull/126) | `d23d4ee2` | Bulk publish & stock adjust on `/admin/products` | None (uses 3E.1 RPC) |
| **3E.3** | [#127](https://github.com/raghavrallan/EARTHHITTA/pull/127) | [#128](https://github.com/raghavrallan/EARTHHITTA/pull/128) | `93b7fef6` | `discount_codes` in `quote_amounts` & `place_order` (respect ₹199 min) | `20261225000000_discount_codes.sql` |
| **3E.4** | [#129](https://github.com/raghavrallan/EARTHHITTA/pull/129) | [#130](https://github.com/raghavrallan/EARTHHITTA/pull/130) | `a30b7dde` | Admin promo CRUD + usage limits (`/admin/promos`) | None (uses 3E.3 tables) |
| **3E.5** | [#131](https://github.com/raghavrallan/EARTHHITTA/pull/131) | [#132](https://github.com/raghavrallan/EARTHHITTA/pull/132) | `d1304008` | Cart & checkout stock/promo UX guardrails | None (uses 3E.3 RPCs) |

**Shipped symbols / paths (verified on tip `d1304008`):**

| Area | Paths / symbols |
| --- | --- |
| Stock ledger | `stock_ledger`; `reject_stock_ledger_mutation` (BEFORE UPDATE; `ON DELETE SET NULL` carve-out); `admin_adjust_product_stock(uuid, integer, text, text)`; same-txn wires in `place_order` / `cancel_order` / `expire_stale_orders` / `mark_order_returned`; `lib/stock-ledger.ts`; `saveProduct` → `adjust` |
| Bulk catalog | `lib/bulk-catalog.ts` (`validateBulkStockValue`, UUID dedupe, `computeBulkStockDeltas`); `bulkPublishProducts` / `bulkArchiveProducts` / `bulkSetProductStock` (`p_reason: "bulk"` on non-zero deltas only); `components/admin/bulk-catalog-panel.tsx`; `/admin/products` |
| Discount SQL | `discount_codes` (`discount_codes_code_charset_chk`); `discount_redemptions`; `orders.discount_code` / `discount_cents`; 4-arg `quote_amounts` + 9-arg `place_order` (`p_discount_code` default null; zero overloads); `FOR UPDATE` + atomic `used_count`; post-discount total ≥ `minimum_order_cents`; `REVOKE ALL FROM anon`; `lib/discounts.ts` (`mapDiscountError`) |
| Promo desk | `/admin/promos`; `lib/promo-desk.ts` (IST `Asia/Kolkata` / `+05:30` datetime-local; int4 max `2147483647`; `mapPromoDeskError` `23505`; `parsePromoId`); `createPromoCode` / `updatePromoCode` / `togglePromoCodeActive`; Promos nav in `desk-chrome.tsx` |
| Checkout UX | `lib/checkout-ux.ts` (`evaluateCartLineIssues` — no silent qty truncation, qty 1–10; `evaluateCheckoutGate` — subtotal &lt; 19900 first, then post-discount total when a code is active); `getCart` exposes `published` + live `stock`; `previewCheckoutQuote`; `cartSnapshotKey` promo invalidation on bag edits |

**Also on tip (non-Wave-3E):** [#122](https://github.com/raghavrallan/EARTHHITTA/pull/122) Vercel Speed Insights (`@vercel/speed-insights` + `<SpeedInsights />` in `app/layout.tsx`); [#124](https://github.com/raghavrallan/EARTHHITTA/pull/124) Phase 3 locked at **36** PRs (`3G.5` OAuth consent + `3G.6` release-parity).

**FEATURE_MAP (test monitor):** `stock-ledger`, `bulk-catalog`, `discount-codes`, `promo-desk`, and `checkout-promo-ux` are `tested` (do not edit `FEATURE_MAP.md` from docs-only syncs).

---

## Wave 3F shipped (5/5)

Merged into `shop-on-supabase` (newest first on the branch tip `b0c278ae`). Feature PRs and their test-monitor companions:

| PR id | Feature PR | Tests PR | Merge SHA | Title | Migration |
| --- | --- | --- | --- | --- | --- |
| **3F.1** | [#134](https://github.com/raghavrallan/EARTHHITTA/pull/134) | [#135](https://github.com/raghavrallan/EARTHHITTA/pull/135) | `31b85f4a` | `store_settings` sanctuary/footer/newsletter copy editors | None |
| **3F.2** | [#136](https://github.com/raghavrallan/EARTHHITTA/pull/136) | [#137](https://github.com/raghavrallan/EARTHHITTA/pull/137) | `7bd72c78` | Home botanicals, craft steps & editorial CMS editors | None (tables/RLS already existed) |
| **3F.3** | [#138](https://github.com/raghavrallan/EARTHHITTA/pull/138) | [#139](https://github.com/raghavrallan/EARTHHITTA/pull/139) | `f8f481e6` | Customer detail page, orders deep-link & admin-only notes | `20261225010000_customer_notes.sql` |
| **3F.4** | [#140](https://github.com/raghavrallan/EARTHHITTA/pull/140) | [#141](https://github.com/raghavrallan/EARTHHITTA/pull/141) | `4ca912ed` | `Asia/Kolkata` IST reporting window | None |
| **3F.5** | [#142](https://github.com/raghavrallan/EARTHHITTA/pull/142) | [#143](https://github.com/raghavrallan/EARTHHITTA/pull/143) | `b0c278ae` | Desk phone layout, a11y labels & orphan `product-images` cleanup | None |

**Shipped symbols / paths (verified on tip `b0c278ae`):**

| Area | Paths / symbols |
| --- | --- |
| Settings copy | `/admin/settings`; `settingsFormSchema` / `settingsWrite` (`lib/validation.ts`); `saveSettings` (`app/admin/actions.ts`); sanctuary / newsletter / footer fields; `currency` non-writable; `{{minimum_order}}` intact |
| Home CMS | `/admin/content`; `lib/content-cms.ts`; `app/admin/content/actions.ts`; `components/admin/content-forms.tsx`; tabs for `botanicals` / `craft_steps` / `editorial_pages`; Content nav in `desk-chrome.tsx` |
| Customer detail | `/admin/customers/[id]`; `lib/customer-notes.ts`; `addCustomerNote` / `deleteCustomerNote`; `customer_notes` admin-only RLS; deep-link `/admin/orders?q=<email>`; `set_customer_role` untouched |
| IST reporting | `DESK_REPORTING_TIME_ZONE` / `IST_OFFSET_MS` / `istCalendarDay` / `istDayStartIso` / `istDayEndIso` / updated `dashboardRange` / `windowBounds` / `ordersDateIsoBounds` in `app/admin/desk.ts`; From/To `(IST)` on `/admin` + `/admin/orders` |
| Desk phone / orphan media | Responsive `desk-chrome` nav; stacked mobile cards on orders/products/operations; `productRowActionLabel` / `orderRowActionLabel`; single edit `FormulationDialog` per page; `lib/orphan-media.ts` + `lib/orphan-media-scan.ts`; `deleteOrphanMedia` on `/admin/operations` |

**FEATURE_MAP (test monitor):** `settings-copy`, `home-cms`, `customer-detail`, `ist-reporting`, and `desk-phone-a11y` are `tested` (do not edit `FEATURE_MAP.md` from docs-only syncs).

---

## Wave 3G shipped (6/6)

Merged into `shop-on-supabase` (newest first on the branch tip `5996ac9e`). Feature PRs and their test-monitor companions:

| PR id | Feature PR | Tests PR | Merge SHA | Title | Migration |
| --- | --- | --- | --- | --- | --- |
| **3G.1** | [#145](https://github.com/raghavrallan/EARTHHITTA/pull/145) | [#146](https://github.com/raghavrallan/EARTHHITTA/pull/146) | `2a812d7d` | Security headers, CSP, redirect & CSRF audit | None |
| **3G.2** | [#148](https://github.com/raghavrallan/EARTHHITTA/pull/148) | [#149](https://github.com/raghavrallan/EARTHHITTA/pull/149) | `9a8f4994` | Full RLS & `SECURITY DEFINER` audit + hardening | `20261225020000_rls_security_definer_hardening.sql` |
| **3G.3** | [#150](https://github.com/raghavrallan/EARTHHITTA/pull/150) | [#151](https://github.com/raghavrallan/EARTHHITTA/pull/151) | `5abc1fb0` | Storefront mobile, keyboard & a11y audit | None |
| **3G.4** | [#152](https://github.com/raghavrallan/EARTHHITTA/pull/152) | [#153](https://github.com/raghavrallan/EARTHHITTA/pull/153) | `4dfe357a` | Core Web Vitals, brand icons/favicon, image sizing & caching | None |
| **3G.5** | [#154](https://github.com/raghavrallan/EARTHHITTA/pull/154) | [#155](https://github.com/raghavrallan/EARTHHITTA/pull/155) | `5996ac9e` | Supabase OAuth 2.1 Server consent flow (`/oauth/consent`) | None |
| **3G.6** | [#156](https://github.com/raghavrallan/EARTHHITTA/pull/156) | — | `06c2f809` | Release-parity docs sweep for `v2.0.0` | None |

**Shipped symbols / paths (verified on tip `5996ac9e`):**

| Area | Paths / symbols |
| --- | --- |
| Security headers | `lib/security-headers.ts` (`sanitizeNextPath`, `isSameOriginMutation`, CSP builders); `next.config.ts` `headers()`; `proxy.ts` uses `sanitizeNextPath`; [SECURITY.md](../SECURITY.md) |
| RLS audit | `lib/rls-audit.ts`; `20261225020000_rls_security_definer_hardening.sql` (revoke execute on `set_return_requests_updated_at`); matrix in SECURITY.md |
| Storefront a11y | `lib/storefront-a11y.ts` (`MAIN_CONTENT_ID`, label helpers); `#main-content` skip link; nav drawer focus trap + Escape/focus return; `useId()` forms; wrapping mobile account nav |
| CWV / icons | `lib/cwv-config.ts` (`IMAGE_SIZES`, formats, TTL, `routeCachePolicy`); `app/favicon.ico` / `icon.svg` / `apple-icon.png`; `Photo` `preload` |
| OAuth consent | `lib/oauth.ts`; `app/oauth/consent/{page,actions,consent-form}.tsx`; `/oauth` in `lib/seo.ts` `privatePrefixes` / robots disallow |

**FEATURE_MAP (test monitor):** `security-headers`, `rls-audit`, `storefront-a11y`, `cwv-caching-favicon`, and `oauth-consent` are owned by the test monitor (do not edit `FEATURE_MAP.md` from this docs-only PR).

---

## Wave 3A — Ops resilience, jobs & post-ship returns (PRs 1–5)

**Status:** Shipped (see [Wave 3A shipped](#wave-3a-shipped-55)). Spec text below is retained as the acceptance record; checkboxes stay historical.

### PR 3A.1 — Ops jobs payload link, retry failed, run-now

**Branch:** `dev/p3-3a1-ops-jobs-retry`

**Priority:** P0

#### Problem and value

Failed `book_shipment` / `sync_tracking` jobs hide which order failed and cannot be recovered from the desk. Operators need an order deep-link, a safe Retry, and a Run-now trigger.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/admin/operations/page.tsx` | Jobs table; today omits `payload` |
| `app/admin/operations/actions.ts` | Desk mutations (`queueShipment` today) |
| `lib/ops/jobs.ts` | `runOpsJobs`, `bookShipment`, `enqueueShipment` |
| `app/api/ops/jobs/route.ts` | Bearer runner |
| `ops_jobs` | `supabase/migrations/20261207233000_operations.sql` |
| `app/admin/orders/[id]/page.tsx` | Deep-link target after [#58](https://github.com/raghavrallan/EARTHHITTA/pull/58) |

#### Scope

- Select `payload` jsonb on the ops jobs query; render a link when `payload.orderId` is present → `/admin/orders/[id]`.
- Admin-only **Retry**: re-queue a failed row (`status = 'queued'`, reset `run_after`); **short-circuit** (no re-book) if a shipment `awb` already exists for that order.
- Admin-only **Run now**: invoke the job runner via the existing service-role / bearer contract (`CRON_SECRET` / `JOBS_SECRET`).
- No migration.

#### Acceptance criteria

- [ ] Failed job row shows an order link when `orderId` is in payload.
- [ ] Retry moves a failed row into the claimable set; Retry skips re-booking when `awb` exists.
- [ ] Run now claims ≤10 jobs (same batch size as `claim_ops_jobs` / runner today).
- [ ] Non-admin cannot retry or run-now.
- [ ] Docs: OPERATIONS / FEATURE_MAP / CHANGELOG as touched; no secrets.

#### Expected behavior (tests)

- Failed job renders order link from payload.
- Retry moves row to claimable set; retry with existing `awb` does not call Shiprocket book again.
- Run-now claims ≤10; missing/bad bearer on `/api/ops/jobs` still 401; non-admin desk actions denied.

#### Business rules touched

- Paid-only booking, 5 attempts / 1-min backoff unchanged (`lib/ops/jobs.ts` / `runOpsJobs`).

#### Infra needed

- Existing env **names**: `CRON_SECRET`, `JOBS_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`. No migration. No new env vars.

#### Risk / blast radius

- **High** if Retry double-books Shiprocket without the `awb` guard.

---

### PR 3A.2 — `/admin/orders` expired filter + preserve query on actions

**Branch:** `dev/p3-3a2-orders-expired-filter`

**Priority:** P0

#### Problem and value

Operators cannot isolate `expired` orders, and fulfill/cancel redirects wipe `status` / `q` / `from` / `to` / `page`.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/admin/desk.ts` (`orderStatusParam`) | Today rejects `"expired"` |
| `app/admin/orders/page.tsx` | Filter `<option>` + list query |
| `app/admin/actions.ts` (`fulfillOrderAction`, `cancelOrderAction`) | Redirects via `orderActionNotice` / `notice()` |
| `app/admin/orders/export/**` | CSV export status filter (keep in sync) |
| `tests/features/admin-desk.test.ts` | `orderStatusParam("expired")` currently expects `""` |

#### Scope

- Allow `expired` in `orderStatusParam`, the filter `<option>`, and CSV export.
- Preserve filter/search/page params across fulfill/cancel redirects.

#### Acceptance criteria

- [ ] `?status=expired` returns only expired orders.
- [ ] Fulfill/cancel under `?status=placed&q=foo` lands back on a URL that still has those params (plus notice).
- [ ] Order status transitions themselves unchanged.
- [ ] Docs: PAGE_INVENTORY / FEATURE_MAP / CHANGELOG as touched.

#### Expected behavior (tests)

- `status=expired` filter helper + list fixture.
- Fulfill/cancel under `?status=placed&q=foo` preserves query on redirect.
- Update existing `orderStatusParam("expired")` expectation from `""` to `"expired"`.

#### Business rules touched

- None beyond filter visibility. Transitions stay as live RPCs.

#### Infra needed

- None.

#### Risk / blast radius

- **Low.**

---

### PR 3A.3 — Manual refund notes ledger on `/admin/orders/[id]`

**Branch:** `dev/p3-3a3-refund-notes`

**Priority:** P0

#### Problem and value

Late capture on expired orders logs “refund required” with nowhere on the desk to record out-of-band refunds.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/admin/orders/[id]/page.tsx` | After [#58](https://github.com/raghavrallan/EARTHHITTA/pull/58)—append UI |
| `app/api/razorpay/webhook/route.ts` | Late-capture refund-required path (context only) |
| New migration | `order_refund_notes` **(new)** |

#### Scope

- Separate `order_refund_notes` table: `id`, `order_id`, `amount_paise`, `note`, `created_by`, `created_at`.
- Admin-only RLS (select + insert); no public/customer access.
- Append form on order detail; **no** Razorpay Refund API call.
- UI copy must not imply Razorpay already refunded.

#### Acceptance criteria

- [ ] Admin can append and read notes on the order detail page.
- [ ] Anon/customer select & insert denied (`pnpm test:db`).
- [ ] `cancel_order` still refuses paid orders (regression).
- [ ] Docs: DATABASE_SCHEMA, BUSINESS_LOGIC, FEATURE_MAP, CHANGELOG; no secrets.

#### Expected behavior (tests)

**test:db:** admin insert/select; anon/customer denied; paid cancel still refused.

**UI:** form appends a row; copy says manual/out-of-band.

#### Business rules touched

- Refunds stay manual/out-of-band; ledger is audit log only (Owner decision 5).

#### Infra needed

- **1 new migration** + RLS. No new env vars.

#### Risk / blast radius

- **Medium** (schema + PII in notes; UI must not imply automated Razorpay refund).

---

### PR 3A.4 — Post-ship `mark_order_returned` + idempotent stock restore

**Branch:** `dev/p3-3a4-mark-order-returned`

**Priority:** P0

#### Problem and value

Shiprocket RTO sets `shipments.status = 'returned'` in `lib/ops/jobs.ts` without restoring stock, and `cancel_order` blocks paid/shipped orders.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `lib/ops/jobs.ts` | RTO → `returned` (no stock restore today) |
| `app/admin/orders/[id]/page.tsx` | Confirm button after [#58](https://github.com/raghavrallan/EARTHHITTA/pull/58) |
| New migration | `mark_order_returned` RPC + `orders.returned_at` **(new)** |
| `app/admin/desk.ts` (`isPaidRevenueOrder`) | Exclude returned from revenue |

#### Scope

- `SECURITY DEFINER` `mark_order_returned(order_id)`: admin-only, fixed `search_path`, `PUBLIC` execute revoked.
- Requires paid + shipment in `booked` \| `in_transit` \| `delivered` \| `returned`.
- Sets shipment `returned` and restores `order_items` stock **once** via idempotent guard (`orders.returned_at`).
- Confirm button on order detail.
- Returned orders excluded from revenue (`isPaidRevenueOrder` and any SQL aggregates that mirror it).

#### Acceptance criteria

- [ ] First call restores exact `order_items` qty; second call is a no-op.
- [ ] Unpaid / unshipped rejected; customer denied.
- [ ] Returned order excluded from revenue figures.
- [ ] Paid cancel still refused (regression).
- [ ] Docs: BUSINESS_LOGIC, OPERATIONS, DATABASE_SCHEMA, FEATURE_MAP, CHANGELOG, BUGS if tracked.

#### Expected behavior (tests)

**test:db:** first restore exact qty; second no-op; unpaid/unshipped rejected; customer execute denied; revenue exclusion.

**test:features:** `isPaidRevenueOrder` false for returned (once `returned_at` / status shape is chosen—document in PR).

#### Business rules touched

- Paid cancel still refused; Shiprocket RTO requires **admin confirmation** before restoring stock; returned orders excluded from revenue (Owner decision 5).

#### Infra needed

- **1 new migration** + RPC grants/revokes.

#### Risk / blast radius

- **High** commerce (double stock restore if idempotency guard is missed).

---

### PR 3A.5 — Admin `error.tsx` + webhook/ops diagnostics strip

**Branch:** `dev/p3-3a5-admin-error-diagnostics`

**Priority:** P1

#### Problem and value

Admin throws fall back to storefront `app/error.tsx` copy; ops failures are hard to triage.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/admin/error.tsx` | **(new)** desk error boundary |
| `app/error.tsx` | Storefront—must stay unchanged |
| `app/admin/operations/page.tsx` | Read-only diagnostics strip |
| `app/api/razorpay/webhook/route.ts` | 5xx body must stay generic |
| `app/api/ops/jobs/route.ts` | Today returns `error.message` on 5xx—genericize |

#### Scope

- Admin error boundary naming the desk section + reload control.
- Read-only diagnostics strip on operations (recent failed job counts/timestamps—**no secrets**).
- Verify webhook/ops 5xx responses never leak Postgres/internal messages.

#### Acceptance criteria

- [ ] Forced desk error renders admin boundary; storefront `app/error.tsx` unchanged.
- [ ] Webhook/ops 5xx body stays generic.
- [ ] Docs: PAGE_INVENTORY / CHANGELOG as touched.

#### Expected behavior (tests)

- Forced desk error → admin boundary copy.
- Storefront error path regression.
- Webhook/ops 5xx body has no raw DB/`error.message` leak.

#### Business rules touched

- None.

#### Infra needed

- None.

#### Risk / blast radius

- **Low.**

---

## Wave 3B — Transactional email pipeline (PRs 6–10)

**Status:** Shipped (see [Wave 3B shipped](#wave-3b-shipped-55)). Spec text below is retained as the acceptance record; checkboxes stay historical. Shipped paths replace **(new)** markers.

### PR 3B.1 — `email_outbox` schema, RLS & idempotent enqueue

**Branch:** `dev/p3-3b1-email-outbox-schema`

**Priority:** P0

#### Problem and value

No transactional email table or enqueue path exists.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `supabase/migrations/20261224140000_email_outbox.sql` | `email_outbox` + `enqueue_email_outbox` (shipped) |
| `lib/email/outbox.ts` | Typed `enqueueEmailOutbox` helper (shipped) |

#### Scope

- Table: `email_outbox(id, template, to_email, order_id, payload, status queued\|processing\|sent\|failed, attempts, idempotency_key unique, last_error, run_after, created_at)`.
- RLS: admin-select only; no anon/customer insert/select.
- `SECURITY DEFINER` service-role-only enqueue returning existing id on duplicate `idempotency_key`.
- No hooks in this PR (wired in 3B.4 / 3B.5).

#### Acceptance criteria

- [ ] Duplicate key returns existing row without extra insert.
- [ ] Anon/customer select & insert denied; admin can select.
- [ ] Docs: DATABASE_SCHEMA, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

**test:db:** duplicate idempotency; RLS denials; admin select.

#### Business rules touched

- None yet (pipeline only).

#### Infra needed

- **1 new migration** + RLS + grants.

#### Risk / blast radius

- **Medium.**

---

### PR 3B.2 — Email provider adapter (Resend) + dry-run mode

**Branch:** `dev/p3-3b2-resend-provider`

**Priority:** P0

#### Problem and value

Previews and local runs must never send real customer emails.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `lib/email/provider.ts` | Resend adapter (`sendEmail`, `isEmailDryRun`) — shipped |
| `lib/email/templates.ts` | Six HTML-escaped templates — shipped |
| `lib/email/outbox.ts` | `sendOutboxRow` + retry helpers — shipped |

#### Scope

- Resend provider adapter + `sendOutboxRow`.
- Dry-run (zero HTTP, mark `sent`, log template + outbox id only — **no PII/secrets**) when `RESEND_API_KEY` is blank, or `EMAIL_DRY_RUN=true`, or `VERCEL_ENV=preview` unless `EMAIL_DRY_RUN=false`.
- Env **names** only: `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_DRY_RUN` (Owner decision 3).

#### Acceptance criteria

- [ ] Dry-run advances `queued` → `sent` with zero HTTP calls.
- [ ] Live mode invokes provider once and records `last_error` on failure.
- [ ] Logs never include secrets or full bodies.
- [ ] Docs: OPERATIONS / SUPABASE_CONFIGURATION env **names** only; CHANGELOG.

#### Expected behavior (tests)

- Dry-run: no HTTP; status `sent`.
- Live failure: `last_error` set; attempts incremented by runner contract (shared with 3B.3).

#### Business rules touched

- Never log secrets or full email bodies.

#### Infra needed

- Env var **names**: `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_DRY_RUN`. Resend on Vercel Hobby (Owner decision 3).

#### Risk / blast radius

- **Medium.**

---

### PR 3B.3 — `pg_cron` outbox runner + retries

**Branch:** `dev/p3-3b3-email-cron`

**Priority:** P0

#### Problem and value

Scheduled delivery on Vercel Hobby without an external worker.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/api/ops/email/route.ts` | Bearer runner (`CRON_SECRET` only) — shipped |
| `supabase/migrations/20261224150000_email_outbox_cron.sql` | `claim_email_outbox` + `earthhitta-email-outbox` — shipped |
| `lib/email/outbox.ts` | `runEmailOutboxBatch`, `clampEmailOutboxBatchSize`, `isEmailOutboxCronAuthorized` — shipped |

#### Scope

- Bearer-protected `GET`/`POST /api/ops/email` (`CRON_SECRET` only — does **not** accept `JOBS_SECRET`).
- Atomic `FOR UPDATE SKIP LOCKED` claim via `claim_email_outbox` (batch clamped 1..10; sets `processing` and increments `attempts` once).
- Retry ≤5 with 60s `run_after` backoff matching `ops_jobs`; `sendOutboxRow` does not double-increment on `processing`.
- `pg_cron` job `earthhitta-email-outbox` every minute using existing vault secret **names** (`earthhitta_site_url`, `earthhitta_cron_secret`).

#### Acceptance criteria

- [ ] Missing/bad bearer returns 401.
- [ ] Concurrent claims do not double-send.
- [ ] 5th failure marks `failed`.
- [ ] Docs: OPERATIONS, CHANGELOG; vault secret **names** only.

#### Expected behavior (tests)

- 401 without bearer; concurrent claim exclusivity; failure → `failed` after 5.

#### Business rules touched

- Matches `ops_jobs` retry/backoff model.

#### Infra needed

- **1 new migration** (`pg_cron`); reuses `CRON_SECRET` and vault secret **names**. Keep batch ≤10 for Vercel Hobby timeout.

#### Risk / blast radius

- **Medium.**

---

### PR 3B.4 — Order confirmation, payment-failed & expired email hooks

**Branch:** `dev/p3-3b4-payment-email-hooks`

**Priority:** P1

#### Problem and value

Buyers get zero notice when payment succeeds, fails, or an unpaid order expires.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/api/razorpay/webhook/route.ts` | `payment.captured` → `enqueueOrderConfirmationEmail`; `payment.failed` → `enqueueOrderPaymentFailedEmail` when still `placed`+`failed` |
| `app/checkout/actions.ts` | Place / fail paths (context; unpaid `place_order` enqueues nothing) |
| `expire_stale_orders` | Best-effort `order_expired` in `20261224160000_expire_stale_orders_email.sql` |
| `lib/email/hooks.ts` | Idempotency keys, payloads, best-effort wrappers |

#### Scope

- Enqueue `order:{id}:confirmation` / template `order_confirmation` on successful `payment.captured` paid update (before shipment queue).
- Enqueue `order:{id}:failed` / template `payment_failed` on `payment.failed` only when the order is still `status='placed'` and `payment_status='failed'` (delayed failed webhooks on cancelled/expired/paid stay silent).
- Enqueue `order:{id}:expired` / template `order_expired` inside `expire_stale_orders` for newly expired unpaid/failed rows only.
- Best-effort enqueue so email errors **never** break webhook/expiry transactions (webhook still 200-acks on those paths; expiry always commits stock restore).

#### Acceptance criteria

- [ ] Duplicate capture webhook enqueues 1 confirmation.
- [ ] Double expiry run enqueues 1 expired email.
- [ ] Unpaid `place_order` sends nothing.
- [ ] Paid orders never receive expired mail.
- [ ] Docs: APPLICATION_WORKFLOWS, OPERATIONS, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Idempotent confirmation / expired keys; no mail on unpaid place; webhook still acks when enqueue fails.

#### Business rules touched

- Paid orders never receive expired mail.

#### Infra needed

- Builds on **3B.1**–**3B.3**. No new env vars.

#### Risk / blast radius

- **Medium** (must not break payment webhook 200 ack).

---

### PR 3B.5 — Shipping/AWB, cancel & return hooks + admin outbox view

**Branch:** `dev/p3-3b5-ship-cancel-return-email`

**Priority:** P1

#### Problem and value

Customers do not receive AWB/cancel/return updates and admins cannot inspect delivery failures.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `lib/ops/jobs.ts` (`bookShipment`) | `enqueueShipmentBookedEmail` after new AWB persist |
| `app/admin/actions.ts` / `app/account/actions.ts` | `enqueueOrderCancelledEmail` after `cancel_order` succeeds |
| `app/admin/orders/actions.ts` | `enqueueOrderReturnedEmail` after `mark_order_returned` succeeds |
| `app/admin/email/page.tsx` + `app/admin/email/actions.ts` | Dedicated outbox desk (shipped; not under operations) |
| `lib/email/admin-outbox.ts` | Status filter + `resend:{sourceId}:{iso}` builders |
| `app/admin/desk-chrome.tsx` | Email nav link → `/admin/email` |

#### Scope

- Enqueue on AWB booked (`order:{id}:shipment` / `shipment_booked`), order cancelled (`order:{id}:cancelled` / `order_cancelled`), order returned (`order:{id}:returned` / `order_returned`).
- Admin outbox at `/admin/email` with zod status filter (`all` / `queued` / `sending`→`processing` / `sent` / `failed`) and admin-only Resend (new row / new idempotency key `resend:{sourceId}:{iso}`).
- Return notice only **after** `mark_order_returned` succeeds (including idempotent already-returned).

#### Acceptance criteria

- [ ] AWB booked enqueues tracking mail.
- [ ] Return mail fires only after `mark_order_returned` succeeds.
- [ ] Non-admin blocked from outbox view / resend.
- [ ] Docs: PAGE_INVENTORY, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- AWB → tracking enqueue; return path gated on 3A.4; non-admin denied.

#### Business rules touched

- Return notice only post-`mark_order_returned` (Owner decision 5).

#### Infra needed

- None beyond **3B.1**–**3B.3**.

#### Risk / blast radius

- **Low** (PII email list strictly admin-only).

---

## Wave 3C — Customer accounts, saved addresses & self-serve (PRs 11–15)

**Status:** Shipped (see [Wave 3C shipped](#wave-3c-shipped-55)). Spec text below is retained as the acceptance record; checkboxes stay historical where still open in the draft, or marked complete when verified on tip.

### PR 3C.1 — `customer_addresses` table, RLS & `/account` CRUD

**Branch:** `dev/p3-3c1-customer-addresses`

**Priority:** P1

#### Problem and value

`app/account/profile/page.tsx` only shows the latest order’s address snapshot and cannot save/edit addresses.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `supabase/migrations/20261224170000_customer_addresses.sql` | `customer_addresses` + `set_default_customer_address` (shipped; hosted also has out-of-band `20261224132042`) |
| `app/account/addresses/page.tsx` + `actions.ts` | CRUD UI (shipped) |
| `lib/validation.ts` | Address / phone validation |

#### Scope

- `customer_addresses(user_id, label, full_name, line1, city, region, postal_code, country, phone, is_default)`.
- Owner-only CRUD RLS; single default per user.
- Phone ≥10 digits (matches checkout / Shiprocket).
- Separate table—never on `profiles` (Owner decision 1).

#### Acceptance criteria

- [x] Owner create/edit/delete/set-default works.
- [x] Another signed-in user sees 0 rows and cannot mutate.
- [x] Phone &lt;10 digits rejected.
- [x] Docs: DATABASE_SCHEMA, PAGE_INVENTORY, APPLICATION_WORKFLOWS, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

**test:db:** owner CRUD; other-user empty/denied; phone validation.

#### Business rules touched

- Phone ≥10 digits; separate table (Owner decision 1).

#### Infra needed

- **1 new migration** + RLS.

#### Risk / blast radius

- **Low.**

---

### PR 3C.2 — Checkout saved-address picker

**Branch:** `dev/p3-3c2-checkout-address-picker`

**Priority:** P1

#### Problem and value

Returning buyers retype full address every checkout.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `components/storefront/checkout-form.tsx` | Form UI (shipped) |
| `app/checkout/page.tsx` / `app/cart/page.tsx` | Load saved addresses (shipped) |
| `app/checkout/actions.ts` | Still submits plain-text snapshot into `place_order` |

#### Scope

- Picker prefills form from `customer_addresses` (auto-selects default).
- Still submits plain-text snapshot into `place_order` (**no FK** on `orders`).
- Coordinate with current storefront styling; open Stitch PRs as they merge (Owner decision 2).

#### Acceptance criteria

- [x] Selecting saved address populates inputs.
- [x] Editing before submit sends edited snapshot.
- [x] `place_order` validation unchanged (₹199 min, stock reservation).
- [x] Docs: APPLICATION_WORKFLOWS, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Prefill / edit-before-submit; validation regressions unchanged.

#### Business rules touched

- Min order ₹199 (`19900`) and stock reservation unchanged.

#### Infra needed

- None beyond **3C.1**.

#### Risk / blast radius

- **Low.**

---

### PR 3C.3 — Wishlist / saved items

**Branch:** `dev/p3-3c3-wishlist`

**Priority:** P2

#### Problem and value

No save-for-later outside the active cart.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `supabase/migrations/20261224180000_wishlist_items.sql` | `wishlist_items` (shipped) |
| `app/account/wishlist/page.tsx` + `actions.ts` | Saved list (shipped) |
| `components/storefront/product-detail.tsx` / `wishlist-button.tsx` | Toggle (shipped) |
| `app/shop/page.tsx` | Heart on cards (shipped) |

#### Scope

- `wishlist_items(user_id, product_id)` unique; owner-only RLS.
- Toggle heart on PDP/shop; `/account/wishlist` with add-to-bag.
- Unpublished products hidden on read.
- Wishlist **never** reserves stock.

#### Acceptance criteria

- [x] Owner add/remove works; other users denied.
- [x] Unpublished item excluded; stock unchanged on wishlist.
- [x] Docs: PAGE_INVENTORY, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Owner add/remove; other-user denied; unpublished excluded; stock unchanged.

#### Business rules touched

- Wishlist never reserves stock.

#### Infra needed

- **1 new migration** + RLS.

#### Risk / blast radius

- **Low.**

---

### PR 3C.4 — Customer return-request intake + admin queue

**Branch:** `dev/p3-3c4-return-requests`

**Priority:** P1

#### Problem and value

Customers have no self-serve way to request a return.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `supabase/migrations/20261224190000_return_requests.sql` | `return_requests` + eligibility / admin RPCs (shipped) |
| `app/account/orders/[id]/page.tsx` + `components/account/return-request-panel.tsx` | Intake UI (shipped) |
| `app/admin/returns/page.tsx` + `actions.ts` | Queue (shipped) |
| `app/admin/desk-chrome.tsx` | Nav (shipped) |
| `mark_order_returned` | From **3A.4** (called once by `complete_return_request`) |
| `lib/returns.ts` | Pure eligibility / transition helpers (shipped) |

#### Scope

- `return_requests(order_id, user_id, reason, status open\|approved\|rejected\|completed, created_at)`.
- Customer inserts only for own `paid` + `delivered` orders within **7 days** of delivery; max 1 open request per order.
- Admin queue to approve/reject/complete; completion wires to `mark_order_returned` (**3A.4**).
- Stock restored only on admin-confirmed `mark_order_returned`.

#### Acceptance criteria

- [x] Unpaid / expired / undelivered / &gt;7d / other-user order rejected.
- [x] Duplicate open request rejected.
- [x] Admin approve/complete calls `mark_order_returned` once.
- [x] Docs: BUSINESS_LOGIC, PAGE_INVENTORY, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

**test:db:** eligibility matrix; duplicate open; complete → RPC once.

#### Business rules touched

- 7-day delivered window; stock restore only via **3A.4** (Owner decision 5).

#### Infra needed

- **1 new migration** + RLS. Depends on **3A.4**.

#### Risk / blast radius

- **Medium.**

---

### PR 3C.5 — “Pay again” for unpaid/failed `placed` orders before 30-min expiry

**Branch:** `dev/p3-3c5-pay-again`

**Priority:** P0

#### Problem and value

Failed payments stay `placed` for 30 min with no way for the customer to retry payment without abandoning stock.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/account/orders/[id]/page.tsx` + `components/account/pay-again-button.tsx` | “Pay again” control (shipped) |
| `app/checkout/actions.ts` (`resumeOrderPayment`) / `lib/payments/razorpay.ts` / `open-checkout.ts` / `pay-again.ts` | Resume create / stamp / open (shipped; no dedicated Razorpay order route) |
| `lib/queries/account.ts` | Order fields (`razorpay_order_id`, payment/status, `expired_at`) |

#### Scope

- Show “Pay again” on own `placed` + `unpaid`\|`failed` order with `expired_at is null` and age &lt;30m.
- Reuse existing unpaid `razorpay_order_id` when present under the 30-min expiry window (via service client)—Owner decision 6.
- Zero extra stock decrement.
- Guard double-click so a second Razorpay order is not created when one already exists.

#### Acceptance criteria

- [x] Expired or ≥30m order refused; paid order hides button.
- [x] Stock count unchanged on retry.
- [x] Race with expiry still hits webhook refund-required path.
- [x] Docs: APPLICATION_WORKFLOWS, BUSINESS_LOGIC, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Eligibility matrix; stock unchanged; reuse existing `razorpay_order_id`; race with expiry.

#### Business rules touched

- ₹199 min and stock already enforced on original `place_order`.

#### Infra needed

- Existing Razorpay env var **names** only. No new secrets.

#### Risk / blast radius

- **High** commerce (avoid duplicate Razorpay orders on double-click).

---

## Wave 3D — Storefront discovery, search & engagement (PRs 16–20)

**Status:** Shipped (see [Wave 3D shipped](#wave-3d-shipped-55)). Spec text below is retained as the acceptance record; checkboxes stay historical where still open in the draft, or marked complete when verified on tip.

### PR 3D.1 — `/shop` collection facet, in-stock filter & pagination polish

**Branch:** `dev/p3-3d1-shop-facets`

**Priority:** P1

#### Problem and value

`/shop` supports `q`, `ritual`, `sort`, but collection filtering only works on `/shop/[slug]` and there is no in-stock filter.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/shop/page.tsx` | Facets UI |
| `lib/catalog.ts` (`shopQuery`) | Param parsing |
| `lib/queries/catalog.ts` (`listCatalog`) | Query |
| `tests/features/shop-search.test.ts` | Helpers |
| Open Stitch [#17](https://github.com/raghavrallan/EARTHHITTA/pull/17) | Coordinate as it merges (Owner decision 2) |

#### Scope

- Add collection facet + `in_stock` toggle on `/shop`.
- Preserve all active params in pagination links; clear empty-state reset.
- Published-only via RLS + query; no pricing changes.

#### Acceptance criteria

- [x] Unknown ritual/sort/collection fall back cleanly; wildcard chars stay stripped.
- [x] Pagination preserves facets; unpublished products never appear.
- [x] Docs: PAGE_INVENTORY, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Facet fallbacks; pagination param preservation; unpublished never listed. (`shop-facets` is `tested` via [#110](https://github.com/raghavrallan/EARTHHITTA/pull/110).)

#### Business rules touched

- Published-only; no pricing changes.

#### Infra needed

- None.

#### Risk / blast radius

- **Low.**

---

### PR 3D.2 — Verified-buyer review tightening + moderation polish

**Branch:** `dev/p3-3d2-verified-reviews`

**Priority:** P1

#### Problem and value

`submit_review` (`20261206180000_*`) accepts any non-cancelled order (including unpaid/expired); desk shows minimal order context.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| New migration | Replace `submit_review` / update `list_reviews` **(new)** |
| `app/admin/reviews/page.tsx` | Order/payment context |
| `components/storefront/product-detail.tsx` | Review form / verified flag |
| `delete_review` | Keep hard delete (Owner decision / Phase 1) |

#### Scope

- Tighten `submit_review` to `payment_status = 'paid'` only (Owner decision 6).
- Expose verified-buyer flag in `list_reviews`.
- Show order/payment context on `/admin/reviews`.
- Keep `delete_review` hard-delete; never weaken RLS.

#### Acceptance criteria

- [x] Unpaid/expired buyer rejected; paid buyer succeeds once per product. PDP `canReview` is scoped to the signed-in `user_id`.
- [x] Deleted review excluded from public averages.
- [x] Docs: BUSINESS_LOGIC, FEATURE_MAP, CHANGELOG, DATABASE_SCHEMA.

#### Expected behavior (tests)

**test:db:** unpaid/expired rejected; paid once; delete excludes from averages. (`reviews` is `tested` via [#112](https://github.com/raghavrallan/EARTHHITTA/pull/112).)

#### Business rules touched

- 1 review per user per product; paid-only; hard delete (Owner decision 6).

#### Infra needed

- **1 new migration** (replace functions; never edit old migration files): `20261224200000_verified_buyer_reviews.sql`.

#### Risk / blast radius

- **Medium.** Commerce RPC + RLS grants on `submit_review` / `list_reviews`; storefront PDP review list + form gating; admin `/admin/reviews` select joins to `orders`/`order_items` under existing admin RLS. No hosted Supabase apply in this PR.

---

### PR 3D.3 — Ritual-pairing recommendations on PDP

**Branch:** `dev/p3-3d3-ritual-companions`

**Priority:** P2

#### Problem and value

`listCompanionProducts` (`lib/queries/catalog.ts`) only picks same-collection top-3 instead of matching ritual pairings.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `lib/queries/catalog.ts` | Ranking |
| `components/storefront/product-detail.tsx` | Render |
| Open Stitch [#21](https://github.com/raghavrallan/EARTHHITTA/pull/21) | Coordinate as it merges (Owner decision 2) |

#### Scope

- Rank same-`ritual` published products first, then same collection, capped at 3, excluding self.

#### Acceptance criteria

- [x] Always ≤3 published items; never includes current product.
- [x] Ritual matches rank ahead of fallback collection items.
- [x] Docs: FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Cap 3; exclude self; ritual-before-collection ordering. (`ritual-companions` is `tested` via [#114](https://github.com/raghavrallan/EARTHHITTA/pull/114).)

#### Business rules touched

- Published-only.

#### Infra needed

- None.

#### Risk / blast radius

- **Low.**

---

### PR 3D.4 — Newsletter admin list, CSV export & unsubscribe

**Branch:** `dev/p3-3d4-newsletter-admin`

**Priority:** P1

#### Problem and value

`newsletter_subscribers` has admin select RLS (ADMIN_ROADMAP 3.6) but no desk view and no unsubscribe path.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `supabase/migrations/20261224210000_newsletter_unsubscribe.sql` | `unsubscribed_at` (shipped) |
| `app/admin/newsletter/page.tsx` + `export/route.ts` | List + CSV (shipped) |
| `app/api/newsletter/unsubscribe/route.ts` | Signed-token (shipped) |
| `lib/newsletter.ts` | HMAC helpers + CSV builder (shipped) |
| `app/admin/desk-chrome.tsx` | Nav |
| `app/api/newsletter/route.ts` / `app/actions.ts` | Preserve duplicate “already joined” |

#### Scope

- `/admin/newsletter` list + admin-only CSV export (`requireAdmin()` on PII export).
- Signed-token unsubscribe route setting `unsubscribed_at`.
- Preserve duplicate subscribe behavior without weakening insert RLS.
- Lowercased unique email unchanged.

#### Acceptance criteria

- [x] Non-admin blocked from list/CSV.
- [x] Valid signed token unsubscribes; tampered token returns 400.
- [x] Duplicate subscribe behaves cleanly.
- [x] Docs: PAGE_INVENTORY, AUTH, FEATURE_MAP, CHANGELOG; env **names** only (`NEWSLETTER_UNSUBSCRIBE_SECRET`).

#### Expected behavior (tests)

- Non-admin denied; token happy/tamper paths; duplicate subscribe. (`newsletter-admin` is `tested` via [#116](https://github.com/raghavrallan/EARTHHITTA/pull/116).)

#### Business rules touched

- Lowercased unique email; `requireAdmin()` on PII export.

#### Infra needed

- **1 new migration** (`20261224210000_newsletter_unsubscribe.sql`); env **names** `NEXT_PUBLIC_SITE_URL` + `NEWSLETTER_UNSUBSCRIBE_SECRET` (never a value).

#### Risk / blast radius

- **Low.**

---

### PR 3D.5 — Contact / apothecary inquiry form + rate limit + admin inbox

**Branch:** `dev/p3-3d5-inquiries`

**Priority:** P2

#### Problem and value

No structured customer support/inquiry intake.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `supabase/migrations/20261224220000_inquiries.sql` | `inquiries` + `inquiry_attempts` + RPCs (shipped) |
| `app/contact/page.tsx` + `actions.ts` | Public form (shipped) |
| `app/admin/inquiries/page.tsx` + `actions.ts` | Inbox (shipped) |
| `lib/inquiries.ts` | Pure helpers (shipped) |
| `app/admin/desk-chrome.tsx` | Nav |
| Optional | Outbox ack email via **3B** — **not shipped** (no inquiry template in the 3B outbox set) |

#### Scope

- `inquiries(id, name, email, order_number, message, status open\|resolved, created_at)`.
- Rate-limited public insert (follow `place_order` / `check_order_rate_limit` precedent in `20261209200000_*`).
- Admin inbox to view/resolve; optional outbox ack email.
- Anon/customer cannot select `inquiries`.

#### Acceptance criteria

- [x] Valid submit inserts; over-limit rejected.
- [x] Anon/customer cannot select; admin reads and marks resolved.
- [x] Docs: PAGE_INVENTORY, DATABASE_SCHEMA, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Insert OK; rate-limit reject; RLS denials; admin resolve. (`inquiries` is `tested` via [#119](https://github.com/raghavrallan/EARTHHITTA/pull/119).)

#### Business rules touched

- None beyond spam protection (5 / 10 min per derived IP key and per email key; caller-supplied `p_rate_key` ignored).

#### Infra needed

- **1 new migration** + RLS (`20261224220000_inquiries.sql`).

#### Risk / blast radius

- **Medium** (spam if rate limit missing).

---

## Wave 3E — Inventory ledger, promotions & checkout guardrails (PRs 21–25)

**Status:** Shipped (see [Wave 3E shipped](#wave-3e-shipped-55)). Spec text below is retained as the acceptance record.

### PR 3E.1 — Immutable `stock_ledger` wired into all stock movers

**Branch:** `dev/p3-3e1-stock-ledger`

**Priority:** P0

#### Problem and value

`products.stock` is overwritten in place with zero audit trail (ADMIN_ROADMAP 3.8).

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `supabase/migrations/20261224230000_stock_ledger.sql` | `stock_ledger` + mover wires + `admin_adjust_product_stock` (shipped) |
| `lib/stock-ledger.ts` | Pure helpers (shipped) |
| `app/admin/actions.ts` (`saveProduct`) | Admin stock save → ledger `adjust` |
| `app/admin/products/page.tsx` | Formulations desk (roadmap “catalog”) |

#### Scope

- Append-only `stock_ledger(id, product_id, delta, reason, order_id, actor, created_at)` with `reason in ('place','cancel','expire','return','adjust','bulk')`.
- Written atomically inside each RPC and admin stock save.
- Service-role / definer write only; admin-select RLS.
- Direct client insert/update/delete denied.

#### Acceptance criteria

- [x] Every place/cancel/expire/return/adjust inserts exact delta row in same txn.
- [x] Direct client insert/update/delete denied.
- [x] Docs: DATABASE_SCHEMA, BUSINESS_LOGIC, OPERATIONS, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

**test:db (`pnpm test:db`):** each mover writes exact delta; client writes denied. (`stock-ledger` is `tested` via [#123](https://github.com/raghavrallan/EARTHHITTA/pull/123).)

#### Business rules touched

- Stock transitions remain atomic.

#### Infra needed

- **1 new migration** + updated RPCs (new file; never edit old migrations). Local/CI until owner applies on hosted.

#### Risk / blast radius

- **High** commerce.

---

### PR 3E.2 — Bulk publish & stock adjust on `/admin/products`

**Branch:** `dev/p3-3e2-bulk-catalog`

**Priority:** P1

#### Problem and value

Formulations desk only edits one product at a time (ADMIN_ROADMAP 3.10).

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/admin/products/page.tsx` | Multi-select UI (not `app/admin/catalog/`) |
| `components/admin/bulk-catalog-panel.tsx` | Confirmation + actions (shipped) |
| `lib/bulk-catalog.ts` | Strict stock/id validation (shipped) |
| `app/admin/actions.ts` | `bulkPublishProducts` / `bulkArchiveProducts` / `bulkSetProductStock` |

#### Scope

- Multi-select publish/archive and bulk stock set with confirmation listing affected product names.
- Every stock delta writes `stock_ledger` with `reason = 'bulk'` (via `admin_adjust_product_stock`; zero-delta skips ledger).
- Stock ≥0; FK archive-on-delete preserved.

#### Acceptance criteria

- [x] Bulk archive/publish updates selected rows only.
- [x] Negative stock rejected; ledger rows written; non-admin denied.
- [x] Docs: PAGE_INVENTORY, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Bulk update selected only; negative rejected; ledger rows; non-admin denied. (`bulk-catalog` is `tested` via [#126](https://github.com/raghavrallan/EARTHHITTA/pull/126).)

#### Business rules touched

- Stock ≥0; archive-on-delete preserved.

#### Infra needed

- Depends on **3E.1**.

#### Risk / blast radius

- **Medium.**

---

### PR 3E.3 — `discount_codes` in `quote_amounts` & `place_order` (respect ₹199 min)

**Branch:** `dev/p3-3e3-discount-codes`

**Priority:** P0

#### Problem and value

No coupon/promo support, and any discount must be computed in SQL so totals match Razorpay (ADMIN_ROADMAP 3.11).

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `supabase/migrations/20261225000000_discount_codes.sql` | `discount_codes`, `discount_redemptions`, 4-arg `quote_amounts`, 9-arg `place_order` (shipped) |
| `lib/discounts.ts` | Normalize / compute / `mapDiscountError` (shipped) |
| `app/checkout/actions.ts` | Pass code into RPC / surface errors |
| `lib/payments/razorpay.ts` | Amount must match SQL total |

#### Scope

- SQL-enforced fixed/percent codes with active window, `max_uses`, `per_user_limit`, and min subtotal.
- Single code per order (**no stacking**).
- Atomic usage increment inside `place_order`.
- Post-discount order total must remain ≥ **19900** paise (Owner decision 4).
- Never edit catalog dummy prices.
- RLS: admin write; no public listing of codes; `REVOKE ALL FROM anon`.

#### Acceptance criteria

- [x] Invalid/expired/exhausted/per-user-exceeded code rejected.
- [x] Discount applied server-side matches Razorpay amount.
- [x] Post-discount total &lt; `19900` rejected; client cannot forge discount.
- [x] Docs: BUSINESS_LOGIC, DATABASE_SCHEMA, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

**test:db:** rejection matrix; SQL total = Razorpay amount; forge attempts fail; min total enforced. (`discount-codes` is `tested` via [#128](https://github.com/raghavrallan/EARTHHITTA/pull/128).)

#### Business rules touched

- Dummy prices untouched; post-discount total ≥ `19900`; single code, no stacking (Owner decision 4).

#### Infra needed

- **1 new migration** + RLS. Local/CI until owner applies on hosted.

#### Risk / blast radius

- **High** commerce.

---

### PR 3E.4 — Admin promo CRUD + usage limits

**Branch:** `dev/p3-3e4-promo-desk`

**Priority:** P1

#### Problem and value

Operators need to create/disable promo codes without SQL.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/admin/promos/page.tsx` | Desk list + create/edit (shipped) |
| `app/admin/promos/actions.ts` | `createPromoCode` / `updatePromoCode` / `togglePromoCodeActive` (shipped) |
| `lib/promo-desk.ts` | Strict form validation + IST datetime-local (shipped) |
| `app/admin/desk-chrome.tsx` | Promos nav |

#### Scope

- `/admin/promos` create/edit/toggle active for `discount_codes` (code, type, value, max_uses, per_user_limit, starts_at/ends_at, min_subtotal_paise) + live redemption count.

#### Acceptance criteria

- [x] Admin CRUD works; duplicate code rejected cleanly; non-admin denied.
- [x] Docs: PAGE_INVENTORY, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Admin CRUD; duplicate rejected; non-admin denied. (`promo-desk` is `tested` via [#130](https://github.com/raghavrallan/EARTHHITTA/pull/130).)

#### Business rules touched

- Same as **3E.3**.

#### Infra needed

- Depends on **3E.3**.

#### Risk / blast radius

- **Low.**

---

### PR 3E.5 — Cart & checkout stock/promo UX guardrails

**Branch:** `dev/p3-3e5-checkout-promo-ux`

**Priority:** P1

#### Problem and value

Cart/checkout can surprise buyers at submit when stock, min-order, or promo validation fails.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `lib/checkout-ux.ts` | `evaluateCartLineIssues` / `evaluateCheckoutGate` (shipped) |
| `components/storefront/checkout-form.tsx` | Promo input + submit gate + `cartSnapshotKey` |
| `app/cart/page.tsx` / `components/storefront/cart-editor.tsx` / `bag-quote.tsx` | Stock / qty surfacing |
| `lib/queries/commerce.ts` (`getCart`) | `published` + live `stock` |
| `app/checkout/actions.ts` (`previewCheckoutQuote`) | Live 4-arg `quote_amounts` |
| `quote_amounts` / `place_order` | Live quote (from **3E.3**) |

#### Scope

- Promo code input calling live `quote_amounts` (post-**3E.3** signature).
- Disable place button below ₹199 min with SQL-matching message.
- Surface unpublished/low-stock line errors before Razorpay opens; no silent quantity truncation.
- Qty 1–10 and ₹199 min unchanged.

#### Acceptance criteria

- [x] Below-min disables submit; valid code updates live quote.
- [x] Bad code shows inline error without losing form state.
- [x] Out-of-stock line blocks Razorpay init.
- [x] Docs: APPLICATION_WORKFLOWS, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Below-min disable; live quote; bad code inline; OOS blocks Razorpay. (`checkout-promo-ux` is `tested` via [#132](https://github.com/raghavrallan/EARTHHITTA/pull/132).)

#### Business rules touched

- Qty 1–10 and ₹199 min unchanged.

#### Infra needed

- Depends on **3E.3**.

#### Risk / blast radius

- **Low.**

---

## Wave 3F — Admin CMS, settings, customer desk & reporting (PRs 26–30)

**Status:** Shipped (see [Wave 3F shipped](#wave-3f-shipped-55)). Spec text below is retained as the acceptance record.

### PR 3F.1 — `store_settings` sanctuary/footer/newsletter copy editors

**Branch:** `dev/p3-3f1-settings-copy`

**Priority:** P1

#### Problem and value

`store_settings` already has `sanctuary_*`, `footer_*`, `newsletter_*` columns (`20261206180000_*`) read by `lib/queries/home.ts` and `lib/queries/frame.ts`, but `/admin/settings` omits them (ADMIN_ROADMAP 2.3).

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/admin/settings/page.tsx` | Sanctuary / Newsletter / Footer form sections (shipped) |
| `app/admin/actions.ts` (`saveSettings`) | Persist (not a separate `settings/actions.ts`) |
| `lib/validation.ts` (`settingsFormSchema`, `settingsWrite`) | Optional copy fields; omit when not provided (shipped) |

#### Scope

- Add form fields + zod validation for sanctuary/footer/newsletter copy.
- Keep `currency` non-writable.
- Announcement `{{minimum_order}}` intact.

#### Acceptance criteria

- [x] Admin save updates storefront home/footer.
- [x] `currency` cannot be overwritten.
- [x] Docs: PAGE_INVENTORY, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Settings save reflects on home/footer; currency protected; announcement token intact. (`settings-copy` is `tested` via [#135](https://github.com/raghavrallan/EARTHHITTA/pull/135).)

#### Business rules touched

- `currency` read-only.

#### Infra needed

- None.

#### Risk / blast radius

- **Low.**

---

### PR 3F.2 — Home botanicals, craft steps & editorial CMS editors

**Branch:** `dev/p3-3f2-home-cms`

**Priority:** P1

#### Problem and value

Admin write RLS already exists for `botanicals`, `craft_steps`, and `editorial_pages` (ADMIN_ROADMAP 3.12), but there is no desk UI.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/admin/content/page.tsx` | Desk tabs + list/edit (shipped) |
| `app/admin/content/actions.ts` | CRUD actions (shipped) |
| `lib/content-cms.ts` | Strict slug/sort validation + error map (shipped) |
| `components/admin/content-forms.tsx` | Create/edit/delete forms (shipped) |
| `app/admin/desk-chrome.tsx` | Content nav (shipped) |

#### Scope

- Admin CRUD dialogs/pages matching journal save patterns; validate slugs/sort order; keep anon read-only.

#### Acceptance criteria

- [x] Admin edits reflect on home; non-admin writes denied by RLS.
- [x] Docs: PAGE_INVENTORY, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Admin write → home reflects; non-admin denied. (`home-cms` is `tested` via [#137](https://github.com/raghavrallan/EARTHHITTA/pull/137).)

#### Business rules touched

- None.

#### Infra needed

- None (tables/policies already exist).

#### Risk / blast radius

- **Low.**

---

### PR 3F.3 — Customer detail page, orders deep-link & admin-only notes

**Branch:** `dev/p3-3f3-customer-detail`

**Priority:** P1

#### Problem and value

`/admin/customers` has no detail view, no click-through to a customer's orders, and no internal notes (ADMIN_ROADMAP 2.4 / 3.7).

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `supabase/migrations/20261225010000_customer_notes.sql` | `customer_notes` + admin-only RLS (shipped) |
| `lib/customer-notes.ts` | UUID parse, note Zod, orders deep-link, error map (shipped) |
| `app/admin/customers/page.tsx` | Link to detail (shipped) |
| `app/admin/customers/[id]/page.tsx` | Detail + notes timeline (shipped) |
| `app/admin/customers/[id]/actions.ts` | `addCustomerNote` / `deleteCustomerNote` (shipped) |
| `set_customer_role` | Unchanged |

#### Scope

- `/admin/customers/[id]` with profile summary, link to `/admin/orders?q=<email>`, and separate `customer_notes` table with admin-only RLS (**never** on `profiles`, which has self-select—Owner decision 1).
- `set_customer_role` unchanged.

#### Acceptance criteria

- [x] Admin reads/writes notes; customer session cannot select `customer_notes`.
- [x] `set_customer_role` unchanged.
- [x] Docs: PAGE_INVENTORY, AUTH, DATABASE_SCHEMA, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

**test:db:** admin notes R/W; customer denied; role RPC regression. (`customer-detail` is `tested` via [#139](https://github.com/raghavrallan/EARTHHITTA/pull/139).)

#### Business rules touched

- `set_customer_role` unchanged; notes never on `profiles`.

#### Infra needed

- **1 new migration** + RLS. Local/CI until owner applies on hosted.

#### Risk / blast radius

- **Medium** if notes ever touched `profiles`—keep separate table.

---

### PR 3F.4 — `Asia/Kolkata` IST reporting window

**Branch:** `dev/p3-3f4-ist-reporting`

**Priority:** P2

#### Problem and value

`dashboardRange`, `windowBounds`, and `ordersDateIsoBounds` in `app/admin/desk.ts` bound civil days in UTC `Z` (ADMIN_ROADMAP 1.14; open [BUGS.md](../BUGS.md) item).

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/admin/desk.ts` | `istCalendarDay` / IST bounds helpers (shipped) |
| `app/admin/page.tsx` | Dashboard From/To `(IST)` (shipped) |
| `app/admin/orders/page.tsx` + export | Filter + CSV Date column (shipped) |
| `app/admin/customers/[id]/page.tsx` | Last order IST civil day (shipped) |

#### Scope

- Compute day boundaries in `Asia/Kolkata` (`UTC+5:30`) consistently across dashboard, orders filter, and CSV export.
- Note one-time historical bar shift in `docs/audit/CHANGELOG.md` **when this PR ships** (not in this phase-spec PR).
- Revenue eligibility unchanged except returned exclusion already required by **3A.4**.

#### Acceptance criteria

- [x] Order at 01:00 IST (`19:30 UTC` prior day) lands on the IST calendar day in dashboard + orders + CSV.
- [x] Open BUGS row closed when shipped.
- [x] Docs: BUGS, ISSUES_AND_RESOLUTIONS, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- IST day boundary fixture across dashboard/orders/CSV helpers. (`ist-reporting` is `tested` via [#141](https://github.com/raghavrallan/EARTHHITTA/pull/141).)

#### Business rules touched

- Revenue eligibility: `payment_status = 'paid'` AND `status <> 'cancelled'` AND not returned per **3A.4**.

#### Infra needed

- None.

#### Risk / blast radius

- **Low** (one-time historical bar shift—document in CHANGELOG when shipping).

---

### PR 3F.5 — Desk phone layout, a11y labels & orphan `product-images` cleanup

**Branch:** `dev/p3-3f5-desk-phone-a11y`

**Priority:** P1

#### Problem and value

Desk nav/tables clip on phones, repeated "Edit" buttons lack accessible names (ADMIN_ROADMAP 1.12/1.13), and unreferenced `product-images` uploads accumulate.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/admin/desk-chrome.tsx` | Responsive wrapping nav (shipped) |
| `app/admin/orders/page.tsx` | Stacked mobile cards + `orderRowActionLabel` (shipped) |
| `app/admin/products/page.tsx` + `bulk-catalog-panel.tsx` | Single edit `FormulationDialog` + `productRowActionLabel` (shipped) |
| `app/admin/operations/page.tsx` + `operations-inventory.tsx` | Mobile layout + orphan scan UI (shipped) |
| `lib/orphan-media.ts` / `lib/orphan-media-scan.ts` | Orphan helpers + scan (shipped) |
| `app/admin/actions.ts` (`deleteOrphanMedia`) | Confirmed orphan delete (shipped) |

#### Scope

- Responsive wrapping nav + stacked mobile order actions.
- Unique `aria-label`s including row name.
- Admin-only scan + confirmed delete for unreferenced objects under `products/` and `journal/` in `product-images`.
- Bucket rules unchanged: public-read, admin-write, 5 MB, jpeg/png/webp/avif only.

#### Acceptance criteria

- [x] Unique button labels on formulations/orders.
- [x] Orphan scan never deletes any URL referenced by `products` or `journal_posts`.
- [x] Non-admin denied.
- [x] Docs: PAGE_INVENTORY, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Unique labels; orphan safety; non-admin denied. (`desk-phone-a11y` is `tested` via [#143](https://github.com/raghavrallan/EARTHHITTA/pull/143).)

#### Business rules touched

- `product-images` constraints unchanged.

#### Infra needed

- Existing `product-images` bucket + `SUPABASE_SERVICE_ROLE_KEY` env **name**.

#### Risk / blast radius

- **Medium** (accidental media delete).

---

## Wave 3G — Security, performance, a11y & release readiness (PRs 31–36)

**Status:** Shipped (see [Wave 3G shipped](#wave-3g-shipped-66)). Spec text below is retained as the acceptance record; checkboxes stay historical.

### PR 3G.1 — Security headers, CSP, redirect & CSRF audit

**Branch:** `dev/p3-3g1-security-headers`

**Priority:** P0

#### Problem and value

*(Pre-ship)* `next.config.ts` and `vercel.json` defined zero security headers/CSP. **Shipped:** `lib/security-headers.ts` + `next.config.ts` `headers()` with enforceable CSP.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `next.config.ts` | Headers |
| `proxy.ts` | Redirect allow-list / session |
| `vercel.json` | Confirm ignoreCommand preserved; headers preferably via Next config for Hobby |
| `docs/SECURITY.md` | **(new)** preferred—avoid editing `docs/OPERATIONS.md` if devops #68 is still open when this PR lands |

#### Scope

- Add `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options` + CSP allowing Razorpay Checkout.js, Supabase, and allowed image hosts (report-only first if needed).
- Verify `next` redirect allow-list and bearer/HMAC guards.
- Skip leaked-password protection (Pro).

#### Acceptance criteria

- [ ] HTML responses include security headers.
- [ ] Open-redirect attempts rejected.
- [ ] Razorpay/Supabase assets load without CSP block.
- [ ] Docs: SECURITY (new) and/or OPERATIONS; CHANGELOG; no secrets.

#### Expected behavior (tests)

- Headers present on HTML; open-redirect rejected; CSP does not block Checkout.js / Supabase / allow-listed images.

#### Business rules touched

- Skip leaked-password protection.

#### Infra needed

- `next.config.ts` headers (Vercel Hobby compatible).

#### Risk / blast radius

- **Medium** (over-strict CSP can break checkout).

---

### PR 3G.2 — Full RLS & `SECURITY DEFINER` audit + negative DB tests

**Branch:** `dev/p3-3g2-rls-audit`

**Priority:** P0

#### Problem and value

Phase 3 introduces 8+ new tables/RPCs; any tenancy or `search_path` slip is a release blocker.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `tests/commerce.mjs` | Extend `pnpm test:db` |
| `supabase/migrations/*` | All Phase 3 tables/RPCs |

#### Scope

- Extend `pnpm test:db` with anon/auth/other-user negative tests for: `email_outbox`, `order_refund_notes`, `customer_addresses`, `wishlist_items`, `return_requests`, `stock_ledger`, `discount_codes`, `discount_redemptions`, `inquiries`, `customer_notes`, and `mark_order_returned`.
- Verify fixed `search_path` and revoked `PUBLIC` execute on every `SECURITY DEFINER` function.
- Runs **last** across all new Phase 3 tables/RPCs.
- Never weaken RLS.

#### Acceptance criteria

- [ ] `pnpm test:db` passes with explicit denial assertions for every new table and RPC.
- [ ] Docs: TESTING_STRATEGY / FEATURE_MAP / CHANGELOG as needed.

#### Expected behavior (tests)

- Explicit denial assertions for every new table/RPC; search_path + PUBLIC revoke checks.

#### Business rules touched

- Never weaken RLS.

#### Infra needed

- Existing CI local Supabase.

#### Risk / blast radius

- **High** if skipped—hard release gate.

---

### PR 3G.3 — Storefront mobile, keyboard & a11y audit

**Branch:** `dev/p3-3g3-storefront-a11y`

**Priority:** P1

#### Problem and value

Storefront forms/controls across shop, PDP, cart, checkout, and account need a consistent keyboard/focus/label pass.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/shop/page.tsx` | Facets / grid |
| `components/storefront/*` | Controls |
| `app/cart/page.tsx` | Qty editors |
| `app/checkout/page.tsx` | Form |
| `app/account/*` | Account flows |

#### Scope

- Fix unlabeled inputs/buttons, logical focus order, dialog focus traps, and image `alt` coverage without altering the visual system.

#### Acceptance criteria

- [ ] Critical flows (shop → PDP → cart → checkout → account) keyboard-navigable with zero unlabeled interactive controls.
- [ ] Docs: CHANGELOG / FEATURE_MAP as needed.

#### Expected behavior (tests)

- Keyboard path assertions / a11y checks on critical controls.

#### Business rules touched

- None.

#### Infra needed

- None.

#### Risk / blast radius

- **Low.**

---

### PR 3G.4 — Core Web Vitals, brand icons/favicon, image sizing & caching on Vercel Hobby

**Branch:** `dev/p3-3g4-cwv-caching`

**Priority:** P1

#### Problem and value

Botanical imagery drives LCP and Hobby function/bandwidth quotas need protection. The shipped tab icon is still the default Next.js “N” (`app/favicon.ico`), which reads as unbranded on every browser tab and home-screen bookmark.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `next.config.ts` | Images / cache |
| `components/storefront/*` (`Photo`) | `sizes` / `priority` |
| `scripts/vercel-ignore.sh` | Keep intact |
| Public catalog/home pages | Segment caching |
| `app/favicon.ico` | Exists today (default Next.js “N”)—**replace** |
| `app/icon.svg` or `app/icon.png` | **(new/replaced)** App Router metadata icon |
| `app/apple-icon.png` | **(new)** Apple touch icon |

#### Scope

- Tune `sizes`/`priority` on LCP hero images.
- Audit dynamic vs cached segments (**never** cache personalized cart/checkout/account).
- Keep `scripts/vercel-ignore.sh` intact; zero extra always-on services.
- Stay on Vercel Hobby.
- Replace the default Next.js “N” favicon with Earthhitta botanical apothecary brand icons (`app/icon.svg` / `app/icon.png`, `app/favicon.ico`, `app/apple-icon.png`) matching the Earthhitta brand mark and palette.

#### Acceptance criteria

- [ ] Build passes with `cacheComponents` / `partialPrefetching` as configured.
- [ ] Cart/account stay dynamic; hero images use allow-listed hosts.
- [ ] `/favicon.ico` and the browser tab icon render the Earthhitta brand icon after `pnpm build` + browser check—**zero** default Next.js “N” icon.
- [ ] Docs: DEPLOYMENT_GUIDE / OPERATIONS / CHANGELOG / PAGE_INVENTORY as touched when that PR ships.

#### Expected behavior (tests)

- Build green; dynamic segments for cart/account; image host allow-list.
- **Verification:** `pnpm build` + browser check that `/favicon.ico` and the tab icon show the Earthhitta brand mark (not the Next.js “N”).

#### Business rules touched

- Stay on Vercel Hobby. Brand mark/palette must match Earthhitta (reuse storefront wordmark / design tokens—do not invent a second logo language).

#### Infra needed

- Vercel Hobby only. No new env vars.

#### Risk / blast radius

- **Medium** (CWV/caching); favicon swap itself is **low** blast radius but highly visible if the default “N” ships to prod.

---

### PR 3G.5 — Supabase OAuth 2.1 Server consent flow (`/oauth/consent`)

**Branch:** `dev/p3-3g5-oauth-consent`

**Priority:** P1

#### Problem and value

Hosted Supabase Auth OAuth 2.1 Server exposes `/auth/v1/oauth/authorize`, `/auth/v1/oauth/token`, `/auth/v1/.well-known/jwks.json`, and `/auth/v1/.well-known/openid-configuration`, but Earthhitta has no `/oauth/consent` route to approve/deny `authorization_id` requests for third-party apps.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/oauth/consent/page.tsx` | **(new)** Server Component: read `authorization_id`; redirect unauthenticated users to `/login?next=<encoded /oauth/consent?authorization_id=...>`; call `supabase.auth.oauth.getAuthorizationDetails(authorizationId)` via `lib/supabase/server.ts` (already-installed `@supabase/supabase-js` ^2.120.0 + `@supabase/ssr` ^0.12.7); auto-redirect if `data.redirect_url` is returned (pre-approved); else render client app name/URI, requested scopes, and Approve/Deny inside `StoreFrame` + `AuthPanel` |
| `app/oauth/consent/actions.ts` | **(new)** Server Actions `approveOAuthConsent` / `denyOAuthConsent`: validate `authorization_id` with `zod`; require authenticated session; call `approveAuthorization` / `denyAuthorization`; redirect **only** to Supabase-returned `data.redirect_url`; generic error copy on failure |
| `lib/oauth.ts` | **(new)** Pure helpers: `authorization_id` validation, login `next` path building, OIDC scope label formatting, `isValidOAuthRedirectUrl` (`https:` or local `http://localhost` / `http://127.0.0.1`) |
| `lib/navigation.ts` | Ensure `safeNext` preserves `/oauth/consent?authorization_id=...` while still blocking `//`, `\`, and non-`/` values (verified: today allows `/…?query` when the value starts with `/` and is not `//` / `\`) |
| `lib/seo.ts` | Add `/oauth` to `privatePrefixes` so `/oauth/consent` is disallowed in `robots.txt` (`buildRobots()` / `robotsDisallowPaths()`) and always `noindex, nofollow` (`privatePageMetadata` / `privatePath`) |
| `components/auth/auth-panel.tsx` | Reused as-is for consent chrome |
| `app/login/page.tsx` | Reused as-is for the unauthenticated → login → return path |
| `lib/supabase/server.ts` | Session-scoped Supabase client for Auth OAuth consent APIs |

Docs to update **when PR 3G.5 ships** (real paths on this branch): [FEATURE_MAP.md](../features/FEATURE_MAP.md), [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md), [OPERATIONS.md](../OPERATIONS.md), [audit/CHANGELOG.md](../audit/CHANGELOG.md), [PAGE_INVENTORY.md](../PAGE_INVENTORY.md). Also [AUTHENTICATION_AND_AUTHORIZATION.md](../AUTHENTICATION_AND_AUTHORIZATION.md) if the auth surface section is touched.

#### Scope

- Add `/oauth/consent` as a dynamic, uncached auth route that completes Supabase OAuth 2.1 Server consent for a given `authorization_id`.
- Unauthenticated visitors redirect through existing `/login?next=…` (`safeNext` + `loginPath`) and return to consent after sign-in.
- Approve/Deny server actions call Supabase Auth APIs only; never trust a client-supplied redirect URL.
- SEO: `/oauth` in `privatePrefixes`; consent page always `noindex, nofollow`.
- Zero RLS changes, zero migrations, zero new packages, zero new env vars, zero secrets.

#### Acceptance criteria

- [ ] Unauthenticated `/oauth/consent?authorization_id=...` redirects to `/login?next=...` and returns to consent after sign-in.
- [ ] Missing/malformed `authorization_id` shows clean generic error UI (no 500 / stack trace).
- [ ] Valid `authorization_id` auto-redirects when `data.redirect_url` is present, or renders client name/URI/scopes + Approve/Deny.
- [ ] Approve/Deny redirect strictly to Supabase-returned `redirect_url` (never client-supplied); `isValidOAuthRedirectUrl` rejects unsafe schemes.
- [ ] Route stays dynamic + `noindex, nofollow`; `/oauth` appears in `robots.txt` disallow.
- [ ] Zero RLS changes, zero migrations, zero secrets.
- [ ] Docs (when shipping): FEATURE_MAP `oauth-consent` block, PAGE_INVENTORY, DEPLOYMENT_GUIDE / OPERATIONS (hosted Auth Authorization Path note), CHANGELOG; AUTH as touched.

#### Expected behavior (tests)

`tests/features/oauth-consent.test.ts` covering:

- `authorization_id` validation (accept valid; reject missing/malformed).
- `safeNext` round-trip with `/oauth/consent?authorization_id=...` plus open-redirect rejection (`https://`, `//`, `/\`).
- OIDC scope label mapping.
- `isValidOAuthRedirectUrl` (accept `https:` and local `http://localhost` / `http://127.0.0.1`; reject `javascript:`, `data:`, relative).
- `privatePath("/oauth/consent") === true`.
- `robotsDisallowPaths()` contains `/oauth`.

`docs/features/FEATURE_MAP.md` gains an `oauth-consent` block (edited only when the feature PR ships—not in this docs-spec PR).

#### Business rules touched

- Redirect safety (`safeNext`); no service-role key on client/consent path; generic user-facing errors; dynamic/uncached auth routes; RLS untouched.

#### Infra needed

- No migrations, no new env vars, no new packages (reuse `@supabase/supabase-js` ^2.120.0 + `@supabase/ssr` ^0.12.7).
- Hosted Supabase Auth setting (**with owner approval at Phase 3 prod cutover**): set OAuth Server Authorization Path to `/oauth/consent` (`https://www.earthhitta.com/oauth/consent`). Env **names** only in cutover docs—never values.

#### Risk / blast radius

- **Medium** (auth + redirect surface; isolated to `/oauth/consent` and `lib/seo.ts`; zero cart/checkout/RLS impact).

---

### PR 3G.6 — `FEATURE_MAP.md` & docs/changelog parity for release tag

**Branch:** `dev/p3-3g6-docs-parity`

**Priority:** P0

#### Problem and value

Every new Phase 3 feature must have a verified `FEATURE_MAP.md` block + release notes before tagging the major release.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `docs/phases/phase-3.md` | Record final shipped decisions |
| `docs/features/FEATURE_MAP.md` | Blocks for every new feature |
| `docs/BUGS.md` | Close fixed items |
| `docs/audit/CHANGELOG.md` | Release notes (when that PR ships) |
| `docs/DATABASE_SCHEMA.md` | New tables/RPCs |
| `docs/BUSINESS_LOGIC.md` | New rules |
| `docs/OPERATIONS.md` | Email/jobs/headers as shipped |
| `docs/PAGE_INVENTORY.md` | New routes |

#### Scope

- Sync all docs to the 36 shipped PRs; record final owner decisions; verify `tests/check-feature-map.mjs` passes with zero drift; draft release notes (**no secrets**).
- Docs reflect shipped code only.

#### Acceptance criteria

- [ ] `pnpm test:features` + `tests/check-feature-map.mjs` green.
- [ ] Every new table/RPC documented.
- [ ] Release notes drafted without secrets.

#### Expected behavior (tests)

- `pnpm test:features` green; feature-map check zero drift.

#### Business rules touched

- Docs reflect shipped code only.

#### Infra needed

- None.

#### Risk / blast radius

- **Low** (run checklist per wave).

---

## Build order

Build (and merge into `shop-on-supabase`) wave-by-wave. Within a wave, prefer P0 before P1/P2 unless a dependency says otherwise.

1. **Wave 3A** after [#58](https://github.com/raghavrallan/EARTHHITTA/pull/58) for 3A.1 / 3A.3 / 3A.4; 3A.2 and 3A.5 may proceed in parallel once they do not fight order-detail files.
2. **Wave 3B** — schema → provider → cron → hooks → admin view.
3. **Wave 3C** — addresses before checkout picker; **3A.4** before return completion (**3C.4**); pay-again is P0 and may parallelize with addresses if file ownership is clean.
4. **Wave 3D** — coordinate Stitch [#17](https://github.com/raghavrallan/EARTHHITTA/pull/17), [#19](https://github.com/raghavrallan/EARTHHITTA/pull/19)–[#22](https://github.com/raghavrallan/EARTHHITTA/pull/22) as they merge (Owner decision 2); reuse current storefront styling until those land.
5. **Wave 3E** — ledger before bulk; discount SQL before desk/checkout UX.
6. **Wave 3F** — shipped 5/5; mostly independent of 3E; IST reporting CHANGELOG bar shift documented in 3F.4.
7. **Wave 3G** — headers/CSP early enough to catch regressions; **3G.2 last** across new tables/RPCs; **3G.5** (OAuth consent) before release-tag docs; **3G.6** after all feature PRs for the release tag.

Each Phase 3 PR branches off `shop-on-supabase` as `dev/p3-<wave><n>-...`. Do not open parallel merges that edit the same RPC without rebasing onto the previous merged PR.

---

## Testing note (CI triggers)

`.github/workflows/ci.yml` runs on pull requests into **`main`**, **`shop-on-supabase`**, or **`dev/**`**. Phase 3 Dev PRs should target `shop-on-supabase` so the full suite—including `pnpm test:db`—runs on each synchronize. Commerce PRs (**3A.4**, **3C.5**, **3E.1**, **3E.3**, **3G.2**) are blocked on green `test-db`. Feature-map PRs are blocked on `pnpm test:features` / `tests/check-feature-map.mjs`.

---

## Merge gate

Phase 3 does **not** merge to `main` / cut `release/v2.0.0` (or owner-relabeled `v3.0.0`) until all of the following are true:

| Gate | Requirement |
| --- | --- |
| Owner approval | Status is **Approved (owner sign-off 2026-12-24)** for all 36 PRs; Owner decisions below are locked. Auditor sign-off on the spec text is separate. |
| Hosted migrations | Every Phase 3 migration is applied on **hosted** Supabase; **devops confirms**. |
| Owner yes for prod | Owner explicitly yes’s production cutover / `main` merge / release tag. |
| CI green per PR | Per [TESTING_STRATEGY.md](../TESTING_STRATEGY.md) / `.github/workflows/ci.yml`: `lint`, `typecheck`, `build`, `test-features`, `migrations`, `test-db` (aggregate `status-check`). |
| Spec compliance | Diff matches this phase doc’s scope for that PR id; non-goals absent. |
| Docs | BUGS / ISSUES_AND_RESOLUTIONS / FEATURE_MAP / workflows / page inventory / DATABASE_SCHEMA / BUSINESS_LOGIC / OPERATIONS / CHANGELOG as touched by each shipping PR. |
| Security | No weakened RLS; no secrets or `.env` values in docs or commits; **3G.2** green. |
| Business rules | 19900 paise minimum (post-discount inclusive); paid cancel refusal; stock restore exactly once on return; dummy/seed prices unchanged; single discount code; manual refunds only. |
| Release docs | [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md) / [OPERATIONS.md](../OPERATIONS.md) release-tagging workflow followed by devops. |

Each of the 36 PRs is also blocked on merge into `shop-on-supabase` until CI is green and the auditor signs off against this spec.

---

## Owner decisions

Owner sign-off **2026-12-24**. Each call below is **approved by owner 2026-12-24**. There is no open-questions list left in this doc.

1. **Schema shapes:** Separate tables (`email_outbox`, `order_refund_notes`, `customer_addresses`, `wishlist_items`, `return_requests`, `stock_ledger`, `discount_codes`, `discount_redemptions`, `inquiries`, `customer_notes`)—never overload `profiles` or `orders`. *Approved by owner 2026-12-24.*
2. **Design direction:** Reuse current storefront styling for **3C** / **3D** now and coordinate with open Stitch PRs ([#17](https://github.com/raghavrallan/EARTHHITTA/pull/17), [#19](https://github.com/raghavrallan/EARTHHITTA/pull/19)–[#22](https://github.com/raghavrallan/EARTHHITTA/pull/22)) as they merge; [#58](https://github.com/raghavrallan/EARTHHITTA/pull/58) lands before **3A.1** / **3A.3** / **3A.4**. *Approved by owner 2026-12-24.*
3. **Email provider (3B.2):** Resend on Vercel Hobby; env var **names** `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_DRY_RUN` (default `true` on previews). *Approved by owner 2026-12-24.*
4. **Discount × ₹199 minimum (3E.3):** Post-discount order total must remain ≥ `19900` paise (₹199); percent + fixed types; single code per order (no stacking); dummy catalog prices untouched. *Approved by owner 2026-12-24.*
5. **Returns & refunds (3A.3 / 3A.4 / 3C.4):** Customer return requests eligible on own `paid` + `delivered` orders within 7 days; returned orders excluded from revenue (`isPaidRevenueOrder`); Shiprocket RTO sets `shipments.status = 'returned'` and requires admin confirmation via `mark_order_returned` before restoring stock; manual refund notes only (no Razorpay Refund API). *Approved by owner 2026-12-24.*
6. **Reviews (3D.2) & pay-again (3C.5):** Tighten `submit_review` to `payment_status = 'paid'` only; keep hard delete via `delete_review`. Pay-again reuses existing unpaid `razorpay_order_id` when present under the 30-min expiry window. *Approved by owner 2026-12-24.*

---

## Code vs docs conflicts

Wave **3A**, **3B**, **3C**, **3D**, **3E**, **3F**, and **3G** conflicts from the original draft are **resolved** in code (and mirrored in OPERATIONS / BUSINESS_LOGIC / DATABASE_SCHEMA / PAGE_INVENTORY / APPLICATION_WORKFLOWS / SUPABASE_CONFIGURATION / DEPLOYMENT_GUIDE / SECURITY), except the hosted `customer_addresses` version skew below.

| Topic | Code today | Docs / roadmap wording |
| --- | --- | --- |
| Formulations desk path | `/admin/products` (`app/admin/products/page.tsx`, `saveProduct` + bulk actions in `app/admin/actions.ts`) | Older notes say “catalog” |
| Order fulfill/cancel vs refund/return actions | Fulfill/cancel: `app/admin/actions.ts`. Refund notes + `markOrderReturnedAction`: `app/admin/orders/actions.ts` (exists after 3A.3 / 3A.4) | Older drafts assumed one actions module or none |
| Commerce helpers | `app/checkout/actions.ts`, `lib/queries/commerce.ts`, SQL RPCs—**no** `lib/commerce/orders.ts` | Some drafts assumed that module |
| Razorpay create / pay-again | No `app/api/razorpay/order/route.ts`; create + `resumeOrderPayment` live in checkout actions + `lib/payments/{razorpay,pay-again,open-checkout}.ts` (**3C.5**) | Draft allowed a dedicated route; shipped path extends checkout |
| `submit_review` | Paid non-cancelled only (`payment_status = 'paid'` AND `status <> 'cancelled'`) via `20261224200000_verified_buyer_reviews.sql` (**3D.2**) | Resolved — docs match Owner decision 6 |
| Stock ledger / discounts | `stock_ledger` + `admin_adjust_product_stock`; 4-arg `quote_amounts` + 9-arg `place_order`; `/admin/promos`; checkout UX gate (**3E.1–3E.5**) | Resolved — docs match Owner decision 4 |
| Settings copy columns | `/admin/settings` edits `sanctuary_*` / `footer_*` / `newsletter_*` via `settingsFormSchema` / `saveSettings`; `currency` non-writable (**3F.1**) | Resolved |
| Reporting TZ | Asia/Kolkata (`UTC+5:30`) civil days via `istCalendarDay` / `windowBounds` / `ordersDateIsoBounds` (**3F.4**) | Resolved — BUGS 1.14 closed |
| Customer notes / detail | `/admin/customers/[id]` + `customer_notes` admin-only RLS (**3F.3**); never on `profiles` | Resolved — Owner decision 1 |
| Home CMS / desk phone | `/admin/content` CRUD (**3F.2**); responsive desk + orphan cleanup (**3F.5**) | Resolved |
| Security headers | Enforceable CSP + headers via `lib/security-headers.ts` / `next.config.ts` (**3G.1**); `vercel.json` unchanged | Resolved |
| Favicon | Earthhitta `app/favicon.ico` / `icon.svg` / `apple-icon.png` (**3G.4**) | Resolved |
| OAuth consent | `/oauth/consent` + `lib/oauth.ts`; `/oauth` privatePrefixes (**3G.5**) | Resolved |
| Hosted Phase 3 migrations | Hosted has **31** rows (includes out-of-band `20261224132042` for addresses + v2.0.3 **4b** indexes). Repo has **15** Phase 3 migration files through `20261225020000_rls_security_definer_hardening.sql`; `20261224170000` must be reconciled with hosted `20261224132042` before blind push | Owner + `@earthhitta supabase` must approve remaining hosted apply / reconcile (still open for cutover) |
| Account cancel action path | `cancelOrder` lives in `app/account/actions.ts` (storefront cancel); desk uses `cancelOrderAction` in `app/admin/actions.ts` | Older API docs incorrectly listed `cancelOrder` under `app/checkout/actions.ts` (corrected in Wave 3B docs sync) |
| Inquiry ack email | No inquiry template in the 3B outbox set; `/contact` success is confirmation-only | Draft allowed optional outbox ack — **not shipped** in 3D.5 |

---

## Path legend (repo vs draft names)

Use these real paths on `shop-on-supabase` when implementing. **(new)** = create in the named PR.

| Draft / roadmap name | Actual on `shop-on-supabase` |
| --- | --- |
| `app/admin/catalog/*` | `app/admin/products/page.tsx` + `app/admin/actions.ts` |
| Fulfill / cancel actions | `app/admin/actions.ts` (`fulfillOrderAction`, `cancelOrderAction`, …) |
| Refund notes / return confirm actions | `app/admin/orders/actions.ts` (`appendOrderRefundNote`, `markOrderReturnedAction`) — shipped in 3A.3 / 3A.4 |
| `app/admin/settings/actions.ts` | `app/admin/actions.ts` (`saveSettings`) |
| `lib/commerce/orders.ts` | Does not exist → `app/checkout/actions.ts` + SQL RPCs + `lib/queries/*` |
| `app/api/razorpay/order/route.ts` | Does not exist → `resumeOrderPayment` + `lib/payments/{razorpay,pay-again,open-checkout}.ts` (3C.5) |
| `app/admin/orders/[id]/page.tsx` | Shipped via [#58](https://github.com/raghavrallan/EARTHHITTA/pull/58); extended by 3A.3 / 3A.4 (refund notes + return confirm) |
| `app/admin/error.tsx` | Shipped in 3A.5 |
| `lib/email/**`, `app/api/ops/email/route.ts`, `/admin/email` | Shipped in Wave 3B (`outbox` / `provider` / `templates` / `hooks` / `admin-outbox`; runner route; desk page + `resendEmailOutbox`) |
| `customer_addresses` / `/account/addresses` / checkout picker | Shipped in Wave 3C.1–3C.2 |
| `wishlist_items` / `/account/wishlist` | Shipped in Wave 3C.3 |
| `return_requests` / `/admin/returns` | Shipped in Wave 3C.4 |
| Pay-again control | Shipped in Wave 3C.5 on `/account/orders/[id]` |
| `listCatalog` / companions | `lib/queries/catalog.ts` (`listCompanionProducts`); ranking in `lib/catalog.ts` (`rankCompanionProducts`) — shipped 3D.3 |
| `shopQuery` / facets | `lib/catalog.ts` (`shopFacetsQuery`, `shopPageHref`, `shopClearHref`) — shipped 3D.1 |
| Newsletter desk / unsubscribe | `/admin/newsletter`, `/admin/newsletter/export`, `/api/newsletter/unsubscribe`, `lib/newsletter.ts` — shipped 3D.4 |
| Contact / inquiries | `/contact`, `/admin/inquiries`, `lib/inquiries.ts`, `submit_inquiry` — shipped 3D.5 |
| Stock ledger | `stock_ledger`, `admin_adjust_product_stock`, `lib/stock-ledger.ts` — shipped 3E.1 |
| Bulk catalog | `lib/bulk-catalog.ts`, `bulk-catalog-panel.tsx`, bulk actions in `app/admin/actions.ts` — shipped 3E.2 |
| Discount codes | `discount_codes` / `discount_redemptions`, 4-arg `quote_amounts`, 9-arg `place_order`, `lib/discounts.ts` — shipped 3E.3 |
| Promo desk | `/admin/promos`, `lib/promo-desk.ts`, `app/admin/promos/actions.ts` — shipped 3E.4 |
| Checkout promo UX | `lib/checkout-ux.ts`, `previewCheckoutQuote`, checkout-form promo gate — shipped 3E.5 |
| Settings copy | `/admin/settings` + `settingsFormSchema` / `settingsWrite` / `saveSettings` — shipped 3F.1 |
| Home CMS | `/admin/content`, `lib/content-cms.ts`, `app/admin/content/actions.ts`, `content-forms.tsx` — shipped 3F.2 |
| Customer detail / notes | `/admin/customers/[id]`, `lib/customer-notes.ts`, `20261225010000_customer_notes.sql` — shipped 3F.3 |
| IST reporting | `app/admin/desk.ts` (`istCalendarDay`, IST bounds) — shipped 3F.4 |
| Desk phone / orphan media | `lib/orphan-media.ts`, `lib/orphan-media-scan.ts`, `deleteOrphanMedia` — shipped 3F.5 |

---

## References

- [ADMIN_ROADMAP.md](../audit/ADMIN_ROADMAP.md)
- [BUGS.md](../BUGS.md) (open desk items after Wave 3F; IST reporting closed in 3F.4)
- [FEATURE_MAP.md](../features/FEATURE_MAP.md)
- [TESTING_STRATEGY.md](../TESTING_STRATEGY.md)
- [OPERATIONS.md](../OPERATIONS.md) (payments, shipments, expiry, release tagging)
- [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md) (release tags / branch workflow)
- [phases/phase-1.md](phase-1.md) / [phases/phase-2.md](phase-2.md) (prior gates this phase must not contradict)
- Open prerequisite / design PRs: [#58](https://github.com/raghavrallan/EARTHHITTA/pull/58), [#17](https://github.com/raghavrallan/EARTHHITTA/pull/17), [#19](https://github.com/raghavrallan/EARTHHITTA/pull/19)–[#22](https://github.com/raghavrallan/EARTHHITTA/pull/22)
