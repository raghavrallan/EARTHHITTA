# Issues and resolutions

The living list, including open bugs, is [../BUGS.md](../BUGS.md). This table is the fixed set.

## Recorded decisions

| Decision | Date | Notes |
| --- | --- | --- |
| Skip Supabase Auth leaked-password protection (HaveIBeenPwned) on the current plan | 2026-12-16 | Pro-only feature. Owner/team decision. Documented in [../OPERATIONS.md](../OPERATIONS.md) Security Configuration. Revisit if the project moves to a plan that includes it. |

| Issue | Resolution |
| --- | --- |
| `/journal/[slug]` did not match the Stitch article detail (two-column TOC, pull quote, related products, archive, newsletter). | Journal layout on `EditorialArticle`; TOC from optional markdown headings; products and posts from existing queries; `NewsletterForm` banner reused. Seasonal widgets waiting on owner. |
| `/story` showed a single editorial article instead of the Stitch Our Story screen. | `StoryScreen` renders the six Stitch sections and still uses the `story` editorial row for kicker, subtitle, body, and image. |
| `/journal?category=a&category=b` made `rawCategory?.trim()` throw (string[]) and 500’d the page. | `parseJournalCategory` / `buildJournalIndex` (Zod) accept string \| string[], take the first value, and never throw; unknown categories filter to an empty list. |
| `/journal` used “Readings on rhythmic living” and a flat essay grid instead of the Stitch Journal screen. | Title is **The Journal (Stories Inspired by Nature)** with Stitch h1 sizing/italic subtitle. First post is a featured hero (category pill + Featured Essay stamp); remaining posts stay a grid with “Read Story →”. Category chips filter via `?category=`. Newsletter reuses `NewsletterForm` banner → `subscribeToSanctuary`. |
| Desk image upload sent bytes through a Server Action (1 MB Next default / 4.5 MB Vercel body caps) so valid ≤5 MB images failed. | Browser-direct signed upload (`createCatalogImageUpload` + `uploadToSignedUrl`); save verifies path prefix and object existence; orphans removed only when the path already passed folder validation; remove errors surface a safe message. |
| Migration that only dropped `product_images_select` left no SELECT, so Storage update/delete failed under RLS (CI Database Tests run `49884865989`). | Hosted follow-up `20261216193400_product_images_admin_select.sql` recreates admin-only SELECT (`is_admin()`). Repo versions match hosted (`93240` / `93245` / `93400`). Public reads stay on public object URLs. |
| After merging `shop-on-supabase`, `pnpm test:db` failed: `const guest` was declared twice in `tests/commerce.mjs`. | Journal/collection RLS checks and the later `product_units_sold` anon RPC reuse `anonCatalog`. |
| Merging shop-on-supabase redeclared `guest` in `tests/commerce.mjs`, so CI Database Tests failed to parse. | Botanical/seed checks and the later `product_units_sold` anon RPC share `anonCatalog`; both assertion blocks stay. |
| Seed announcement promised a complimentary ritual sample over ₹75 while checkout enforces `minimum_order_cents` (default 19900 paise). | Announcement stores `{{minimum_order}}`; `formatAnnouncement` substitutes `formatMoney(minimum_order_cents)` for frame and home, and drops the `over {{minimum_order}}` phrase when the minimum is missing or not positive. Seed sets `minimum_order_cents` explicitly. |
| `/products/[slug]` failed on hosted with `column products.ritual_steps does not exist` because #26 migrations are not applied yet. | `getProductBySlug` retries without `ritual_steps` / `results_panel` and treats them as null. |
| Product detail reused the home craft block and Stitch section titles did not match; a first pass then hard-coded Kumkumadi scent/dosha/composition onto every PDP. | `/products/[slug]` uses Four Pillar Botanicals and Designed to Pair titles, restores `craft_steps` as phase cards, shows fact chips from product fields only, and builds the review summary from stored ratings (bars labeled from the reviews shown). Hard-coded Kumkumadi panels removed. Catalog now returns gallery, variants, ritual steps, and results; this page still shows the primary photograph. |
| `placed` + `payment_status = failed` held stock indefinitely (`expire_stale_orders` covered unpaid only). | `20261217100000_expire_failed_payment_orders.sql` expires unpaid **and** failed after 30 minutes; stock restored once; paid never expired; existing `earthhitta-expire-stale-orders` cron unchanged. |
| `expire_stale_orders` stock restore under-counted when multiple expired orders shared a product (`UPDATE … FROM order_items`). | Aggregate `sum(quantity)` by `product_id` in a CTE, then update products from that row (#59 review). |
| Razorpay webhook 500 JSON leaked Postgres `error.message` via `details`. | Log server-side; return a plain `{ error }` body only. |
| Anon could read `product_images` / `product_variants` for unpublished products (and inactive variants). | SELECT policies require a published parent (or admin); variants also require `active` unless admin. |
| Account order page hid shipment tracking; no Expired label; Cancel shown when `cancel_order` would fail (Phase 2 PR2). | Narrow `get_own_order_shipment` RPC (status/courier/awb); Expired/Failed labels; Cancel via `canCancelAccountOrder` aligned with live RPC. |
| Empty anon/publishable keys made `lib/env.ts` and `proxy.ts` fall back to the service role (RLS bypass); missing proxy keys called `NextResponse.next()`. | Public clients use anon then publishable only; proxy fails closed with generic 500. Checkout/desk missing service-role → plain errors; webhook stays 5xx. |
| Dashboard `from`/`to` with a shaped but impossible day (`2026-13-40`) threw in `windowBounds` and 500'd `/admin`. | `isCalendarDate` / `dayParam` accept only real UTC calendar days; invalid ends fall back to the default range. |
| Orders list/CSV ignored a one-sided `from` or `to` (both ends required). | `ordersDateWindow` + shared `applyOrdersDateWindow`; invalid ends blank that side only. |
| After #32, PR3 still loaded every matching order in memory (`DESK_PAGE_SIZE` 1000) before filtering. | Orders list uses #32 DB paging (`DESK_PAGE_SIZE` 100); date filter applies on the paged query; CSV-only `fetchAllCsvRows` keeps the full export path. |
| Orders desk hid street/email and labeled queued shipments as airway bill None (B1). | List shows email and address; shipment column shows status when awb is null. |
| Fulfill/Cancel offered on every placed order with raw Postgres errors and a stale Placed row after success (B2). | Buttons match RPC rules; confirms name the customer; errors map to desk sentences; revalidate + success notice. |
| Queue shipment on unpaid/fulfilled rows created a cancel-blocking shipment (B3). | Queue only for placed+paid with confirm. `cancel_order` allows unpaid cancel past queued/failed null-awb shipments and marks those rows `cancelled`; paid stays blocked. |
| Dashboard revenue and units sold included unpaid and expired (B4). | Money/units/spend are paid-only; checkout counts stay non-cancelled; UI labels and awaiting-payment card. |
| Saving a published essay overwrote `published_at` (B5). | Timestamp set only on first publish; re-save preserves it; unpublish clears it. |
| SEO path rename left the old `seo_entries` row; there was no delete (ADMIN_ROADMAP B6). | `saveSeo` updates by `originalPath`. `deleteSeo` removes after confirm. |
| Formulation and essay failures hid the Zod/DB reason and dropped the typed draft; Archive had no confirm (B7). | First Zod message is returned; slug unique stays specific; other DB errors are generic; draft cookie reopens the editor; Archive confirms. |
| Make admin was one click with no confirm (B8). | Confirm names the person and role. `set_customer_role` self / last-admin guards unchanged. |
| Desk lists could silently truncate at `max_rows`; order search missed order id; units sold loaded every line (B9). | Ranged pages + incomplete warning; order id in search; `product_units_sold` admin RPC. |
| `product_units_sold` / `unitsSold` counted unpaid and failed-payment non-cancelled orders (auditor major). | `isPaidRevenueOrder`: `payment_status = paid` and `status <> cancelled` (shared with revenue / spentCents); migration `20261210130000_product_units_sold.sql` edited in place. |
| Oversized draft restore hydrated with a client-only `useState` init (mismatch risk). | Essay and formulation editors read sessionStorage via `useSyncExternalStore` (server snapshot null) with a cached snapshot so clearing the key does not lose the draft; save/clear forget the cache key so a later reopen cannot restore a stale module-level entry. |
| Orders desk item-name search could unbounded-expand `id.in`; in-memory `matchesQuery` duplicated server filters. | Item-name pre-query `.limit(200)` with a cap note; drop the redundant in-memory filter. |
| Orders desk search used `id::text` in `.or()` (PostgREST rejects cast filters); items/shipments were unscoped; product-name search was server-side dead. | Generated `orders.id_text`; `orderDeskSearchOr` + item-name `id.in`; related rows `.in("order_id", pageIds)`. |
| New SEO entry upserted over an existing path; delete reported success with 0 rows. | `insert` + unique-violation message; delete `.select` + not-found notice. |
| Desk draft cookie could apply to the wrong edit and drop large bodies. | Match `draft.id` to edit key; clear after apply; sessionStorage when cookie is too large. |
| Desk chrome had no Sign out (B10). | Header uses the existing `signOut` action. |
| Stitch G1: home sections used 64px/96px vertical padding instead of space-xl (48px). | Added `--spacing-space-xl: 3rem` and switched those sections to `py-space-xl`. |
| Prices, shipping, and the banner were shown in dollars. | `formatMoney` prints rupees. The formulation and settings fields say rupees. `store_settings.currency` is `INR`. The banner amount follows `minimum_order_cents` via `{{minimum_order}}`. The integers already stored were not multiplied by an exchange rate. |
| Number fields drew the browser's up and down arrows outside the box. Delivery inventory could only change grams, and deleting an ordered formulation stopped with a message instead of archiving it. | Number inputs no longer show those arrows. Delivery and Formulations open a dialog to add, edit, archive, or delete. An ordered formulation is archived. |
| The desk had no screen for `store_settings`, so shipping, tax, and the announcement could only be changed in SQL. | `/admin/settings` edits the announcement, free-shipping threshold, shipping amount, tax basis points, and low-stock threshold. The save does not write `currency`. |
| Checkout saved an order with no phone, so Shiprocket could not book that parcel from the checkout address. | `place_order` now takes a phone, requires 10 digits, and writes `orders.phone` with the address. The checkout form collects it. Admin orders and customers show the stored value, or "No phone" when it is null. |
| The profile let a signed-in browser set a new password without the current one. | `changePassword` checks the current password, requires the confirmation to match, and signs out other sessions. |
| `is_admin()` was created before `profiles`, so `supabase start` stopped. | The function is created after the table. Start succeeded. |
| The commerce test expected a $64 total for two teas. Delivery made it $72. | The test now asserts the settings: free shipping at three tins ($96) and $8 delivery on one tin. |
| Home ratings were hardcoded. | Ratings come from `review_rating_rows()`. With no reviews the cards say “No reviews yet”. |
| Cookie cart and `data/subscribers.json` were the previous backend. | Removed. Bag and newsletter use Postgres. |
| Stitch patron quotes would have been fake customers. | Not seeded. The reflections section explains that reviews show up after a purchase. |
| Verification left a cancelled order on the desk account. | The row was deleted after the cancel check. Stock was already back at 40. The desk account remains. |
| `/account` prerendered the Supabase session, and GoTrue called `Date.now()` while checking expiry. | `createClient()` awaits `connection()` before building the cookie client, so the session is read on the request. |
| The shop needed the hosted Supabase project. | The schema and catalog seed are on project `yagjnglohlhdazcabxvv`. The desk account is an admin there. |
| Home crashed because `NEXT_PUBLIC_SUPABASE_ANON_KEY` was empty. | Server reads the secret key when the publishable key is absent. The secret is not written into the public env var. |
| `/admin/orders` and the other desk pages threw the Next.js Instant error. `requireAdmin()` called `connection()` outside Suspense. | Each desk page is a sync export. The async read is inside `<Suspense>`. The account pages use the same pattern. |
| The superadmin script treated another person's order as this user's order. | The check filters by `user_id`. |
| Admin orders CSV could run spreadsheet formulas when a cell began with `= + - @` tab or CR. | `csvEscape` prefixes those cells with `'` and quotes them. Pack columns (email + address) stay per phase-1 PR3. Zod desk query keeps odd `q` clean. |
| Admin orders date filter ignored a one-sided `from` or `to` (required both ends). | `ordersDateWindow` returns optional bounds; list and CSV apply only the ends that exist. |
