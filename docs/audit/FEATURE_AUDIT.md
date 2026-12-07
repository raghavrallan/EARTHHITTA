# Feature audit

Status is what was checked on 6 Dec 2026 against local Supabase and `pnpm dev`.

## Catalog and home

- Purpose: show the published formulations and the workshop pages.
- Stitch: flagship home, shop, collections, product detail.
- Frontend: `app/page.tsx`, `app/shop`, `app/products/[slug]`, existing storefront components.
- Backend: `lib/queries/home.ts`, `lib/queries/catalog.ts`.
- Tables: `products`, `collections`, `editorial_pages`, `botanicals`, `craft_steps`, `journal_posts`, `store_settings`, `review_rating_rows()`.
- Validation: shop query string is narrowed to known sort and ritual values.
- Security: anonymous read of published rows only.
- Tests: home rendered in the browser with six products and “No reviews yet”. `/shop`, `/shop/teas`, and the Kumkumadi page returned HTTP 200.
- Limit: collection pages use the shop card, not a separate long artboard. Counts on the home tiles are the real product counts, so they do not say “6 blends” when two teas exist.
- Status: working.

## Bag and checkout

- Purpose: reserve stock for a signed-in customer.
- Stitch: cart and checkout.
- Frontend: `/cart`, `/checkout`, `CartEditor`, `CheckoutForm`.
- Backend: cart RLS plus `place_order`.
- Tables: `carts`, `cart_items`, `orders`, `order_items`, `products`, `store_settings`.
- Rules: quantity 1–10, stock lock, shipping and tax from settings, price snapshot on the line.
- Tests: `pnpm test:db` passed. In the browser, one tin quoted at $32 + $8 delivery + $0 tax = $40, checkout opened the order page, and cancel restored stock to 40. That verification order was then deleted so the local order book is empty.
- Limit: no card charge.
- Status: working for order placement. Payment is not implemented.

## Account and auth

- Purpose: a session, a profile, and order history.
- Stitch: customer account. Login, register, forgot, and reset were not in Stitch and were drawn in the same type and color.
- Tests: signed-out add-to-bag redirected to `/login?next=/`. Admin sign-in returned home and the account link pointed at `/account`. Anonymous `/cart` and `/admin` returned 307 to login. Register and the mail catcher reset were not clicked.
- Status: sign-in, sign-out path, and route protection work. Register and reset are implemented and unclicked.

## Reviews and newsletter

- Reviews require a purchase and are empty until one exists. The home section says so.
- Newsletter inserts a lowercased email. Duplicate handling is in the action. The form was not submitted in the browser.
- Status: review rule is in SQL and covered by the fact that the empty state rendered. Newsletter is implemented, not clicked.

## Journal, story, ingredients, policies

- HTTP 200 for `/journal`, `/journal/slowing-down`, `/story`, `/ingredients`, `/pages/faq`, and `/search?q=tulsi`.
- Bodies are the seeded essays and pages. The article screen’s title is the essay `slowing-down`. The essay text is original workshop copy stored in the database, not a paste of the Stitch HTML.
- Status: working as published pages. Not pixel copies of the tall artboards.

## Admin desk

- Stitch: operations, CRM, catalog, orders, journal, SEO.
- The desk uses the shop colors in a rail, a top bar, and tables: date-filtered counts, role changes, formulation edit, fulfill and cancel, essay edit, search titles. `/admin/settings` edits shipping, tax basis points, the announcement, and the low-stock threshold. Currency is not on that form.
- Browser: the desk showed 1 order and $40 after checkout, then the cancelled row after cancel. Low stock correctly said nothing was at or under 8.
- Customers, formulation editor, journal editor, and SEO editor were not each submitted in the browser. They call the same admin check and RLS.
- Status: orders and the dashboard were verified. The other editors are implemented and unclicked.

## Explicitly absent

- Card payments. Prices are rupees. Checkout records an unpaid order while the Razorpay keys are unset.
- Seeded customers, reviews, or dashboard numbers.
- Instagram and Pinterest. The shop has no accounts there, so those links were removed.
- Storage buckets, Edge Functions, and realtime. They are not required for these workflows.
