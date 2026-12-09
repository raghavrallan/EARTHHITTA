# Changelog

## 2026-12-09

- Fixed cart addition race condition with atomic `increment_cart_quantity` SQL function. Applied `20261209120000_atomic_cart_increment.sql`.
- Added idempotency protection to order placement: checks for recent orders within 30-second window to prevent double-submission.
- Payment webhook now verifies payment amount matches order total and currency is INR before marking order as paid (defense-in-depth).
- Order placement revalidates cart quote to ensure displayed total matches actual order when cart modified in another tab.
- Added defensive lower-bound check to `nextLineQuantity` helper function.

## 2026-12-08

- The product page follows the Kumkumadi detail layout: breadcrumb, gallery, buy box, craft, named botanicals, other formulations, and reviews. Prices stay in rupees. Invented volumes, subscriptions, dosha notes, and the herbalist credit stay off the page.
- The bag and checkout are full pages in the cart screen's two-column layout: formulation photos and the quote beside the delivery form. The bag changes quantity with steppers. Checkout shows the quantity and links back to the bag to change it. Amounts stay the quoted rupees. No card fields, gifts, or hold timers were added. The header bag icon still opens `/cart`.
- Feature tests now cover home ratings, shop query strings, sign-in redirects, reviews, the harvest list, desk totals, formulation archive, settings without currency, essay fields, and the policy slugs. Bag and checkout stay on `tests/commerce.mjs`. Razorpay and Shiprocket stay external. Story and ingredients stay built because those pages only read the database.
- Feature changes now update `docs/features/FEATURE_MAP.md` in the same pass. `pnpm test:features` runs the money and validation tests and checks that map. `docs/audit/FEATURE_AUDIT.md` stays the December browser record.
- Admin email and password are command arguments to `scripts/create-admin.mjs`. `.env.local` no longer holds `LOCAL_ADMIN_EMAIL`, `LOCAL_ADMIN_PASSWORD`, `SUPERADMIN_EMAIL`, or `SUPERADMIN_PASSWORD`. The script does not place an order.
- The shop shows rupees on every price, total, and shipping amount. Admin fields say rupees. `store_settings.currency` is `INR`, and the banner says over ₹75. The stored paise are the same numbers as before. Applied `20261208040000_catalog_inr.sql`.
- Number fields no longer show the browser's up and down arrows, which were drawing outside the box.
- Delivery and Formulations open a dialog to add a formulation, edit it, archive it off the shop, or delete it. An ordered formulation is archived instead of deleted.
- Rebuilt the admin desk as one shell: a rail, a top bar, and tables for customers, orders, formulations, journal, and search entries. The dashboard counts the real orders in the selected dates, including collection line totals and low stock. `/admin/settings` edits the announcement, shipping, tax basis points, and the low-stock threshold, and does not write currency.
- The home philosophy quote is signed Anita Bhalla, Founder. The story page uses the same name. The old name and the herbalist title are gone.
- Checkout collects a delivery phone and `place_order` stores it on the order. Applied `20261208013000_place_order_phone.sql` on the hosted database. The old 6-argument function is gone. Execute on the new function is granted to `authenticated` only.
- Admin orders show each order's phone. Admin customers show the latest order phone next to email and role. Null phones stay blank of any invented number.
- When `store_settings.currency` is INR and the Razorpay key id and secret are set, checkout creates the Razorpay order on the server, stores `razorpay_order_id`, and opens Checkout.js. The webhook is still the only writer of `payment_status = paid`, and that write queues `book_shipment`. A failed payment is `failed` and does not book a courier. The stored amounts are not converted, and checkout still says no card is charged until the Razorpay keys are set.

## 2026-12-07

- Added the operations desk, a Postgres job queue, and Shiprocket and Razorpay clients. Applied `20261207233000_operations.sql` on the hosted database. Checkout still does not charge a card.
- Links and buttons use a pointer. Text fields use a text cursor. Disabled controls use a blocked cursor.
- The header person icon opens an account menu with sign out. The account sidebar lists bag, shop, open orders, spend, the bag count, and sign out.
- Replaced the gray pulse and the plain "Loading…" lines with the wordmark leaf loader.
- The profile password form now requires the current password and a matching confirmation, then signs out other sessions.
- Pointed the app at hosted Supabase project `yagjnglohlhdazcabxvv`. Server code falls back to the secret key while the publishable key is empty.
- Filled the account home, profile, and order pages from the signed-in person's orders, bag, address, and reviews.
- Wrapped every desk page in Suspense so `connection()` is not called during prerender.
- Added `docs/BUGS.md` and `.cursor/rules/keep-docs-current.mdc` so later changes update these docs in the same pass.

## 2026-12-06

- Replaced the cookie cart and the file newsletter with Supabase Auth, Postgres, and Row Level Security.
- Added the shop, product, search, cart, checkout, account, journal, story, ingredients, policy, and auth routes.
- Added the admin desk for orders, formulations, customers, essays, and search entries.
- Seeded the merchant catalog and page copy. Did not seed customers or orders.
- Documented the schema, workflows, and the checks that passed.
