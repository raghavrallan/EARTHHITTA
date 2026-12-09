# API and services

The app mutates data through Server Actions. The JSON route handlers are the only calls that belong in Apidog. Import [apidog/earthhitta.openapi.json](apidog/earthhitta.openapi.json) with Apidog’s OpenAPI import. The local server is `http://localhost:3000`. Copy the `sb-yagjnglohlhdazcabxvv-auth-token` cookie from a signed-in browser for the bag. Leave `JOBS_SECRET` and the Razorpay webhook secret out of a shared project.

Server Actions are not in that file. Next.js posts them as a flight body with an action id that changes on each build, so a saved curl stops working after the next compile. Checkout, the desk, and the profile forms stay in the browser.

## Route handlers

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/api/home` | Published home content from Postgres. |
| GET | `/api/cart` | The signed-in bag and quote. Empty when signed out. |
| POST | `/api/cart` | `{ productId, quantity? }`. 401 when signed out. |
| POST | `/api/newsletter` | `{ email }`. 400 for a bad address. Duplicate returns `{ created: false }`. |
| POST | `/api/razorpay/webhook` | Checks `X-Razorpay-Signature`. `payment.captured` sets `payment_status` to `paid` and queues `book_shipment`. `payment.failed` sets `failed` on an unpaid match and does not queue a courier. |
| POST | `/api/ops/jobs` | Bearer `JOBS_SECRET`. Claims up to 10 jobs and runs them. Returns `{ claimed, done, retried }`. |
| GET | `/auth/callback` | Browser redirect. Exchanges the email `code` and sends the person to `next`. |

## Server actions

| Action | File | Effect |
| --- | --- | --- |
| `addToCart`, `setCartQuantity`, `removeCartItem` | `app/actions.ts` | Bag lines for the signed-in cart. |
| `subscribeToSanctuary` | `app/actions.ts` | Newsletter insert. |
| `signIn`, `signUp`, `requestPasswordReset`, `updatePassword`, `signOut` | `app/auth/actions.ts` | Auth. |
| `placeOrder`, `markPaymentFailed`, `refreshAfterCheckout`, `cancelOrder`, `submitReview` | `app/checkout/actions.ts` | `placeOrder` checks the address and phone, then calls `place_order`. It creates a Razorpay order only when the currency is INR and the key id and secret are set. `markPaymentFailed` sets `failed` on that person's unpaid Razorpay order and does not book a courier. `refreshAfterCheckout` revalidates the shop after checkout. |
| `updateName`, `changePassword` | `app/account/actions.ts` | Profile and password. |
| `saveProduct`, `deleteProduct`, `saveJournal`, `saveSeo`, `saveSettings`, `setRole`, `fulfillOrderAction`, `cancelOrderAction` | `app/admin/actions.ts` | Desk. Admin only. `saveSettings` writes the announcement, shipping, tax basis points, and the low-stock threshold. It does not write `currency`. |

## SQL functions

`cart_quote`, `increment_cart_quantity`, `place_order`, `cancel_order`, `fulfill_order`, `submit_review`, `delete_review`, `list_reviews`, `review_rating_rows`, `set_customer_role`.

`increment_cart_quantity(uuid, integer)` atomically increments a cart item quantity. Checks stock availability and enforces max quantity of 10. Authenticated only.

Customers cannot insert or update `orders`, and they cannot insert into `product_reviews` directly. Those writes go through the functions, which run as the owner and check `auth.uid()` themselves. `razorpay_order_id` and `payment_status` are written with the service-role client. `paid` comes from the webhook only.
