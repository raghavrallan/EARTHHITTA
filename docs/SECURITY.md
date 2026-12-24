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

## Related docs

- [AUTHENTICATION_AND_AUTHORIZATION.md](AUTHENTICATION_AND_AUTHORIZATION.md) — roles and session
- [OPERATIONS.md](OPERATIONS.md) — jobs, email outbox, webhooks (env **names**)
- [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) — env inventory
- [features/FEATURE_MAP.md](features/FEATURE_MAP.md) — `security-headers` feature block
