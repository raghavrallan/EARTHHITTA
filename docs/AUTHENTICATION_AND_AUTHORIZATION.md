# Authentication and authorization

Supabase Auth stores the account. The password is hashed in `auth.users` and is never written to `profiles` or to React state. Sign-in is a server action. `@supabase/ssr` writes the access token and refresh token into cookies on that response (`path=/`, `sameSite=lax`, not `httpOnly`, about 400 days). The browser keeps those cookies and sends them back. The app does not copy the session into `localStorage` or into a client Supabase instance. `proxy.ts` refreshes the cookies and blocks anonymous requests to `/account`, `/cart`, `/checkout`, and `/admin`. It uses the same public key order as `supabaseAnonKey()` (anon, then publishable) and never the service role; missing URL or both public keys returns a generic HTTP 500. `createClient()` waits for the request with `connection()` before reading them, because the session expiry check uses the current time.

## Accounts

Registration collects a name, email, and a password of at least 8 characters. A trigger on `auth.users` inserts `profiles` with role `customer` and an empty cart. The name comes from user metadata. The role does not. A customer cannot change `profiles.role`. The database trigger rejects that update unless the caller is an admin or the service role.

Sign-out clears the session and returns home.

Changing the password on the profile requires the current password and a matching confirmation. The server signs in with the current password before it saves the new one. Other sessions for that account are signed out. The email reset link can still set a password, because that link proves access to the inbox.

Forgot-password sends a recovery link to `/auth/callback?next=/reset-password`. The callback exchanges the code for a session. The reset page sets a new password. On the hosted project that mail goes to the person's inbox. Hosted signup also requires the confirmation mail before sign-in.

`connection()` has to run inside the page's own `<Suspense>`. The account and desk layouts wrap their shells, and each page still wraps the call to `requireProfile()` or `requireAdmin()`.

## Roles

| Role | Can |
| --- | --- |
| Visitor | Read the published catalog, journal, story, and policies. Join the newsletter. Opt out via a signed-token link at `GET`/`POST /api/newsletter/unsubscribe` (HMAC secret env **name** `NEWSLETTER_UNSUBSCRIBE_SECRET`; no session required; invalid/tampered token → 400). |
| Customer | Everything a visitor can do, plus a bag, checkout, own orders, and a review after a purchase. Own `customer_addresses` CRUD (owner-only RLS; `set_default_customer_address`). Own `wishlist_items` select/insert/delete (never reserves stock; published-only on read). Own shipment tracking is via `get_own_order_shipment` only (status, courier, awb)—not a select on `shipments`, so `last_error` and `label_url` stay hidden. Own return window is via `get_own_order_return_window` (shipment status + delivered_at). Own return requests: select + eligible insert on `return_requests` (`is_order_return_eligible`; no update/delete). **Pay again** on own `placed` unpaid/failed orders under 30 minutes via `resumeOrderPayment` (reuses `razorpay_order_id`; zero stock change). Customers cannot select the newsletter list. |
| Admin | The customer actions, plus the desk: orders, formulations, customers, collections, reviews (moderate via `delete_review`), journal, search entries, confirm return & restore stock, manual refund notes on `/admin/orders/[id]`, the return-request queue on `/admin/returns`, and the newsletter harvest list on `/admin/newsletter` (PII emails + CSV export). Admin select on `shipments` (`shipments_admin`) is unchanged. Admin select/insert on `order_refund_notes` via `is_admin()`. Admin select on `return_requests` via `is_admin()`; approve/reject/complete via SECURITY DEFINER RPCs. Admin select on `newsletter_subscribers` via `is_admin()`; CSV export and the list page call `requireAdmin()`. `mark_order_returned` is admin-only (`is_admin()`). |

`/admin` redirects anyone who is not an admin to `/account`. Server actions call `requireAdmin()` again. Row Level Security is the third check. The desk header Sign out control calls the same `signOut` action as the shop account menu and clears the session cookies the same way. `/admin/orders/[id]` is a pack slip plus return confirmation plus an admin-only manual refund notes ledger: the page, `markOrderReturnedAction`, and `appendOrderRefundNote` call `requireAdmin()` and use the cookie-session client so `is_admin()` RLS / RPC checks apply; they do not use the service-role client. `/admin/returns` and its approve/reject/complete actions likewise use `requireAdmin()` plus the cookie-session client. `/admin/newsletter` and `/admin/newsletter/export` call `requireAdmin()` and read via the cookie-session client (`is_admin()` select RLS); non-admins are redirected away from the desk. Anon and customers cannot select or insert `order_refund_notes` or execute `mark_order_returned` / return-admin RPCs successfully. Newsletter unsubscribe updates use the service-role client after HMAC verification; there is no public UPDATE policy on `newsletter_subscribers`.

## What is not signed in

A visitor who adds to the bag is sent to `/login?next=` and comes back to the same path. The bag is not stored until they have an account.
