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
| h1 tracking | `-0.025em` | [`app/globals.css:32`](../app/globals.css) `--text-display--letter-spacing: -0.02em` | **Code differs** (`-0.02em`) |
| h1 line-height | `1.08` | [`app/globals.css:31`](../app/globals.css) `--text-display--line-height: 1.08` | Match |
| h2 | 40px | [`app/globals.css:34`](../app/globals.css) `--text-headline-lg: 2.5rem` (40px) | Match |
| h3 | 28px | [`app/globals.css:38`](../app/globals.css) `--text-headline-md: 1.75rem` (28px) | Match |
| Buttons | 12px, weight 600, tracking `0.05em` | [`app/globals.css:51-54`](../app/globals.css) `--text-label: 0.75rem` (12px), weight `600`, letter-spacing `0.08em` | Size/weight match; **tracking differs** (`0.08em` in code) |
| Announcement bar | `text-label-sm` 11px, weight 500, tracking `0.1em` | [`app/globals.css:55-58`](../app/globals.css) `--text-label-sm: 0.6875rem` (11px), weight `500`, tracking `0.1em`; applied at [`components/storefront/site-chrome.tsx:55`](../components/storefront/site-chrome.tsx) | Match (every Stitch screen with an announcement bar uses the same token) |

### Spacing

| Token / usage | Audit | Code | Status |
| --- | --- | --- | --- |
| Section padding | 48px top and bottom (`py-space-xl`) | No `--spacing-space-xl` / `py-space-xl` token in [`app/globals.css`](../app/globals.css). All eight home sections use `py-16 lg:py-24` (64px / 96px) — see G1 | **Mismatch** — see G1 |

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
| Account (desktop and mobile) | `/account` | [`app/account/page.tsx`](../app/account/page.tsx) |

## 5. Parity status

First audit on **2026-12-10**: **0 of 14** screens matched (audit ran before the `/journal` pick). With Botanical Journal dropped, **13 storefront screens** are in scope for parity going forward (**0 of 13** still unmatched at the page level). Global color/font tokens and the announcement-bar `text-label-sm` match; remaining type-scale notes in §3 are tracking-only. **One** known global mismatch remains (G1). G2 was a false gap: Stitch already uses `text-label-sm` (11px / 500 / `0.1em`), matching live [`components/storefront/site-chrome.tsx:55`](../components/storefront/site-chrome.tsx).

### Known global mismatches

| ID | Severity | Expected | Live | Citation |
| --- | --- | --- | --- | --- |
| G1 | Major | Section padding 48px (`py-space-xl` / `--spacing-space-xl: 3rem`) | `py-16 lg:py-24` (64px / 96px) on all eight home sections | [`botanicals.tsx:10`](../components/storefront/botanicals.tsx), [`collections.tsx:12`](../components/storefront/collections.tsx), [`craft.tsx:10`](../components/storefront/craft.tsx), [`journal.tsx:12`](../components/storefront/journal.tsx), [`philosophy.tsx:10`](../components/storefront/philosophy.tsx), [`product-grid.tsx:61`](../components/storefront/product-grid.tsx), [`sanctuary.tsx:10`](../components/storefront/sanctuary.tsx), [`testimonials.tsx:10`](../components/storefront/testimonials.tsx) |

G1 is in flight as [PR #14](https://github.com/raghavrallan/EARTHHITTA/pull/14) (`design/g1-g2-global-spacing-announcement`), which adds `--spacing-space-xl: 3rem` to `app/globals.css` and switches those sections to `py-space-xl`. That PR covers **G1 only** (announcement-bar G2 was dropped; Stitch confirmed live `text-label-sm`).

## 6. Parity backlog

Gap map from the earthhitta stitch audit against Stitch project `14477927101625137337`, checked read-only against `shop-on-supabase` (and this branch’s tree). Citations below were verified against the files on disk before recording.

**Process:** one branch + PR per item, named `design/<page>`; stitch gives a verdict per PR; update this file when each merges.

### Auditor gates

Apply on every design-parity PR that touches these surfaces:

1. **/shop pagination (item 2):** When there is only one page, pagination controls still render **disabled**, with **no links** to empty pages. (Live today hides the nav when `pages <= 1` at [`app/shop/page.tsx:98`](../app/shop/page.tsx).)

### Newsletter on page rebuilds (items 2, 5, 6)

Page newsletter blocks reuse existing [`NewsletterForm`](../components/storefront/newsletter-form.tsx) with `variant="banner"` — same path as the sanctuary band and footer. No new table or server action.

Verified wiring:

- Form → `useActionState(subscribeToSanctuary, …)` at [`newsletter-form.tsx:15`](../components/storefront/newsletter-form.tsx)
- Footer mount: [`site-footer.tsx:44`](../components/storefront/site-footer.tsx); sanctuary mount: [`sanctuary.tsx:20`](../components/storefront/sanctuary.tsx)
- Server action [`subscribeToSanctuary`](../app/actions.ts) at [`app/actions.ts:102-125`](../app/actions.ts): zod via [`emailSchema`](../lib/validation.ts) ([`lib/validation.ts:3`](../lib/validation.ts)); `insert` into `newsletter_subscribers`; duplicate email (`23505`) → already joined via [`newsletterResult`](../lib/errors.ts)
- Table + RLS: [`newsletter_subscribers`](../supabase/migrations/20261206180000_earthhitta.sql) at migration lines 199–203; `newsletter_insert` for `anon`/`authenticated` (823–825); admin-only `newsletter_select` (827–829)

**Known gap (not a gate):** `subscribeToSanctuary` has no rate limiting and predates this backlog. Order rate limiting elsewhere does not cover newsletter inserts.

### Items

| ID | Severity | Surface | Gap (design vs live) | Primary citations |
| --- | --- | --- | --- | --- |
| G1 | Major | Home sections | 48px section padding (`py-space-xl`) on all eight home sections; live uses `py-16 lg:py-24`. In flight: PR #14 (G1 only). | Eight files listed under [Known global mismatches](#known-global-mismatches) |
| 1 | Blocker | `/story` | [`app/story/page.tsx`](../app/story/page.tsx) renders one [`EditorialArticle`](../components/storefront/editorial-article.tsx); design has six sections (hero with 4 stats, Kerala kitchen, dark “law of 40 vessels” band, 4 terroir cards, founder notebooks by Anita Bhalla, closing CTA). | [`app/story/page.tsx:30`](../app/story/page.tsx) |
| 2 | Major | `/shop` | h1 should be “Apothecary Dispensary & Botanical Formulations”; left “Dispensary Filters” column instead of the top filter form; chip row; “Batch 04” featured card; pull-quote banner; “A Little Nature in Your Inbox” newsletter via `NewsletterForm` `banner` variant; pagination always rendered (disabled when one page — see pagination gate). Live: title “Shop all formulations”, top GET form, nav only when `pages > 1`. `pageSize = 12` in [`lib/queries/catalog.ts:21`](../lib/queries/catalog.ts) vs ~6 seeded products. | [`app/shop/page.tsx:48-52`](../app/shop/page.tsx) (intro), [`:53-76`](../app/shop/page.tsx) (filter form), [`:98-113`](../app/shop/page.tsx) (pagination), [`lib/queries/catalog.ts:21`](../lib/queries/catalog.ts) |
| 3 | Major (UI only) | PDP | In [`product-detail.tsx`](../components/storefront/product-detail.tsx): rename “Named in this formulation” → “Four Pillar Botanicals”, “Other formulations” → “Designed to Pair in Synergy”; craft block → 21-Day Snehapaka Method; accordions after how-to; trust badge row near CTA; richer reviews summary. | [`:226`](../components/storefront/product-detail.tsx), [`:261`](../components/storefront/product-detail.tsx), craft title default [`:182-184`](../components/storefront/product-detail.tsx), how-to [`:164-169`](../components/storefront/product-detail.tsx), reviews [`:298+`](../components/storefront/product-detail.tsx) |
| 4 | Major | `/ingredients` | Hero 4-stat row, filter chips, richer botanical cards, six ritus matrix, dark “clean alchemy standard” band, closing CTA. Live: one `EditorialArticle` plus a simple botanicals grid. | [`app/ingredients/page.tsx:37-57`](../app/ingredients/page.tsx) |
| 5 | Major | `/journal` | h1 “The Journal (Stories Inspired by Nature)”; first post as featured hero; category chips from `post.category`; newsletter via `NewsletterForm` `banner` variant. Live: `PageIntro` title “Readings on rhythmic living”, equal card grid. | [`app/journal/page.tsx:29-44`](../app/journal/page.tsx) |
| 6 | Major | `/journal/[slug]` | [`editorial-article.tsx`](../components/storefront/editorial-article.tsx) two-column with TOC from headings, pull quote, related-product aside, botanical archive strip, newsletter via `NewsletterForm` `banner` variant. Live: single-column article. | [`components/storefront/editorial-article.tsx:23-41`](../components/storefront/editorial-article.tsx); wired from [`app/journal/[slug]/page.tsx`](../app/journal/[slug]/page.tsx) |
| 7 | Major | `/shop/[slug]` (`teas`, `face-oils-ubtans`, `hair-lip`) | Hero from `collections.image_url` + eyebrow (extend select in catalog query); value cards/tabs; grid; ingredient story; ritual steps; dark brand band; FAQ reusing `/pages/faq`. Live: `PageIntro` + product grid only; collection select is `id, slug, name, description` (no `image_url` / `eyebrow`). | [`app/shop/[slug]/page.tsx:43-44`](../app/shop/[slug]/page.tsx); select [`lib/queries/catalog.ts:68`](../lib/queries/catalog.ts) |
| 8 | Minor | Home journal teasers | [`lib/queries/home.ts`](../lib/queries/home.ts) picks latest 3 published posts; mismatch is seed `published_at`, not layout. | [`lib/queries/home.ts:126-130`](../lib/queries/home.ts) |

### Waiting on owner (schema/content)

Open questions only — **no spec**. Raghav’s call:

- **PDP gallery, sizes, ritual, and lunar-results** — need new schema and/or content before UI can match Stitch.
- **/ingredients h1** — comes from `editorial_pages` slug `ingredients` title (DB content), plus whether a 6th botanical is added.
- **Journal article author row** — `journal_posts` has no `author` column today; adding one is a schema/content decision.
- **Collection h1s** — come from `collections.name` (content), not hard-coded copy.

Header, `/journal` screen pick, and commerce exceptions stay under [Accepted exceptions](#accepted-exceptions).

## 7. How to keep this doc current

Every design-fix PR must:

1. Update this file — especially [Parity status](#5-parity-status), [Parity backlog](#6-parity-backlog), and [Accepted exceptions](#accepted-exceptions)
2. Update [BUGS.md](BUGS.md) when the mismatch was a visible bug

Also record completed behavior changes in [audit/CHANGELOG.md](audit/CHANGELOG.md) per `.cursor/rules/keep-docs-current.mdc`.
