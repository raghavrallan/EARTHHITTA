# Security

Earthhitta baseline browser and route security for Phase 3 PR **3G.1**. No secret values belong in this file — env **names** only.

## Security headers & CSP

Headers are built by pure helpers in `lib/security-headers.ts` and applied in `next.config.ts` via `async headers()` for source `/(.*)` (Vercel Hobby compatible). `vercel.json` is unchanged: it still only gates deployments with `git.deploymentEnabled` and `ignoreCommand`.

| Header | Value / notes |
| --- | --- |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `X-Frame-Options` | `DENY` (defense in depth with CSP `frame-ancestors`) |
| `Permissions-Policy` | Camera, microphone, geolocation, browsing-topics, and related features locked down; `payment=(self "https://api.razorpay.com" "https://checkout.razorpay.com")` for Razorpay Checkout |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` when `VERCEL=1` (HTTPS at the edge). Local `pnpm start` over HTTP omits HSTS and `upgrade-insecure-requests`. |
| `Content-Security-Policy` | **Enforceable** (not Report-Only) for 3G.1 |

### CSP allow-list

Enforceable CSP is used because Next.js 16 hydration and Tailwind 4 need `'unsafe-inline'` for scripts/styles; with that carve-out, Razorpay Checkout.js, Supabase, allow-listed images, Google Material Symbols, and Vercel Analytics / Speed Insights load without Report-Only.

| Directive | Allows |
| --- | --- |
| `script-src` | `'self' 'unsafe-inline'` · `https://checkout.razorpay.com` · `https://va.vercel-scripts.com` |
| `style-src` | `'self' 'unsafe-inline'` · `https://fonts.googleapis.com` |
| `img-src` | `'self' data: blob:` · hosts from `images.remotePatterns` (Google LH3 + Supabase Storage hostname from `NEXT_PUBLIC_SUPABASE_URL`, with hosted fallback) · `https://*.supabase.co` · exact origin of `NEXT_PUBLIC_SUPABASE_URL` (including local `http://127.0.0.1:54321`) |
| `font-src` | `'self' data:` · `https://fonts.gstatic.com` |
| `connect-src` | `'self'` · `https://*.supabase.co` · `wss://*.supabase.co` · exact origin and matching `ws:`/`wss:` of `NEXT_PUBLIC_SUPABASE_URL` · `https://api.razorpay.com` · `https://lumberjack.razorpay.com` · Vercel vitals / scripts |
| `frame-src` | `https://api.razorpay.com` · `https://checkout.razorpay.com` |
| `object-src` | `'none'` |
| `base-uri` | `'self'` |
| `form-action` | `'self'` |
| `frame-ancestors` | `'none'` |
| `upgrade-insecure-requests` | When HSTS is enabled |

## Redirect allow-list

Canonical sanitizer: `sanitizeNextPath` / `isSafeRedirectPath` in `lib/security-headers.ts`. `safeNext` in `lib/navigation.ts` delegates to it (login, register, auth actions, auth callback). `proxy.ts` writes `?next=` through the same helper.

Rejected (fallback to a relative default such as `/account` or `/reset-password`):

- Protocol-relative URLs (`//evil.example`)
- Absolute external URLs (`https://evil.example`)
- Backslash tricks (`/\evil.example`)
- Scheme injections (`/javascript:…`)
- Control characters / CR-LF (including after one `decodeURIComponent` pass)
- Encoded open-redirect shapes (`/%2f%2fevil.example`)

Query strings may include percent-encoded spaces (`/shop?q=neem%20oil`); those stay in-app and are allowed. Whitespace in the path itself is rejected.

## Bearer / HMAC / CSRF posture

| Endpoint | Guard |
| --- | --- |
| Server Actions (forms, desk, checkout) | Next.js Origin validation (no custom CSRF tokens) |
| `POST /api/cart`, `POST /api/newsletter` | Same-origin `Origin` or `Referer` via `isSameOriginMutation` (403 when missing/mismatched); no PII in the body |
| `GET`/`POST /api/ops/jobs` | Bearer `JOBS_SECRET` or `CRON_SECRET` with `crypto.timingSafeEqual` → 401 |
| `GET`/`POST /api/ops/email` | Bearer `CRON_SECRET` via `isEmailOutboxCronAuthorized` (`timingSafeEqual`) → 401 |
| `POST /api/razorpay/webhook` | HMAC `RAZORPAY_WEBHOOK_SECRET` via `verifyRazorpayWebhook` (`timingSafeEqual`) → 400 |
| `GET`/`POST /api/newsletter/unsubscribe` | HMAC token (`NEWSLETTER_UNSUBSCRIBE_SECRET`); fail closed; no existence leak |
| Payment signature verify | `verifyRazorpayPayment` uses `timingSafeEqual` |

Error responses stay generic (no secrets, stack traces, or unnecessary PII). Cron and webhook routes do not rely on browser cookies for authorization.

## Supabase leaked-password protection

Skipped: Supabase **Pro** feature. Not enabled for this Hobby / current plan. Documented here so Phase 5 does not treat the absence as an accidental gap.

## Phase 3 RLS & `SECURITY DEFINER` audit (PR 3G.2)

Static audit of every file in `supabase/migrations/` (41 files through `20261225020000_rls_security_definer_hardening.sql`) on `shop-on-supabase`. Pure inventory for the stacked test monitor PR: `lib/rls-audit.ts` (`PHASE3_TABLE_AUDIT`, `SECURITY_DEFINER_AUDIT`, `CATALOG_AUDIT_EXPECTATIONS`). Never weaken RLS. Env **names** only — no secrets.

### Catalog posture (all `public`)

| Check | Result |
| --- | --- |
| Every `public` table has `ENABLE ROW LEVEL SECURITY` | Pass (31 tables) |
| Every `SECURITY DEFINER` function pins `search_path` (`public`, `public, pg_temp`, or `''`) | Pass (35 functions) |
| Every `SECURITY DEFINER` function has `PUBLIC` execute revoked | Pass |
| Unintended function overloads (same name, multiple live signatures) | None (`place_order` is 9-arg only; `quote_amounts` is 4-arg only) |

### Hardening migration (1 gap)

| Gap | Fix |
| --- | --- |
| `set_return_requests_updated_at()` (invoker trigger helper from `20261224190000_return_requests.sql`) still allowed default `PUBLIC`/`anon`/`authenticated` `EXECUTE` while sibling helpers (`set_customer_addresses_updated_at`, `customer_addresses_clear_other_defaults`, `set_discount_codes_updated_at`) already revoked | `20261225020000_rls_security_definer_hardening.sql` revokes `ALL` on that function from `PUBLIC`, `anon`, and `authenticated`. Does not change RLS policies. |

### Phase 3 table access matrix

Expected access under RLS + grants. `own` = rows where `user_id = auth.uid()` (or equivalent). `rpc-only` = no direct table write policy; path is a `SECURITY DEFINER` RPC. `admin` = `is_admin()` policy or admin RPC. `deny` = empty result / permission error.

| Table | Anon | Customer (non-admin) | Other user (cross-tenant) | Admin |
| --- | --- | --- | --- | --- |
| `order_refund_notes` | deny all | deny all | deny all | SELECT + INSERT; no UPDATE/DELETE |
| `email_outbox` | deny all | deny all | deny all | SELECT only; enqueue/claim via service-role RPCs |
| `customer_addresses` | deny all | own CRUD | deny all | no broader table policy |
| `wishlist_items` | deny all | own SELECT/INSERT/DELETE; no UPDATE | deny all | no broader table policy |
| `return_requests` | deny all | own SELECT + eligible INSERT; no UPDATE/DELETE | deny all | SELECT; mutations via approve/reject/complete RPCs |
| `inquiries` | SELECT/UPDATE/DELETE deny; INSERT via `submit_inquiry` only | same | deny all | SELECT + UPDATE via `is_admin()` |
| `inquiry_attempts` | deny all (no public policies) | deny all | deny all | deny all (internal ledger) |
| `stock_ledger` | deny all | deny all | deny all | SELECT only; append-only (privileges revoked + BEFORE UPDATE trigger) |
| `discount_codes` | deny all | deny all (no listing) | deny all | full CRUD via `is_admin()` |
| `discount_redemptions` | deny all | deny all | deny all | SELECT only; writes inside `place_order` |
| `customer_notes` | deny all | deny all | deny all | full CRUD via `is_admin()` |

### Phase 3 / commerce `SECURITY DEFINER` RPCs (execute posture)

| Function | `search_path` | `PUBLIC` execute | Who may call |
| --- | --- | --- | --- |
| `mark_order_returned(uuid)` | `public, pg_temp` | revoked (+ anon) | Admin (`authenticated` + `is_admin()` check) |
| `enqueue_email_outbox(...)` | `public, pg_temp` | revoked (+ anon/authenticated) | `service_role` |
| `claim_email_outbox(integer)` | `public, pg_temp` | revoked (+ anon/authenticated) | `service_role` |
| `expire_stale_orders()` | `public, pg_temp` | revoked (+ anon/authenticated) | `service_role` |
| `set_default_customer_address(uuid)` | `public, pg_temp` | revoked (+ anon) | Owner (`authenticated`) |
| `is_order_return_eligible(uuid)` | `public, pg_temp` | revoked (+ anon) | `authenticated` (INSERT WITH CHECK / helpers) |
| `get_own_order_return_window(uuid)` | `public, pg_temp` | revoked (+ anon) | Owner |
| `approve_return_request` / `reject_return_request` / `complete_return_request` | `public, pg_temp` | revoked (+ anon) | Admin |
| `submit_inquiry(...)` | `public, pg_temp` | revoked | anon + authenticated + service_role |
| `check_inquiry_rate_limit` / `inquiry_client_ip_from_headers` | `public, pg_temp` | revoked (+ anon/authenticated) | Internal |
| `admin_adjust_product_stock(...)` | `public, pg_temp` | revoked (+ anon) | Admin / service_role |
| `reject_stock_ledger_mutation()` | `''` | revoked (+ anon/authenticated) | Trigger only |
| `quote_amounts(integer, text, uuid, text)` | `public, pg_temp` | revoked (+ anon/authenticated) | Internal |
| `place_order(text × 9)` | `public, pg_temp` | revoked (+ anon) | `authenticated` |
| `cancel_order(uuid)` | `public, pg_temp` | revoked (+ anon) | Owner unpaid or admin |
| `product_units_sold()` | `public` | revoked (+ anon) | Admin |
| `get_own_order_shipment(uuid)` | `public` | revoked (+ anon) | Owner |
| `submit_review` / `list_reviews` / `delete_review` | pinned | revoked | Buyer / public list / author-or-admin |
| `set_discount_codes_updated_at()` | `public, pg_temp` | revoked (+ anon/authenticated) | Trigger only |

Full name list and notes: `lib/rls-audit.ts` → `SECURITY_DEFINER_AUDIT`. Negative anon / customer / cross-tenant DB assertions for these tables and RPCs are owned by the test monitor stacked PR on `tests/commerce.mjs` (`pnpm test:db`) — this PR does not edit `tests/`.

## Related docs

- [AUTHENTICATION_AND_AUTHORIZATION.md](AUTHENTICATION_AND_AUTHORIZATION.md) — roles and session
- [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) — tables, RPCs, hardening migration
- [TESTING_STRATEGY.md](TESTING_STRATEGY.md) — `pnpm test:db` catalog / negative RLS coverage (test monitor)
- [OPERATIONS.md](OPERATIONS.md) — jobs, email outbox, webhooks (env **names**)
- [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) — env inventory
- [features/FEATURE_MAP.md](features/FEATURE_MAP.md) — `security-headers` and `rls-audit` feature blocks
