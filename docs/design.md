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
| h1 tracking | `-0.025em` | [`app/globals.css:32`](../app/globals.css) `--text-display--letter-spacing: -0.02em` | **Code differs** (`-0.02em`) — see G3 |
| h1 line-height | `1.08` | [`app/globals.css:31`](../app/globals.css) `--text-display--line-height: 1.08` | Match |
| h2 | 40px | [`app/globals.css:34`](../app/globals.css) `--text-headline-lg: 2.5rem` (40px) | Match |
| h3 | 28px | [`app/globals.css:38`](../app/globals.css) `--text-headline-md: 1.75rem` (28px) | Match |
| Buttons | 12px, weight 600, tracking `0.05em` | [`app/globals.css:51-54`](../app/globals.css) `--text-label: 0.75rem` (12px), weight `600`, letter-spacing `0.08em` | Size/weight match; **tracking differs** (`0.08em` in code) — see G4 |
| Announcement bar | `text-label-sm` 11px, weight 500, tracking `0.1em` | [`app/globals.css:55-58`](../app/globals.css) `--text-label-sm: 0.6875rem` (11px), weight `500`, tracking `0.1em`; applied at [`components/storefront/site-chrome.tsx:55`](../components/storefront/site-chrome.tsx) | Match (every Stitch screen with an announcement bar uses the same token) |

### Spacing

| Token / usage | Audit | Code | Status |
| --- | --- | --- | --- |
| Section padding | 48px top and bottom (`py-space-xl`) | No `--space-xl` / `py-space-xl` token in [`app/globals.css`](../app/globals.css). All eight home sections use `lg:py-24` (96px) — see G1 | **Mismatch** — see G1 |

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
| Account (desktop and mobile) | `/account` | [`app/account/page.tsx`](../app/account/page.tsx) — **two** Stitch screens (desktop + mobile portal) share this one row |

The table has **12 rows** for **13 screens**: Account covers two Stitch screens on one route.

## 5. Parity status

First audit on **2026-12-10**: **0 of 14** screens matched (audit ran before the `/journal` pick). With Botanical Journal dropped, **13 storefront screens** are in scope for parity going forward (**0 of 13** still unmatched at the page level). Global color/font tokens and the announcement-bar `text-label-sm` match. Known global mismatches: **G1** (major), **G3** and **G4** (minor tracking). G2 was a false gap: Stitch already uses `text-label-sm` (11px / 500 / `0.1em`), matching live [`components/storefront/site-chrome.tsx:55`](../components/storefront/site-chrome.tsx). Mark **G1 resolved** once [#14](https://github.com/raghavrallan/EARTHHITTA/pull/14) merges.

### Known global mismatches

| ID | Severity | Expected | Live | Citation |
| --- | --- | --- | --- | --- |
| G1 | Major | Section padding 48px (`py-space-xl`) on all eight home sections | `lg:py-24` (96px) | [`philosophy.tsx:10`](../components/storefront/philosophy.tsx), [`collections.tsx:12`](../components/storefront/collections.tsx), [`craft.tsx:10`](../components/storefront/craft.tsx), [`product-grid.tsx:61`](../components/storefront/product-grid.tsx), [`botanicals.tsx:10`](../components/storefront/botanicals.tsx), [`testimonials.tsx:10`](../components/storefront/testimonials.tsx), [`journal.tsx:12`](../components/storefront/journal.tsx), [`sanctuary.tsx:10`](../components/storefront/sanctuary.tsx). Fix in [#14](https://github.com/raghavrallan/EARTHHITTA/pull/14). |
| G3 | Minor | h1 tracking `-0.025em` | `--text-display--letter-spacing: -0.02em` | [`app/globals.css:32`](../app/globals.css) |
| G4 | Minor | Button label tracking `0.05em` | `--text-label--letter-spacing: 0.08em` | [`app/globals.css:53`](../app/globals.css) |

## 6. Open owner decisions

None. Header, `/journal`, and business-rule exceptions are recorded under [Accepted exceptions](#accepted-exceptions). Per-page rebuilds proceed **one branch/PR each**.

## 7. How to keep this doc current

Every design-fix PR must:

1. Update this file — especially [Parity status](#5-parity-status) and [Accepted exceptions](#accepted-exceptions)
2. Update [BUGS.md](BUGS.md) when the mismatch was a visible bug

Also record completed behavior changes in [audit/CHANGELOG.md](audit/CHANGELOG.md) per `.cursor/rules/keep-docs-current.mdc`.
