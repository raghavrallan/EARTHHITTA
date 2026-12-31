# Application architecture

Next.js 16 App Router, React Server Components, TypeScript, Tailwind 4, pnpm. Supabase supplies Auth, Postgres, and Row Level Security. There is no separate application server.

```
app/                routes, loading and error UI, route handlers
components/         storefront and admin presentation
app/admin/error.tsx desk-scoped error boundary (section name + retry; storefront `app/error.tsx` unchanged)
app/admin/orders/   orders list + `[id]` pack slip, return confirm, and manual refund notes (`detail.ts` / `refund-notes.ts` loaders; print hides desk chrome and the refund/return sections)
app/admin/customers/ customers list + `[id]` detail (orders deep-link + admin-only `customer_notes`)
lib/supabase/       browser, cookie, and public clients
lib/queries/        server reads
lib/email/          Wave 3B: outbox enqueue/send/runner (`outbox.ts`), Resend provider, HTML-escaped templates, payment/ops hooks (`hooks.ts`), admin outbox helpers (`admin-outbox.ts`); desk `/admin/email`; cron `/api/ops/email`
lib/newsletter.ts   Wave 3D.4: signed unsubscribe tokens, CSV builder, status helpers; desk `/admin/newsletter`; route `/api/newsletter/unsubscribe`
lib/inquiries.ts    Wave 3D.5: inquiry Zod schema, status filter helpers, rate-key builder; public `/contact`; desk `/admin/inquiries`
lib/stock-ledger.ts Wave 3E.1: pure stock-ledger reason/delta helpers (desk `saveProduct` / movers)
lib/bulk-catalog.ts Wave 3E.2: strict bulk id/action/stock validation + deltas; `/admin/products` multi-select
lib/discounts.ts    Wave 3E.3: normalize/compute/map discount helpers for checkout quote & place
lib/promo-desk.ts   Wave 3E.4: promo form validation (no z.coerce.number), IST datetime-local, error mapping; desk `/admin/promos`
lib/checkout-ux.ts  Wave 3E.5: shared cart/checkout stock + ₹199 / post-discount gate (no silent qty truncation)
lib/content-cms.ts  Wave 3F.2: botanicals / craft_steps / editorial_pages validation (no z.coerce.number), error mapping; desk `/admin/content`
lib/customer-notes.ts Wave 3F.3: UUID parse, note-body Zod, orders deep-link, error mapping; desk `/admin/customers/[id]`
app/admin/desk.ts   Wave 3F.4: Asia/Kolkata IST civil-day bounds (`istCalendarDay`, `windowBounds`, `ordersDateIsoBounds`) for dashboard + orders + CSV
lib/orphan-media.ts Wave 3F.5: path extract / orphan find / deletable filter + `productRowActionLabel` / `orderRowActionLabel`
lib/orphan-media-scan.ts Wave 3F.5: admin Storage scan under `products/` + `journal/` vs image URL columns; feeds `deleteOrphanMedia`
lib/desk-helpers.ts desk list paging (DESK_PAGE_SIZE 100), search or-filters, draft cookies
lib/commerce.ts     cart and order actions shared by the UI
lib/validation.ts   Zod schemas
lib/security-headers.ts Wave 3G.1: CSP + security headers, safe redirects, same-origin mutation gate
lib/rls-audit.ts    Wave 3G.2: Phase 3 RLS / SECURITY DEFINER inventory (test-monitor expectations)
lib/storefront-a11y.ts Wave 3G.3: pure storefront aria-label helpers (cart/wishlist/pagination/address/order/promo)
lib/cwv-config.ts   Wave 3G.4: IMAGE_SIZES / formats / TTL / routeCachePolicy + brand icon paths
lib/oauth.ts        Wave 3G.5: OAuth 2.1 consent helpers (`authorization_id`, redirect gate, scope labels)
app/oauth/consent/  Wave 3G.5: `/oauth/consent` Server Component + Approve/Deny actions
proxy.ts            session refresh and route protection
supabase/           local config, migrations, seed
```

## How a request runs

1. `proxy.ts` refreshes the Supabase session from the request cookies via `auth.getUser()` (kept until asymmetric JWT keys exist for `getClaims`). It never copies the user id or claims into request headers for the page. The matcher skips static assets, public catalog/home/newsletter/Razorpay/ops API prefixes, and RSC prefetch on public paths; `/api/cart` still runs so the session cookie can refresh. An anonymous request to `/account`, `/cart`, `/checkout`, or `/admin` goes to `/login?next=` with `next` sanitized by `sanitizeNextPath`. An admin path also requires `profiles.role = admin`. `next.config.ts` applies security headers and an enforceable CSP on `/(.*)` (see [SECURITY.md](SECURITY.md)). When `VERCEL_ENV === "production"` at build time, `next.config.ts` `redirects()` (via `lib/vercel-host-redirect.ts`) also permanently **308**s requests whose Host matches `*.vercel.app` to the same path + query on `https://www.earthhitta.com`, excluding `/api/*` and `/_next/*` so cron/webhooks and Next internals stay on the request host. Preview builds omit that rule (see [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) “Production `*.vercel.app` → www host redirect” and [OPERATIONS.md](OPERATIONS.md)).
2. The page file exports a sync component. That component returns `<Suspense>`. The async child is what calls `requireProfile()` or `requireAdmin()`.
3. Those helpers call `createClient()` in `lib/supabase/server.ts`. That function awaits `connection()`, then `cookies()`, then builds the `@supabase/ssr` client. GoTrue checks session expiry with the current time, which Cache Components reject during prerender.
4. The client key is `NEXT_PUBLIC_SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (anon first, then publishable). `supabaseAnonKey()` and `proxy.ts` never fall back to `SUPABASE_SERVICE_ROLE_KEY`. If the URL is missing or neither public key is set, the helper throws and the proxy returns a generic HTTP 500 (detail only in server logs). Service-role usage stays in intentional server modules (`createServiceClient` and ops/webhook paths).
5. Reads live in `lib/queries`. Writes are Server Actions. Stock, quotes, discounts, and order totals go through SQL (`cart_quote`, 4-arg `quote_amounts`, 9-arg `place_order` with optional `p_discount_code`, `cancel_order`, `expire_stale_orders`, `mark_order_returned`, `admin_adjust_product_stock`). Stock movers append `stock_ledger` rows in the same transaction. Cart and checkout share `lib/checkout-ux.ts` gates before Razorpay opens. Account order pages load own shipment status/courier/awb via `get_own_order_shipment` and the 7-day return window via `get_own_order_return_window` (not a customer select on `shipments`) and may submit a `return_requests` intake when `is_order_return_eligible`; the desk queue is `/admin/returns` (approve/reject/complete RPCs; complete calls `mark_order_returned` once). The bag page and checkout show the same address form; when the session has `customer_addresses` rows, a picker prefills the inputs from the default (then newest), while submit still sends a plain-text snapshot into `place_order` (no address FK on `orders`). That action checks the address and phone with Zod (optional promo via `previewCheckoutQuote`), then `place_order` writes the phone / optional discount and leaves the order unpaid. Wishlist hearts on the PDP and shop cards toggle `wishlist_items` for the signed-in owner (`/account/wishlist`); unpublished products are hidden on read and saving never moves stock. Razorpay runs only when `store_settings.currency` is INR and the key id and secret are set; it charges SQL `orders.total_cents`. The browser receives the key id. The webhook is the only writer of `payment_status = paid`. Account order detail may call `resumeOrderPayment` (**Pay again**) for own `placed` unpaid/failed rows under 30 minutes without `place_order` or stock changes (reuses `razorpay_order_id` when present). Stale `placed` unpaid/failed orders expire after 30 minutes via `expire_stale_orders` (checkout opportunistic + pg_cron). Admin post-ship returns confirm via `mark_order_returned` (idempotent stock restore + ledger). See `docs/OPERATIONS.md`.

A Suspense boundary in a layout does not cover the page. The page segment prerenders on its own, so the page file needs its own boundary. `"use cache"` does not apply to `connection()`.

## Data access

- Public catalog, journal, and editorial reads use `createPublicClient()` in `lib/supabase/public.ts`. That client does not attach a user cookie. It uses `supabaseAnonKey()` (anon or publishable only), so RLS applies. They keep `.eq("published", true)` as a defense-in-depth filter. Collection reads may include nullable `headline`; journal reads may include nullable `author`. Empty values must not break pages. Product detail also loads `product_images`, active `product_variants`, and nullable `ritual_steps` / `results_panel` jsonb (parsed in Zod; missing values stay null). If those jsonb columns are not on `products` yet, the product row is read again without them. RLS on those child tables follows published parents (and `active` for variants); image/variant query failures become empty lists. Variants are display-only until a later commerce change. PDP companions come from `listCompanionProducts` → pure `rankCompanionProducts` (same-`ritual` first, then same-collection fallback, ≤3 published, exclude self); the Ritual pairing section hides when the list is empty.
- v2.0.3 item 3 — Public catalog/home/journal/SEO helpers that use only `createPublicClient()` are wrapped in `"use cache"` with `cacheLife` + `cacheTag` (`products`, `categories`, `home`, `journal`, `seo`). Cached product rows carry a stock placeholder (`0`); shelf units are overlaid live via `lib/queries/live-stock.ts` (React `cache()` per request, never `"use cache"`) so add-to-bag / in-stock badges stay correct when SQL changes stock without `updateTag`. The `inStock` shop facet stays uncached. Cookie `createClient()` must never run inside a `"use cache"` scope (admin RLS `or is_admin()` would otherwise poison the shared cache with drafts). `scripts/check-use-cache-public-client.mjs` (wired into `pnpm lint`) enforces that. Admin Server Actions that change catalog/home/journal/SEO/reviews call `updateTag` via `lib/cache/public-catalog.ts`; cart/checkout/`quote_amounts`/`place_order` stay live. `/api/home` serves cached `getHomeContent` then overlays live dispensary stock. `routeCachePolicy` classifies `/api/home` as cacheable (exact carve-out) while other `/api/*` stay dynamic. `"use cache"` with `hours`/`days` is filled during prerender, so `getFrame` and the other public cached readers would fail `next build` when CI has no Supabase. Call sites (including `StoreFrame`, `generateMetadata`, `/sitemap.xml`, and `/api/home`) await `deferPublicCacheToRequest()` (`connection()`) under `<Suspense>` *outside* the cached function so the static shell ships a loading fallback and the DB read runs at request time. Errors are not caught inside `"use cache"` to return empty chrome — that would cache the fallback.
- `components/storefront/editorial-article.tsx` renders editorial pages. `layout="journal"` (only `/journal/[slug]`) adds the two-column article chrome, related products via `listPublishedProducts`, archive posts via `listRelatedPosts`, and the harvest newsletter form. `lib/editorial.ts` parses optional markdown headings for the TOC. Other callers keep `layout` unset (simple column).
- Signed-in reads and writes use `@supabase/ssr`. The session stays in cookies (`path=/`, `sameSite=lax`, not `httpOnly`). The app does not copy it into `localStorage`.
- Account order queries also filter `.eq("user_id", profile.id)` as a second layer on top of RLS.
- Mutations are Server Actions. Contact inquiries use `submitInquiryAction` → `submit_inquiry` (rate-limited; no direct table INSERT). JSON route handlers are `/api/home`, `/api/cart`, `/api/newsletter`, `/api/newsletter/unsubscribe`, `/api/razorpay/webhook`, `/api/ops/jobs`, and `/api/ops/email`. The Apidog import for those routes is `docs/apidog/earthhitta.openapi.json`.
- `/shop` is a visual dispensary layout over `listCatalog`: left filters (search, collection, ritual, sort, in-stock), ritual + collection chips, an in-stock chip, a static Batch 04 card, product tiles, pagination that preserves facets when results exist (hidden when empty; empty-state reset to `/shop`), a pull-quote band, and the shared `NewsletterForm` banner. `listCatalog` accepts `collectionSlug` and `inStock` (`products.stock > 0`); `pageSize` stays 12. Published-only via RLS + query.
- Desk list pages use ranged selects from `lib/desk-helpers` (`DESK_PAGE_SIZE` 100) with incomplete warnings. Orders CSV export (`/admin/orders/export`) is the only caller of `fetchAllCsvRows` in `app/admin/desk.ts`, which pages past PostgREST `max_rows` for the full filtered set. Dashboard and orders date filters share Asia/Kolkata (`UTC+5:30`) civil-day helpers in `app/admin/desk.ts` (`istCalendarDay`, `windowBounds`, `ordersDateIsoBounds`).
- `formatMoney` in `lib/money.ts` prints stored paise as rupees (`en-IN`, `INR`). Product prices, shipping, and order totals use that one formatter. The shop does not apply an exchange rate.
- `formatAnnouncement` in `lib/announcement.ts` resolves `{{minimum_order}}` in `store_settings.announcement` from `minimum_order_cents` for `getFrame` and `getHomeContent`. Missing settings leave the chrome blank-safe. A missing or non-positive minimum drops the `over {{minimum_order}}` phrase.
- `scripts/create-admin.mjs` and `scripts/create-superadmin.mjs` use the secret key to set `profiles.role` to `admin` for an email and password passed on the command line. There is no `superadmin` role. Those values are not read from `.env.local`.

## Auth boundary

`proxy.ts` refreshes the session and sends anonymous visitors away from `/account`, `/checkout`, `/cart`, and `/admin`. Admin routes also require `profiles.role = admin`. Pages and actions repeat that check. Missing `NEXT_PUBLIC_SUPABASE_URL` or both public keys makes the proxy fail closed with a generic 500 instead of skipping auth.

## Rendering

`cacheComponents` is on. `connection()`, `cookies()`, and `new Date()` during a page render sit inside that page's `<Suspense>`. The account layout and the admin layout each wrap their shell the same way, and each page still wraps its own read. Session chrome (bag badge + account menu) streams from one Suspense island (`SessionChrome`) so `getAuthUser` / `getProfile` / `getCartCount` share a single React `cache()` scope; `getFrame` is public-only and `"use cache"`-tagged. `StoreFrame` wraps that read in its own `<Suspense>` and awaits `connection()` before `getFrame`, so prerender does not need store settings or collections. Account/cart/shop/product page segments that need owner data under an already-authenticated layout use session-RLS helpers instead of a second `auth.getUser()`. Those helpers take the cookie session user id from local `getSession()` (`getSessionUserId`) and filter every own-data read to that id (empty/null/false with no uid). `getSession()` is a query narrowing filter only; RLS and `getUser` stay the gate. An admin on `/account` therefore sees only that admin's profile, orders, reviews, returns, cart, addresses, and wishlist — `profiles`/`orders`/`product_reviews`/`return_requests` admin select would otherwise return other customers' rows. Shop product cards stream live stock inside a Suspense island (`withLiveStock`) while the catalog list itself is cached. The fallback is `RouteLoading`: the wordmark leaf inside a thin ring, on the cream surface. `app/loading.tsx` uses the same mark for a full-page wait. `lib/cwv-config.ts` documents which path prefixes stay dynamic (`/cart`, `/checkout`, `/account`, `/admin`, most `/api`, auth pages) versus cacheable public catalog/editorial routes, with `/api/home` as an exact cacheable carve-out; storefront `Photo` uses shared `IMAGE_SIZES` and Next 16 `preload` for LCP heroes only. Brand icons are `app/favicon.ico`, `app/icon.svg`, and `app/apple-icon.png` (metadata file conventions).

## Storefront editorial pages

`/ingredients` composes `IngredientsHero`, `IngredientsLibrary` (client filter chips over the botanical rows), `IngredientsRitus`, `IngredientsAlchemy`, and `IngredientsCta`. The hero title and botanical cards still come from `editorial_pages` and `botanicals`. The Ritus, Clean Alchemy, and CTA bands are static copy from the Stitch Ingredients screen.

`/story` loads `editorial_pages` slug `story` through `getEditorial`, then `StoryScreen` composes the Stitch Our Story layout: hero with four stats, Kerala kitchen (philosophy pattern), dark Law of 40 Vessels band, four terroir cards, founder notebooks (Anita Bhalla), and a sanctuary-style closing CTA. Stats, vessels cards, terroir, and notebooks are static Stitch copy in the component; there is no schema change for them.

## Storefront theme tokens

Tailwind 4 tokens live in `app/globals.css` under `@theme inline`. Stitch spacing `space-xl` is `--spacing-space-xl: 3rem` (48px), used as `py-space-xl` on home storefront sections and collection page sections.

## Collection pages

`/shop/[slug]` keeps the live header and footer. For `teas`, `face-oils-ubtans`, and `hair-lip`, `CollectionView` replaces `PageIntro` with a hero that uses `collections.eyebrow`, `collections.name` as the `h1`, optional `collections.headline` (falls back to Stitch static accent copy), `collections.description`, and `collections.image_url`. Section copy under the hero (value cards, ingredient story, ritual steps, dark brand band) comes from static Stitch text in `lib/collection-pages.ts`. The product grid still reads published rows from `listCatalog`. Metadata uses `seo_entries` when present. The FAQ accordion reuses `editorial_pages` slug `faq` via `getEditorial("faq")`, not the Stitch collection FAQ wording.

## Storage

- Bucket `product-images` is created by migration `20261216193240_product_images_bucket.sql` on `storage.buckets` (not via `supabase/config.jsonc`). Objects are reachable via public HTTPS URLs for shop `next/image` (SELECT dropped in `20261216193245_product_images_drop_list_select.sql`, then admin-only SELECT in `20261216193400_product_images_admin_select.sql`), with a 5 MB cap and MIME allow-list `image/jpeg`, `image/png`, `image/webp`, `image/avif`.
- Storage RLS on `storage.objects`: admin-only select/insert/update/delete via `is_admin()`. Public URLs still serve shop images; anon cannot list keys. Journal and formulation uploads share the bucket under `journal/` and `products/` prefixes.
- Admin desk upload uses browser-direct Storage: `createCatalogImageUpload` (`requireAdmin()`) validates metadata with zod (JPEG/PNG/WebP/AVIF, max 5 MB) and returns a signed upload URL; the client calls `uploadToSignedUrl`. Save actions receive `imageStoragePath`, re-check the prefix, confirm the object exists, and store the public HTTPS URL. On failed saves, only paths that already passed folder validation are removed; remove errors surface a safe message (never a raw client path that failed the check). **Carried minor:** if the admin uploads then closes the dialog without saving, the object can remain orphaned in `product-images` (no automatic delete on dismiss). `/admin/operations` offers an admin-only orphan scan + confirmed `deleteOrphanMedia` that re-checks references against `products`, `product_images`, `journal_posts`, `editorial_pages`, and `collections` before remove. `validateImageUrl` still allows only `lh3.googleusercontent.com` and the hostname of `NEXT_PUBLIC_SUPABASE_URL`.

## SEO

- `app/sitemap.ts` and `app/robots.ts` build `/sitemap.xml` and `/robots.txt` from `lib/seo.ts`.
- Absolute URLs use `NEXT_PUBLIC_SITE_URL` when set; otherwise production uses `https://earthhitta.vercel.app`, and non-production Vercel previews use `VERCEL_URL`.
- Production indexing runs only when `VERCEL_ENV` is `production` and the resolved origin matches that production site. Preview and non-production hosts are fully noindex / disallow.
- Sitemap lists static public pages, every collection, published products, and published journal posts. Catalog reads go through `createPublicClient()` (anon key + RLS); unpublished products stay out.
- Robots disallow `/admin`, `/account`, `/cart`, `/checkout`, and `/api`, and point at the sitemap.
- Root `app/layout.tsx` sets `metadataBase` and default Open Graph, and renders Vercel Web Analytics (`@vercel/analytics/next`) plus Speed Insights (`@vercel/speed-insights/next`). Public pages emit canonical and OG via `publicPageMetadata`. Product pages also embed Product JSON-LD (`serializeJsonLd` escapes `<`).
- `seo_entries` via `getSeo(path)` still wins on paths that already used it; product (`/products/[slug]`) and collection (`/shop/[slug]`) pages honour overrides the same way.
- Private surfaces (`/account`, `/cart`, `/checkout`, `/admin`) and auth pages (`/login`, `/register`, `/forgot-password`, `/reset-password`) are `noindex`.
## What is deliberately absent

- No Edge Function. The transactional work is SQL.
- No realtime channel. The bag refreshes after each action.
