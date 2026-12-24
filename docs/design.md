# Storefront design source of truth

## 1. Source of truth

The Google Stitch project [Earthhitta Botanical Wellness Storefront](https://stitch.google.com/projects/14477927101625137337) is the source of truth for the storefront UI. Code should match it exactly.

The earthhitta stitch bot audits parity and reports mismatches. Design fixes ship **one per branch/PR**.

Related inventory of Stitch screens and routes: [STITCH_DESIGN_INVENTORY.md](STITCH_DESIGN_INVENTORY.md).

## 2. Rule: business logic wins over design

When a Stitch layout conflicts with shop rules, **business logic wins**. Examples:

- Stock availability and sold-out states
- Checkout and payment flows
- Minimum order of **19900 paise / ₹199**
- Admin-only actions

Any visual difference the owner accepts is listed under [Accepted exceptions](#accepted-exceptions) (design differs; code/live wins).

### Accepted exceptions

Owner decisions relayed **2026-12-10** by Raghav via the design-parity room. Design differs; **code/live wins**.

| Exception | Decision | Date |
| --- | --- | --- |
| Header | Keep the current live header on every page; ignore the design’s MENU sidebar and top-nav variants. | 2026-12-10 |
| `/journal` | Follow Stitch screen **The Journal (Stories Inspired by Nature)**; drop **Botanical Journal & Ayurvedic Articles**. | 2026-12-10 |
| Founder | Anita Bhalla as on live; ignore the design’s “Ananya Varma”. | 2026-12-10 |
| Cart | Login stays required; no guest basket. | 2026-12-10 |
| Testimonials | Real buyer reviews only; the empty state stays until reviews exist. | 2026-12-10 |
| Commerce promos | Keep live rules and prices in ₹ (including the 19900 paise / ₹199 minimum order); drop the design’s free shipping at $75, gift at $150, subscribe-and-save, and 2-day shipping claims. | 2026-12-10 |

Per-page design fixes continue **one branch/PR each**.

## Static copy on `/shop`

These strings are hardcoded design copy in `app/shop/page.tsx`. They are **not** live batch stock, harvest data, or CMS fields.

| Element | Copy | Notes |
| --- | --- | --- |
| Batch 04 featured card | “Batch 04”, “/ 40 Crafted”, “Cured over 28 solar cycles in clay vats”, “Lunar Extraction”, “Current micro-brew lot” | Decorative grid card from Shop All Catalog. Product stock still comes from `products.stock`. |
| Micro-brew pull quote | “Prepared slowly over copper alembics and clay pots. Strictly limited to 40 bottles per brew.” | Philosophy-pattern quote band. Attribution is **Anita Bhalla** / Founder (owner exception; not the artboard herbalist name). |


## 3. Design tokens

Values below are what the design audit reports. Each was checked against the token definitions in code. Where code disagrees, the code definition is cited and the mismatch is noted — values in this section are **not** changed to force agreement.

### Colors

| Token | Audit value | Code | Status |
| --- | --- | --- | --- |
| `surface` | `#fdf9ef` | [`app/globals.css:21`](../app/globals.css) `--color-surface: #fdf9ef` | Match |
| `on-surface` | `#1c1c16` | [`app/globals.css:25`](../app/globals.css) `--color-on-surface: #1c1c16` | Match |
| `primary` | `#1e3423` | [`app/globals.css:7`](../app/globals.css) `--color-primary: #1e3423` | Match |
| `primary-container` | `#344b38` | [`app/globals.css:8`](../app/globals.css) `--color-primary-container: #344b38` | Match |

### Fonts

| Role | Audit | Code | Status |
| --- | --- | --- | --- |
| Body | Manrope | [`app/layout.tsx:5-9`](../app/layout.tsx) `Manrope` → `--font-manrope`; [`app/globals.css:5`](../app/globals.css) `--font-body` | Match |
| Headings | Playfair Display | [`app/layout.tsx:11-16`](../app/layout.tsx) `Playfair_Display` → `--font-playfair`; [`app/globals.css:4`](../app/globals.css) `--font-display` | Match |

### Type scale

| Role | Audit | Code | Status |
| --- | --- | --- | --- |
| h1 size | 56px | [`app/globals.css:30`](../app/globals.css) `--text-display: 3.5rem` (56px) | Match |
| h1 tracking | `-0.025em` (rendered) | token `-0.02em` ([`app/globals.css:32`](../app/globals.css)), rendered `-0.025em` via `tracking-tight` ([`components/storefront/hero.tsx:34`](../components/storefront/hero.tsx)) | Match |
| h1 line-height | `1.08` | [`app/globals.css:31`](../app/globals.css) `--text-display--line-height: 1.08`; also `leading-[1.08]` on the hero h1 | Match |
| h2 | 40px | [`app/globals.css:34`](../app/globals.css) `--text-headline-lg: 2.5rem` (40px) | Match |
| h3 | 28px | [`app/globals.css:38`](../app/globals.css) `--text-headline-md: 1.75rem` (28px) | Match |
| Buttons | 12px, weight 600, tracking `0.05em` (rendered) | size/weight [`app/globals.css:51-54`](../app/globals.css); token tracking `0.08em` ([`app/globals.css:53`](../app/globals.css)), rendered `0.05em` via `tracking-wider` ([`components/storefront/hero.tsx:47`](../components/storefront/hero.tsx)) | Match |
| Announcement bar | `text-label-sm` 11px, weight 500, tracking `0.1em` | [`app/globals.css:55-58`](../app/globals.css) `--text-label-sm: 0.6875rem` (11px), weight `500`, tracking `0.1em`; applied at [`components/storefront/site-chrome.tsx:55`](../components/storefront/site-chrome.tsx) | Match (every Stitch screen with an announcement bar uses the same token) |

### Spacing

| Token / usage | Audit | Code | Status |
| --- | --- | --- | --- |
| Section padding | 48px top and bottom (`py-space-xl`) | [`app/globals.css:61`](../app/globals.css) `--spacing-space-xl: 3rem` (48px). All eight home sections use `py-space-xl` (resolved in [#14](https://github.com/raghavrallan/EARTHHITTA/pull/14)) | Match |

### Radii

[`app/globals.css`](../app/globals.css) `@theme` does **not** define custom radius tokens. Storefront code uses Tailwind utilities at call sites (`rounded-xl`, `rounded-2xl`, `rounded-lg`, `rounded-full`, `rounded-[0.125rem]`, and similar).

**Not yet confirmed against Stitch.**

## 4. Screen-to-route map

**13 storefront screens** are in scope (Botanical Journal & Ayurvedic Articles dropped per [Accepted exceptions](#accepted-exceptions)). Verified that the listed routes and main files exist in the tree.

| Stitch screen | Route | Main code file(s) |
| --- | --- | --- |
| Flagship | `/` | [`app/page.tsx`](../app/page.tsx), [`components/storefront/home-screen.tsx`](../components/storefront/home-screen.tsx) |
| Shop All | `/shop` | [`app/shop/page.tsx`](../app/shop/page.tsx), [`components/storefront/product-grid.tsx`](../components/storefront/product-grid.tsx) |
| Kumkumadi PDP | `/products/kumkumadi-face-oil` | [`app/products/[slug]/page.tsx`](../app/products/[slug]/page.tsx), [`components/storefront/product-detail.tsx`](../components/storefront/product-detail.tsx) |
| Our Story | `/story` | [`app/story/page.tsx`](../app/story/page.tsx) |
| Ingredients | `/ingredients` | [`app/ingredients/page.tsx`](../app/ingredients/page.tsx) |
| The Journal (Stories Inspired by Nature) | `/journal` | [`app/journal/page.tsx`](../app/journal/page.tsx), [`components/storefront/journal.tsx`](../components/storefront/journal.tsx) |
| Slowing Down article | `/journal/slowing-down` | [`app/journal/[slug]/page.tsx`](../app/journal/[slug]/page.tsx), [`components/storefront/editorial-article.tsx`](../components/storefront/editorial-article.tsx) |
| Teas | `/shop/teas` | [`app/shop/[slug]/page.tsx`](../app/shop/[slug]/page.tsx) |
| Face Oils | `/shop/face-oils-ubtans` | [`app/shop/[slug]/page.tsx`](../app/shop/[slug]/page.tsx) |
| Hair & Lip | `/shop/hair-lip` | [`app/shop/[slug]/page.tsx`](../app/shop/[slug]/page.tsx) |
| Cart & Checkout | `/cart`, `/checkout` | [`app/cart/page.tsx`](../app/cart/page.tsx), [`app/checkout/page.tsx`](../app/checkout/page.tsx), [`components/storefront/cart-editor.tsx`](../components/storefront/cart-editor.tsx), [`components/storefront/checkout-form.tsx`](../components/storefront/checkout-form.tsx) |
| Account (desktop and mobile) | `/account` | [`app/account/page.tsx`](../app/account/page.tsx) — **two** Stitch screens share this one route: Customer account (`e3d315fda70e4e8f9306580d0a8c9df1`) and Customer portal mobile (`f3bfbfbd1e164ab1bb2d771837fb784a`); see [STITCH_DESIGN_INVENTORY.md](STITCH_DESIGN_INVENTORY.md) |

The table has **12 rows** for **13 screens**: Account covers two Stitch screens on one route (desktop + mobile portal; responsive, not a separate product).

## 5. Parity status

First audit on **2026-12-10**: **0 of 14** screens matched (audit ran before the `/journal` pick). With Botanical Journal dropped, **13 storefront screens** are in scope for parity going forward (**0 of 13** still unmatched at the page level). Global tokens match: colors, fonts, announcement-bar `text-label-sm`, h1/button tracking (token + rendered overrides), and section spacing (`py-space-xl`). **No open known global mismatches.** G2 was a false gap (`text-label-sm`). **G1 resolved** via [#14](https://github.com/raghavrallan/EARTHHITTA/pull/14).

### Known global mismatches

_None open._

| ID | Severity | Status | Notes |
| --- | --- | --- | --- |
| G1 | Major | **Resolved** ([#14](https://github.com/raghavrallan/EARTHHITTA/pull/14)) | Eight home sections use `py-space-xl` (48px): [`philosophy.tsx:10`](../components/storefront/philosophy.tsx), [`collections.tsx:12`](../components/storefront/collections.tsx), [`craft.tsx:10`](../components/storefront/craft.tsx), [`product-grid.tsx:61`](../components/storefront/product-grid.tsx), [`botanicals.tsx:10`](../components/storefront/botanicals.tsx), [`testimonials.tsx:10`](../components/storefront/testimonials.tsx), [`journal.tsx:12`](../components/storefront/journal.tsx), [`sanctuary.tsx:10`](../components/storefront/sanctuary.tsx). Token at [`app/globals.css:61`](../app/globals.css). |
| G2 | Minor | **False gap** | Announcement bar already `text-label-sm` in Stitch and live. |

## 6. Parity backlog

Gap map from the earthhitta stitch audit against Stitch project `14477927101625137337`, checked against current `shop-on-supabase` (post-[#13](https://github.com/raghavrallan/EARTHHITTA/pull/13) / [#14](https://github.com/raghavrallan/EARTHHITTA/pull/14)). Citations verified against the files on disk. Brought forward from closed [#15](https://github.com/raghavrallan/EARTHHITTA/pull/15) (`docs/design-gap-map` @ `24b714d`).

**Process:** one branch + PR per item, named `design/<page>`; **stitch posts a design verdict on every UI PR before the auditor approves and it merges**; update this file when each merges. Raghav delegated design and schema calls to the team; stitch decides parked content/schema for these items.

There is **no G3 or G4**. Type-scale tracking is Match (token + rendered overrides in §3).

### Auditor gates

Apply on every design-parity PR that touches these surfaces:

1. **/shop pagination (item 2):** When there is only one page, pagination controls still render **disabled**, with **no links** to empty pages. Implemented in [#17](https://github.com/raghavrallan/EARTHHITTA/pull/17): prev/next are `aria-disabled` spans when unavailable; pager is hidden when `catalog.total === 0`.
2. **Announcement bar amount:** Seeded copy at [`supabase/seed.sql:9-10`](../supabase/seed.sql) is a **complimentary ritual sample** offer. Seed stores `{{minimum_order}}`; `formatAnnouncement` renders `store_settings.minimum_order_cents`. That is **not** free shipping. Free shipping has its own threshold. Spec: an amount may render from a setting, but any amount shown must be **≥ ₹199** (minimum order / 19900 paise); otherwise drop the “over ₹X” part (see [Announcement bar copy](#announcement-bar-copy-global-content)).
3. **Schema work:** Each new table or column set gets its **own new migration file**. Enable RLS with **public read** and **admin-only write**. Cover with tests from the test monitor. Merging a PR does **not** apply migrations to hosted Supabase — applying to hosted goes through devops only with **Raghav’s explicit yes**.

### Newsletter on page rebuilds (items 2, 5, 6)

Page newsletter blocks reuse existing [`NewsletterForm`](../components/storefront/newsletter-form.tsx) with `variant="banner"` — same path as the sanctuary band and footer. No new table or server action.

Verified wiring:

- Form → `useActionState(subscribeToSanctuary, …)` at [`newsletter-form.tsx:15`](../components/storefront/newsletter-form.tsx)
- Footer mount: [`site-footer.tsx:44`](../components/storefront/site-footer.tsx); sanctuary mount: [`sanctuary.tsx:20`](../components/storefront/sanctuary.tsx)
- Server action [`subscribeToSanctuary`](../app/actions.ts) at [`app/actions.ts:102-125`](../app/actions.ts): zod via [`emailSchema`](../lib/validation.ts) ([`lib/validation.ts:3`](../lib/validation.ts)); `insert` into `newsletter_subscribers`; duplicate email (`23505`) → already joined via [`newsletterResult`](../lib/errors.ts)
- Table + RLS: [`newsletter_subscribers`](../supabase/migrations/20261206180000_earthhitta.sql) at migration lines 199–203; `newsletter_insert` for `anon`/`authenticated` (823–825); admin-only `newsletter_select` (827–829)

**Known gap (not a gate):** `subscribeToSanctuary` has no rate limiting and predates this backlog. Order rate limiting elsewhere does not cover newsletter inserts.

### Announcement bar copy (global content)

Verified seed announcement at [`supabase/seed.sql:9-10`](../supabase/seed.sql):

> Handcrafted in Small Batches | Rooted in Nature — Complimentary ritual sample with all orders over {{minimum_order}}

`formatAnnouncement` in [`lib/announcement.ts`](../lib/announcement.ts) substitutes `formatMoney(minimum_order_cents)` for chrome and home. When the minimum is missing or not positive, the helper drops the `over {{minimum_order}}` phrase. That line is a **free-sample / complimentary ritual sample** offer. It is **not** free shipping. Free shipping is a separate rule on `store_settings.free_shipping_threshold_cents` ([`supabase/seed.sql:11`](../supabase/seed.sql) = 7500 paise / ₹75; read by [`getShippingRule`](../lib/queries/commerce.ts) at [`lib/queries/commerce.ts:144-158`](../lib/queries/commerce.ts)).

| Fact | Value | Citation |
| --- | --- | --- |
| Announcement string | Complimentary ritual sample … over `{{minimum_order}}` | [`supabase/seed.sql:9-10`](../supabase/seed.sql); resolved in [`lib/announcement.ts`](../lib/announcement.ts); rendered at [`components/storefront/site-chrome.tsx:55`](../components/storefront/site-chrome.tsx) |
| Free-shipping threshold (separate) | **7500 paise / ₹75** | [`supabase/seed.sql:11`](../supabase/seed.sql); [`lib/queries/commerce.ts:144-158`](../lib/queries/commerce.ts) |
| Minimum order (checkout floor) | **19900 paise / ₹199** | [`supabase/migrations/20261210000000_minimum_order_value.sql:8-17`](../supabase/migrations/20261210000000_minimum_order_value.sql); cart default [`app/cart/page.tsx:33`](../app/cart/page.tsx) |

**Spec:** the amount may render from a setting, but **any amount shown must be ≥ ₹199** (19900 paise), because checkout refuses orders under the minimum. If the configured/sample threshold would display below ₹199, **drop the “over ₹X” part** from the copy. Do not treat this bar as free-shipping copy.

### Items

| ID | Severity | Surface | Gap + stitch-decided spec | Primary citations |
| --- | --- | --- | --- | --- |
| G1 | Major | Home sections | **Resolved** via [#14](https://github.com/raghavrallan/EARTHHITTA/pull/14). All **eight** home sections use `py-space-xl` (48px): botanicals, collections, craft, journal, philosophy, product-grid, sanctuary, testimonials (wired from [`home-screen.tsx:32-39`](../components/storefront/home-screen.tsx)). Token `--spacing-space-xl: 3rem` at [`app/globals.css:61`](../app/globals.css). | [`botanicals.tsx:10`](../components/storefront/botanicals.tsx), [`collections.tsx:12`](../components/storefront/collections.tsx), [`craft.tsx:10`](../components/storefront/craft.tsx), [`journal.tsx:12`](../components/storefront/journal.tsx), [`philosophy.tsx:10`](../components/storefront/philosophy.tsx), [`product-grid.tsx:61`](../components/storefront/product-grid.tsx), [`sanctuary.tsx:10`](../components/storefront/sanctuary.tsx), [`testimonials.tsx:10`](../components/storefront/testimonials.tsx) |
| 1 | Blocker | `/story` | Open [#19](https://github.com/raghavrallan/EARTHHITTA/pull/19). [`app/story/page.tsx`](../app/story/page.tsx) renders one [`EditorialArticle`](../components/storefront/editorial-article.tsx); design has six sections (hero with 4 stats, Kerala kitchen, dark “law of 40 vessels” band, 4 terroir cards, founder notebooks by Anita Bhalla, closing CTA). | [`app/story/page.tsx:30`](../app/story/page.tsx) |
| 2 | Major | `/shop` | Implemented in [#17](https://github.com/raghavrallan/EARTHHITTA/pull/17) (awaiting merge). h1 “Apothecary Dispensary & Botanical Formulations”; left Dispensary Filters; ritual chips (All / Skincare / Teas); Batch 04 featured card; micro-brew pull quote; inbox via `NewsletterForm` `banner`; pagination always when results exist (disabled on one page; hidden when empty). Static Batch 04 / quote copy: [Static copy on `/shop`](#static-copy-on-shop). `pageSize = 12` unchanged. | [`app/shop/page.tsx`](../app/shop/page.tsx), [`lib/queries/catalog.ts:21`](../lib/queries/catalog.ts) |
| 3 | Major | PDP | Open [#18](https://github.com/raghavrallan/EARTHHITTA/pull/18). **UI copy only** for section labels in [`product-detail.tsx`](../components/storefront/product-detail.tsx): “Named in this formulation” → “Four Pillar Botanicals” ([`:226`](../components/storefront/product-detail.tsx)); “Other formulations” → “Designed to Pair in Synergy” ([`:261`](../components/storefront/product-detail.tsx)). Craft / “21-Day Snehapaka Method” title, ritual, and results copy come from **product/editorial data**, not hardcoded renames: live craft band title/intro from `editorial_pages` slug `home-craft` via [`getFormulationNotes`](../lib/queries/product-page.ts) ([`product-page.ts:66-83`](../lib/queries/product-page.ts)); step cards from `craft_steps` ([`product-page.ts:51`](../lib/queries/product-page.ts), [`:68-74`](../lib/queries/product-page.ts)) rendered at [`product-detail.tsx:201-213`](../components/storefront/product-detail.tsx) (Stitch/PR maps `step_number` to **Phase 0N** labels). Accordions after how-to; trust badges near CTA; richer reviews summary. **Schema:** new product-images table (gallery); variants table (sizes); ritual / results content fields on product data; seed placeholder copy from Stitch. Each table/column set = own migration + RLS (public read, admin-only write); tests from the test monitor; hosted apply only via devops with Raghav’s yes (see schema auditor gate). | Labels [`:226`](../components/storefront/product-detail.tsx), [`:261`](../components/storefront/product-detail.tsx); craft data [`product-page.ts:51`](../lib/queries/product-page.ts), [`:66-83`](../lib/queries/product-page.ts); cards [`product-detail.tsx:201-213`](../components/storefront/product-detail.tsx); how-to [`:164-169`](../components/storefront/product-detail.tsx); reviews [`:298+`](../components/storefront/product-detail.tsx) |
| 4 | Major | `/ingredients` | Open [#22](https://github.com/raghavrallan/EARTHHITTA/pull/22) for UI. **Content shipped in [#31](https://github.com/raghavrallan/EARTHHITTA/pull/31):** seed a **6th botanical** Amla (`Phyllanthus emblica`) at [`supabase/seed.sql:302`](../supabase/seed.sql); set `editorial_pages` slug `ingredients` title to **“The Living Pharmacopoeia: Sacred Botanicals of the Subcontinent.”** Remaining UI: hero 4-stat row (hero image falls back to the Stitch flatlay), richer botanical cards, six ritus matrix, dark “clean alchemy standard” band. **Dosha chips and card badges are deferred** until content or schema exists. Closing CTA must **not** promise a booking — label is **“ask us”**, linking to the FAQ. | [`app/ingredients/page.tsx:37-57`](../app/ingredients/page.tsx); seed botanicals + ingredients editorial |
| 5 | Major | `/journal` | Open [#27](https://github.com/raghavrallan/EARTHHITTA/pull/27). h1 “The Journal (Stories Inspired by Nature)”; first post as featured hero; category chips from `post.category` (**no chip counts**); newsletter via `NewsletterForm` `banner`. Decorative issue / monograph / charter / PDF blocks are **dropped on purpose**. Author byline waits for [#29](https://github.com/raghavrallan/EARTHHITTA/pull/29). Live: `PageIntro` title “Readings on rhythmic living”, equal card grid. | [`app/journal/page.tsx:29-44`](../app/journal/page.tsx) |
| 6 | Major | `/journal/[slug]` | Open [#20](https://github.com/raghavrallan/EARTHHITTA/pull/20). Two-column [`editorial-article.tsx`](../components/storefront/editorial-article.tsx) with TOC from headings, pull quote, related-product aside, botanical archive strip, newsletter via `NewsletterForm` `banner`. **Schema:** `journal_posts.author` (and the article byline) ships in [#29](https://github.com/raghavrallan/EARTHHITTA/pull/29) — own migration + RLS/tests per schema gate (column absent today at [`journal_posts`](../supabase/migrations/20261206180000_earthhitta.sql) ~124–137). | [`editorial-article.tsx:23-41`](../components/storefront/editorial-article.tsx); [`app/journal/[slug]/page.tsx`](../app/journal/[slug]/page.tsx) |
| 7 | Major | `/shop/[slug]` (`teas`, `face-oils-ubtans`, `hair-lip`) | Open [#21](https://github.com/raghavrallan/EARTHHITTA/pull/21). Hero from `collections.image_url` + eyebrow (extend select); **tabs only if they filter** (no non-filtering value-card tabs); grid; ingredient story; ritual steps; dark brand band; FAQ reusing `/pages/faq`. **Schema:** `collections.headline` ships in [#29](https://github.com/raghavrallan/EARTHHITTA/pull/29) (own migration, seeded with Stitch design h1s; keep `collections.name` for nav; RLS/tests per schema gate). Live: `PageIntro` + grid; select is `id, slug, name, description` only. | [`app/shop/[slug]/page.tsx:43-44`](../app/shop/[slug]/page.tsx); select [`lib/queries/catalog.ts:68`](../lib/queries/catalog.ts) |
| 8 | Minor | Home journal teasers | Layout OK. **Content resolved in [#31](https://github.com/raghavrallan/EARTHHITTA/pull/31):** seed `published_at` so Slow Evening Tea, Micro-Batches, and Abhyanga lead [`lib/queries/home.ts`](../lib/queries/home.ts) latest-3 teasers. | [`lib/queries/home.ts:126-130`](../lib/queries/home.ts); seed posts [`supabase/seed.sql:487+`](../supabase/seed.sql) |

Header, `/journal` screen pick, and commerce exceptions stay under [Accepted exceptions](#accepted-exceptions).

## 7. How to keep this doc current

Every design-fix PR must:

1. Update this file — especially [Parity status](#5-parity-status), [Parity backlog](#6-parity-backlog), and [Accepted exceptions](#accepted-exceptions)
2. Update [BUGS.md](BUGS.md) when the mismatch was a visible bug

Also record completed behavior changes in [audit/CHANGELOG.md](audit/CHANGELOG.md) per `.cursor/rules/keep-docs-current.mdc`.

## Follow-ups from #20 (journal article)

| Area | Note |
| --- | --- |
| Journal article pairings | `/journal/[slug]` “Ritual Apothecary Pairings” uses `listPublishedProducts(3)` (first three by `sort_order`). Pairings keyed to the essay need owner content or schema. |
| Journal author row | Tracked as item 6 / [#29](https://github.com/raghavrallan/EARTHHITTA/pull/29) (`journal_posts.author`). |
| Journal seasonal / pharmacopeia widgets | Stitch aside blocks need structured content before they ship. |

