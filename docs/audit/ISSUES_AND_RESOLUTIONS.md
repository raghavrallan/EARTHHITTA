# Issues and resolutions

The living list, including open bugs, is [../BUGS.md](../BUGS.md). This table is the fixed set.

| Issue | Resolution |
| --- | --- |
| Cart additions had a race condition: concurrent additions of the same product could overwrite each other (read-modify-write pattern). Two simultaneous +1 operations would result in +1 instead of +2. | Added `increment_cart_quantity` SQL function that atomically increments quantity with `UPDATE quantity = quantity + amount`. Migration `20261209120000_atomic_cart_increment.sql`. |
| Order placement had no idempotency protection. Users could create duplicate orders by double-clicking "Place order", retrying on timeout, or using multiple tabs. | Added check for recent orders within 30-second window in `placeOrder` action. Returns existing order ID with error message if too recent. |
| Payment webhook marked orders as paid without verifying the payment amount matched the order total. Defense-in-depth issue. | Webhook now reads order `total_cents` and verifies it matches the Razorpay payment entity amount and currency is INR before marking paid. Returns 400 on mismatch. |
| Cart editor quantity input allowed invalid values (negative, zero, > max) with no client-side validation. Poor UX with server round-trip for every keystroke error. | Added client-side validation in cart editor before server call. Invalid input reset on blur. Immediate error feedback without server round-trip. |
| Displayed checkout quote could differ from actual order if cart was modified in another tab between viewing `/checkout` and clicking "Place order". | Added `cart_quote` revalidation at order placement. Action ensures cart is not empty and returns current quote before proceeding. |
| Prices, shipping, and the banner were shown in dollars. | `formatMoney` prints rupees. The formulation and settings fields say rupees. `store_settings.currency` is `INR`. The banner says over ₹75. The integers already stored were not multiplied by an exchange rate. |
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
