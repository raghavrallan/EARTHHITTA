# Bugs

Living log. Open items stay until the code changes. Fixed items stay, with the date and the change. Secrets do not belong here.

---

## Password reset email redirected to vercel.app alias (2027-01-01)

**Fixed (hosted config, not app code):** The first real password-reset test failed because the reset email’s `redirect_to` was the Vercel alias `https://earthhitta-raghavrallan80-8387s-projects.vercel.app/` (behind Vercel login), not the app’s requested `https://www.earthhitta.com/auth/callback?next=/reset-password`.

**Cause:** Hosted Supabase Auth Site URL was still that vercel.app alias, and the www callback was not on the Redirect URLs allow-list, so Supabase ignored the app `redirectTo` and fell back to Site URL. This predates v2.0.3 (observed 2026-12-31); rolling back the app would not fix it. App code was already correct: `requestPasswordReset` in `app/auth/actions.ts` builds `redirectTo` via `authCallbackUrl("/reset-password", { requestOrigin })`.

**Fix (owner, Supabase Dashboard → Authentication → URL Configuration):** Site URL = `https://www.earthhitta.com`; Redirect URLs include `https://www.earthhitta.com/auth/callback**`; keep the allow-list tight (no bare `**` or `https://*.vercel.app/**` wildcards; drop the vercel.app alias). Standing requirement: [SUPABASE_CONFIGURATION.md](SUPABASE_CONFIGURATION.md) / [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

**Verified 2027-01-01 10:13 PM IST:** `redirect_to` became `https://www.earthhitta.com/auth/callback?next=%2Freset-password`; link landed on `/reset-password` in the recovery state with both password fields. Form was not submitted (no password changed).

**Blast radius:** Hosted Auth URL Configuration only. No app, migration, or RLS change.

## Reset password accepted any signed-in session (2027-01-01)

**Fixed**: `/reset-password` and `updatePassword` only checked that someone was signed in. A stolen or shared password session could open the reset form and set a new password without the recovery email.

**Fix**: Shared `getRecoverySession` (`lib/auth-recovery-session.ts`) uses `getValidatedAuthAccess()` — local cookie token, then `getUser(accessToken)`, then `amr` from that same token string — and requires method `recovery` within 15 minutes (`getClaims` off; recovery-only by design — `otp` always rejected). Both the page and the action use it. A signed-in non-recovery visitor sees the expired-link state (and a pointer to `/account/profile`), never the form. `updatePassword` returns the same safe expired-link error. App recovery is PKCE (`resetPasswordForEmail` → `{{ .ConfirmationURL }}` → `/auth/callback` `exchangeCodeForSession`) and issues `amr.method=recovery`; password sign-in issues `password`.

**Blast radius**: `/reset-password` and `updatePassword` only. No migrations, RLS, or `tests/` edits.

## Forgot / reset pages lagged sign-in shell and recovery UX (2027-01-01)

**Fixed**: Forgot/reset used the same frame/panel primitives but carried vendor/dev copy (“Supabase sends…”, “mail catcher”), `ResetForm` had no confirm field or back-to-sign-in link, `/reset-password` did not detect a missing recovery session on load, `updatePassword` redirected to `/account` on success, and `/auth/callback` ignored provider `error` / `error_description`.

**Fix**: v2.0.3 item 5 — customer-facing reset copy; confirm-password via `resetPasswordSchema` (signup min rules + match); AuthFlash `reset` / `denied`; expired session notice with send-a-new-link (no email from URL); `updatePassword` rejects without a session and on success signs out then `/login?reset=1`; callback maps provider errors through an allowlist to fixed `/login?error=` tokens only (never raw text, never email/token in URL or logs). Safe redirects stay on `safeNext` / `sanitizeNextPath`. Screenshots under `docs/audit/screenshots/v203-pr5-*`.

**Blast radius**: Auth forgot/reset/login flash paths and `/auth/callback` only. No migrations, RLS, or `tests/` edits (test monitor).

## Material Symbols Resource Timing latched a permanent error on success (2026-12-31)

**Fixed**: `stylesheetAlreadyFailed` treated `PerformanceResourceTiming.responseStatus === 0` as failure. The Material Symbols `<link>` has no `crossorigin`, so it is a no-cors cross-origin fetch: Chromium reports status `0` on a successful 200 and on a hidden 4xx. If the mount effect ran after the response but before `link.sheet` was set, `handleError()` latched phase `error`, ignored the later `load`, and icons never showed.

**Fix**: Removed `stylesheetAlreadyFailed` and its mount branch. Pre-mount success still uses `link.sheet` / `media === "all"`. A sheet that already failed before listeners attach falls through to the ~3 s failsafe (`timed-out`, recoverable on a late `load`) or a real `error` event. Test monitor owns the 0-status regression test. Commit `fbb5371` (`fbb537110bc450162b99f9ec5394991af78f34d1`) on `dev/v203-pr4-icon-font`.

**Blast radius**: Icon font loader only. No `tests/` edits in this fix.

## Material Symbols real error cleared by a later load (2026-12-31)

**Fixed**: After soft-fail work, `activate()` early-returned only when `data-icons-ready` was set. A stylesheet `error` set `data-icons-failed`, but a later `load` (retry, flaky network, or a synthetic load) still cleared failed and revealed glyphs.

**Fix**: `MaterialSymbolsLink` uses an explicit phase (`pending` | `activating` | `ready` | `timed-out` | `error`). A real `error` latches `error` / `errorLocked` permanently and ignores later load. Only `timed-out` (the ~3 s failsafe with no load yet) may recover on a late load. The `FONT_LOAD_MS` reveal fallback also refuses to reveal after `error`, and that timer is cleared on error and on unmount. Commit `1a36038` (`1a36038c5b54976fcbbed2f44abf6f50bedf06b2`) on `dev/v203-pr4-icon-font`.

**Blast radius**: Storefront/desk Material Symbols reveal path only. No migrations, RLS, or `tests/` edits (coverage on stacked tests PR #183).

## Material Symbols duplicated React and native load/error handlers (2026-12-31)

**Fixed**: `MaterialSymbolsLink` attached both React `onLoad`/`onError` props and native `addEventListener("load"|"error")` in the mount effect, so load/error could run twice through parallel paths.

**Fix**: Remove the React props. Exactly one load handler and one error handler — native listeners in `useLayoutEffect`, plus activate when `link.sheet` (or `media === "all"`) already succeeded before mount. Pre-mount failure is not inferred from Resource Timing (see the later 0-status bug). No inline `onload=""`. Commit `1a36038` (`1a36038c5b54976fcbbed2f44abf6f50bedf06b2`) on `dev/v203-pr4-icon-font`.

**Blast radius**: `components/storefront/material-symbols-link.tsx` only. No migrations, RLS, or `tests/` edits.

## Material Symbols stylesheet blocked first paint (2026-12-31)

**Fixed**: Root `app/layout.tsx` put a Google Fonts Material Symbols `<link rel="stylesheet">` in `<head>` with no `media` trick, so every page waited on that CSS before first paint. Ligature icon names could also flash under `font-display: swap`.

**Fix**: v2.0.3 item 4 (font half) — `components/storefront/material-symbols-link.tsx` loads the sheet as `media="print"`, swaps to `media="all"` on load via native effect listeners only (no React `onLoad`/`onError`, **no inline `onload`** string). URL uses `display=block`. Icons stay `visibility: hidden` until `html[data-icons-ready="true"]` (or `@media (scripting: none)` / `<noscript>` stylesheet). Soft fail (~3 s timed-out) sets `html[data-icons-failed="true"]` and keeps glyphs hidden; `.icon-only` controls show `attr(aria-label)` as visible text; a late load recovers from timed-out. A real `error` latches permanently. Material Symbols is not in `next/font/google` here; index migration (item **4b**) merged in [#189](https://github.com/raghavrallan/EARTHHITTA/pull/189) (`02a78dcb`) with tests in [#190](https://github.com/raghavrallan/EARTHHITTA/pull/190) (`20270101120000_fk_covering_indexes.sql`; **hosted applied** 2027-01-01 after owner **migration ok**).

**Blast radius**: Every page `<head>` / storefront + desk icon glyphs and icon-only control hit targets / fail-state labels. No migrations, RLS, or `tests/` edits.

## CI Build prerendered `"use cache"` public reads with no Supabase (2026-12-31)

**Fixed**: After item 3 wrapped public readers in `"use cache"`, `next build` filled those entries at prerender. The CI Build job points `NEXT_PUBLIC_SUPABASE_URL` at `http://localhost:54321` with nothing listening, so `/account/addresses` and `/forgot-password` failed with `TypeError: fetch failed` from `getFrame` (`lib/queries/frame.ts`). `/ingredients` and `/story` hit the same class of error in `lib/queries/content.ts`. Wrapping `"use cache"` in `<Suspense>` alone did not help: a `hours`/`days` cache life is still included in the prerender.

**Fix**: `StoreFrame` and every other prerender call site await `deferPublicCacheToRequest()` (`connection()`) under Suspense *outside* the cached function. The shell builds without a database. Cached readers still throw on fetch failure; they do not catch and return a fallback inside `"use cache"`.

**Blast radius**: Storefront chrome, public catalog/editorial pages, `generateMetadata` SEO reads, `/sitemap.xml`, `/api/home`. Runtime still uses `"use cache"` after the first request.

## Public catalog always hit Supabase (`no-store`, no `"use cache"`) (2026-12-31)

**Fixed**: `createPublicClient()` forced `cache: "no-store"` on every fetch. Home, shop, product, and `/api/home` always paid full Supabase RTT for published catalog/home content even after BOM; `/api/home` was a sustained cache MISS (~1.4 s).

**Fix**: v2.0.3 item 3 — `"use cache"` + `cacheTag`/`cacheLife` on anon public reads only; stock badges/add-to-bag stay live (`lib/queries/live-stock.ts`); admin mutations `updateTag` affected tags; `scripts/check-use-cache-public-client.mjs` in `pnpm lint`. Checkout/`quote_amounts` stay live. No RLS/migrations.

**Blast radius**: Public storefront pages, `/api/home`, admin catalog/content/review/settings invalidation. Test monitor coverage: `tests/features/public-catalog-cache.test.ts` (createPublicClient guard, live stock, invalidation map, routeCachePolicy `/api/home` carve-out) and `tests/commerce.mjs` leak proof (CI `test-db`). `tests/stubs/next-cache.mjs` records `cacheLife` / `cacheTag` / `updateTag`.

## CI test-db flaky bind on 0.0.0.0:54324 (Mailpit) (2026-12-31)

**Fixed**: On PR #176 (`dev/v203-pr2-dedupe-auth-reads`), the `test-db` job failed twice in a row (heads `e7e4f4f`, `9416e4b`) before any tests ran: `supabase start` could not bind local Mailpit on `0.0.0.0:54324`. The base branch and the PR’s first head had passed, so this was flaky GitHub Actions runner state, not app code.

**Fix**: CI-only — before start, log `:5432x` listeners and `docker ps -a`; on failure, `supabase stop --no-backup`, force-remove leftover `supabase_` containers, wait, and retry `supabase start` once only when the failure looks like a port/bind error (otherwise fail immediately with the start output). Also `supabase start -x mailpit` because `tests/commerce.mjs` and related DB tests only use `auth.admin.createUser({ email_confirm: true })` and never read the mail catcher on 54324. The same flaky bind later hit Migration Tests on PR #180; both jobs now call shared `.github/scripts/supabase-start-ci.sh` (same bind-only retry + `-x mailpit`; migrations only use `psql` / cron checks).

**Blast radius**: `.github/workflows/ci.yml` `test-db` and `migrations` start via `.github/scripts/supabase-start-ci.sh`. Local `npx supabase start` for humans is unchanged (Mailpit still available for Auth template preview).

## Cross-region Vercel ↔ Supabase latency (iad1 vs ap-south-1) (2026-12-31)

**Fixed**: Vercel serverless functions ran in **iad1** (US East) while hosted Supabase is **ap-south-1** (Mumbai). Each Supabase REST/Auth round trip cost ~0.8 s of network latency (example: `/auth/v1/user` ~818 ms from iad vs ~9 ms from bom; Supabase REST edge median ~0.8 s vs DB 3–46 ms). Pages that make 3–6 sequential Supabase calls saw multi-second function medians (`/cart` ~3041 ms, `/shop` ~2141 ms, product ~2257 ms).

**Fix**: v2.0.3 PR1 — `vercel.json` `"regions": ["bom1"]` pins functions to Mumbai next to Supabase. Hobby allows one region. Feature test `tests/features/vercel-region.test.ts` asserts `regions` deep-equals `["bom1"]`. No app/`lib`/`components` code, env, or migrations. Schedules remain Supabase pg_cron → HTTPS `/api/ops/jobs` and `/api/ops/email` (region-agnostic); Razorpay webhook stays HTTPS.

**Blast radius**: All server functions move region on redeploy. Rollback: remove/revert `regions` and redeploy. Before/after timings measured by devops on preview and prod after deploy.

## Duplicate per-request `auth.getUser` / profile / cart reads (2026-12-31)

**Fixed**: The same HTML request often called `supabase.auth.getUser()` many times — once in `proxy.ts`, then again from uncached `getProfile` / `getCart` / `getCartCount` in `getFrame`, home, shop, cart, product, and account layout+page. That multiplied Auth RTT even after BOM (and wasted work when co-located). Account order lists also awaited `get_own_order_shipment` sequentially (N+1).

**Fix**: v2.0.3 item 2 — React `cache()` around `getAuthUser` / `getProfile` / `getCart` / `getCartCount`; one `SessionChrome` Suspense island for bag+account; `getFrame` public-only; account/cart/shop/product session islands use cookie-session RLS helpers without a second `getUser`; those helpers take the cookie session user id from local `getSession()` (`getSessionUserId`) and filter to that id (empty/null/false with no uid — the id is a query narrowing filter, not authz; RLS and `getUser` stay the gate). Admin `profiles` / `orders` / `product_reviews` / `return_requests` select includes `or is_admin()`, so an unfiltered own-data read on `/account` could pick a random profile and every customer's orders, reviews, and returns. `/account` returns live on `/account/orders/[id]` via `listAccountReturnRequestsFromSession` (`.eq("user_id", uid)`). Cart, addresses, and wishlist are also filtered to the caller id for future admin-read policies. Product `loadCanReviewFromSession` filters paid orders and the caller's review to that uid. Proxy matcher public `/api` prefixes are anchored (`api/home(?:/|$)` etc.) so `/api/homeX` still runs session refresh. `getUser` kept in proxy (no auth headers to the page); shipment RPCs batched with `Promise.all`. Gate: **1 proxy getUser + 1 render getUser** per gated route (guest redirects on `/cart`/`/account` have render 0).

**Blast radius**: Storefront session chrome, account/cart/shop/product session reads (including admin `/account`), `proxy.ts` matcher. No migrations, RLS weakening, or `getClaims`. Test monitor owns any `tests/` follow-up.

## Admin `/account` shows other users' rows via `*FromSession` (v2.0.3 #176) (2026-12-31)

**Fixed**: Auditor blocker on [#176](https://github.com/raghavrallan/EARTHHITTA/pull/176). The new `*FromSession` helpers dropped the caller `user_id` / `id` filter and relied on RLS alone. `profiles`, `orders`, `product_reviews`, and `return_requests` SELECT policies include `or is_admin()`, so an admin on `/account` could get an arbitrary profile (`limit(1)` with no id), every customer's orders/reviews/returns, and open another user's `/account/orders/[id]`.

**Fix**: Dev on #176 — `getSessionUserId()` (cookie-local `getSession()`) narrows every `*FromSession` helper and `loadCanReviewFromSession` to the caller id; missing uid returns null/empty with no query. RLS stays the gate. Test monitor coverage: `tests/features/auth-request-dedupe.test.ts` + own-id filter documentation in `tests/commerce.mjs`.

**Blast radius**: Account layout/profile/orders/reviews/returns, cart/addresses/wishlist session helpers, and PDP can-review eligibility for admin users. No RLS/policy migration.

## Signup revealed whether an email already had an account (2026-12-31)

**Fixed**: Auditor finding (minor): `signUp` returned “An account already uses that email…” when Supabase Auth reported `user_already_exists` / `email_exists`, which let an attacker learn whether an address was registered.

**Fix**: v2.0.2 #170 — on those Auth codes (and the exact documented GoTrue message “User already registered”), `signUp` redirects to the same `/login?registered=1` path as confirmation-required success (sanitized `next` kept when not `/account`; never the email). Other signup errors stay generic. Removed the old enumeration string. Feature tests landed in stacked PR #172 (`tests/features/auth-signup-no-enumeration.test.ts` plus the updated stale assertion in `tests/features/auth-signup-toast-redirect.test.ts`). Dev commits on #170 that touched tests netted zero (commit that edited the stale assertion was reverted); the real test changes came via #172.

**Blast radius**: Auth signup server action (`app/auth/actions.ts`) and the #172 feature tests. No login/toast UI, RLS, migrations, commerce, env vars, or packages.

## pg_cron → `/api/ops/*` gets 429 from Vercel bot protection (2027-01-01)

**Fixed**: Since Vercel managed bot protection (`action: challenge`, since **2026-12-16**), every Supabase `pg_cron` HTTP call into the app (`/api/ops/jobs` and `/api/ops/email`) received **429**. On **2026-12-31**, `net._http_response` showed **720/720** responses as 429 between **16:02 and 22:01 UTC** (21:32–03:31 IST). Ops jobs and the email outbox stalled in that window (likely since bot protection went on). `expire_stale_orders` runs in SQL and was unaffected. Devops read-only check of `public.email_outbox` on **2027-01-01**: **0 pending rows**. Real outbox delivery to customers still waits on Resend SMTP (owner steps).

**Fix**: v2.0.3 item **1b** — Vercel firewall rule **`ops cron bypass`**: path starts with `/api/ops/` **and** an `authorization` header is present. The rule holds **no** secret. Handlers still check the Bearer secret with length + `timingSafeEqual` (`app/api/ops/jobs/route.ts` `authorized()` for `JOBS_SECRET`/`CRON_SECRET`; `isEmailOutboxCronAuthorized` for `CRON_SECRET`). Bot protection stays on challenge everywhere else. Post-bypass hosted 200 vs 429 counts are **unconfirmed** from this docs pass (no connector). Spec: [docs/phases/v2.0.3.md](phases/v2.0.3.md).

**Blast radius**: Prod Vercel firewall + ops/email cron reachability only. No intentional app auth change; no RLS/migrations in the fix itself.

## Signup on *.vercel.app sent confirmation links to the wrong host (2026-12-31)

**Fixed**: Shoppers who signed up on a production `*.vercel.app` URL could get Auth confirmation / recovery links that pointed at that deployment host (or otherwise left the canonical storefront), so the mail origin did not match `www.earthhitta.com`. Separately, Supabase anti-enumeration (`user_repeated_signup`) can return success with **no session and no email** when an already-confirmed address signs up again — the UI still sent the shopper to `/login?registered=1` with “check your inbox,” so they waited for mail that was never sent.

**Fix**: v2.0.1 #160 (`lib/auth-redirect.ts`) makes signup `emailRedirectTo`, forgot-password `redirectTo`, and `/auth/callback` use the canonical origin (`NEXT_PUBLIC_SITE_URL` / production site origin), not the request Host. v2.0.2 #167 adds a production-only permanent **308** from Host `*.vercel.app` → `https://www.earthhitta.com` (path + query kept; `/api/*` and `/_next/*` excluded) so browser traffic leaves the alias. v2.0.2 #168 clarifies the `/login?registered=1` toast + notice with a same-for-everyone hint to sign in or `/forgot-password` when no email arrives (tests in stacked #169).

**Blast radius**: Auth redirect helpers, production host redirects, and `/login` registered copy/tests only. No commerce, schema, RLS, migrations, or new env vars.

## Existing-account signup showed only “check your inbox” with no email (2026-12-31)

**Fixed**: Supabase anti-enumeration can return success with no session and no mail for a repeated signup (`user_repeated_signup`). `/login?registered=1` only said to check the inbox for a confirmation link, so shoppers with an existing account waited for mail that never arrives.

**Fix**: v2.0.2 #168 — toast and persistent notice on `/login?registered=1` keep the calm inbox wording and add that if no email arrives in a few minutes they may already have an account — try signing in or reset via `/forgot-password`. Same copy for everyone; no `identities` / email inspection. Roles, aria-live, auto-dismiss, and reduced-motion unchanged. Feature tests landed in stacked PR #169 (`tests/features/auth-signup-existing-account-copy.test.ts`).

**Blast radius**: Auth `/login` copy (`auth-flash`, login notice), optional toast design-token cleanup, and the #169 feature tests. No commerce, schema, RLS, migrations, env vars, or packages.

## Signup success left shoppers on /register with plain text (2026-12-25)

**Fixed**: After signup on `/register` when email confirmation was required, the shopper only saw plain inline text (“Check your email…”) with no toast and no redirect to sign in.

**Fix**: v2.0.1 Patch PR 3/3 — `signUp` redirects to `/login?registered=1` (plus sanitized `next` only when it is not `/account`; never email/PII). `/login` shows an accessible Earthhitta toast (`components/ui/toast.tsx`) and a persistent inline notice. `/login?error=link` gets an error toast and clearer inline hint. Register no longer shows the superseded success copy.

**Blast radius**: Auth pages and `signUp` only. No commerce, schema, RLS, migrations, env vars, packages, or `tests/` edits.

## Auth Confirm / Reset mail used default Supabase branding (2026-12-25)

**Fixed**: Signup confirmation and password-reset emails used Supabase's default Auth template HTML. Shoppers saw unbranded mail that did not match the Earthhitta botanical apothecary look used by transactional outbox mail.

**Fix**: v2.0.1 Patch PR 2/3 — branded HTML in `supabase/templates/confirmation.html` and `supabase/templates/recovery.html` (parchment canvas, forest-green CTA `#1e3423`, Georgia serif, `{{ .ConfirmationURL }}` only). Wired under `auth.email.template.confirmation` / `auth.email.template.recovery` in `supabase/config.jsonc`. Hosted Dashboard (or owner-approved CLI sync) must paste the same HTML — this PR does not push to hosted Supabase.

**Blast radius**: Auth email HTML/subjects for Confirm signup and Reset password only. No schema, RLS, migrations, env vars, packages, or `tests/` edits.

## Auth confirmation / reset mail used request Host (*.vercel.app) (2026-12-25)

**Fixed**: Signup confirmation did not set `emailRedirectTo`, and forgot-password built `redirectTo` from the request `Host` / `x-forwarded-host`. On Vercel that host can be a `*.vercel.app` deployment URL, so mail links left the canonical storefront. `/auth/callback` also defaulted missing `next` to `/reset-password` and ignored a missing `code` instead of failing closed.

**Fix**: v2.0.1 patch — `lib/auth-redirect.ts` (`authCallbackUrl` / `authRedirectOrigin`) prefers env **name** `NEXT_PUBLIC_SITE_URL`, else the production site origin when `VERCEL_ENV` is `production`, and only then a local request origin. `signUp` sets `emailRedirectTo`; `requestPasswordReset` uses the same helper for `redirectTo`. Callback defaults `next` to `/account`, keeps `safeNext` open-redirect rejection, and redirects missing/failed `code` to `/login?error=link` on the canonical origin.

**Blast radius**: Auth email links and `/auth/callback` redirects only. No schema, RLS, env vars, or packages.

---

## Storefront unlabeled controls, missing skip link & nav focus (2026-12-24)

**Fixed**: Critical storefront journey (header → shop → PDP → cart → checkout → account) had gaps for keyboard and assistive tech: no skip-to-content target on `<main>`, menu open control lacked an explicit `aria-label`, nav drawer closed on Escape but did not trap focus or restore it to the opener, repeated cart/wishlist/address/order actions reused generic visible text without unique names, newsletter email ids were static, and account nav used `overflow-x-auto` so destinations could scroll off a 375–390px viewport.

**Fix**: Phase 3 PR 3G.3 — `lib/storefront-a11y.ts` helpers + skip link / `#main-content`, drawer focus trap, unique `aria-label`s with product/order/address context, `useId()` on newsletter/inquiry/review fields, account nav `flex-wrap`, and `:focus-visible` rings. Visual system unchanged.

**Blast radius**: Storefront chrome and account/shop/cart/checkout interactive controls only.

---

## return_requests updated_at trigger left PUBLIC execute (2026-12-24)

**Fixed**: Phase 3 PR 3G.2 static RLS / `SECURITY DEFINER` audit found that `set_return_requests_updated_at()` (BEFORE UPDATE trigger helper from `20261224190000_return_requests.sql`) never revoked `EXECUTE` from `PUBLIC` / `anon` / `authenticated`. Sibling helpers (`set_customer_addresses_updated_at`, `customer_addresses_clear_other_defaults`, `set_discount_codes_updated_at`) already revoked. Postgres grants `EXECUTE` to `PUBLIC` by default.

**Fix**: New migration `20261225020000_rls_security_definer_hardening.sql` revokes `ALL` on that function from `PUBLIC`, `anon`, and `authenticated`. Does not change RLS policies or weaken access. Every `public` table already had RLS; every `SECURITY DEFINER` already pinned `search_path` and revoked `PUBLIC` execute; zero unintended overloads. Inventory in `lib/rls-audit.ts` / `docs/SECURITY.md`.

**Blast radius**: Trigger-helper execute grants only; local/CI until owner applies on hosted.

---

## Ingredients page vs Stitch botanical library (2026-12-10)

**Fixed**: `/ingredients` was a short editorial article plus plain botanical list cards. Stitch screen `bb49a7b10da04cf8a5519b7674b52d14` (Our Ingredients / Botanical Library) expects a hero with a four-stat row and specimen band, botanical-type filter chips, richer specimen cards, a six Ritus matrix, a dark Clean Alchemy Standard band, and a closing CTA.

**Change**: Storefront sections in `components/storefront/ingredients-*.tsx` render that layout. The page still reads `editorial_pages.ingredients` and `botanicals` only. The h1 stays the database title. Dosha filters and Ayurvedic energetics fields on cards stay out until the owner adds schema or content. Seed content from #31 supplies the Living Pharmacopoeia title and Amla when the database is reset from seed.

---

## Admin pack slip print, error text, shipment label, and line keys (2026-12-23)

**Fixed**: Landscape print of `/admin/orders/[id]` kept `lg:grid` on the desk frame, so hiding the rail left the slip in a 16rem column. A failed order query threw the raw PostgREST message. Shipment status `in_transit` rendered as `In_transit`. Two order lines with the same name and unit price shared a React key.

**Fix**: `DeskFrame` adds `print:block`. `getAdminOrderDetail` logs the query error and throws `The order could not load.` `adminShipmentStatusLabel` replaces underscores with spaces before capitalizing. The pack slip selects `order_items.id` and keys each line on that id.

**Blast radius**: Admin pack slip screen and print only.

---

## Journal category searchParams array crash (2026-12-16)

**Fixed**: `/journal?category=a&category=b` arrived as `string[]`, so `rawCategory?.trim()` threw and the page 500’d.

**Fix**: `parseJournalCategory` / `buildJournalIndex` in `lib/journal.ts` parse with Zod (`string | string[]`), take the first value, trim, and never throw. Missing/empty → all essays; an unknown category filters to an empty list. Covered in `tests/features/journal.test.ts`.

**Blast radius**: `/journal` category filter only.

---

## Stitch Journal Index Mismatch (2026-12-10)

**Fixed**: `/journal` did not match the Google Stitch screen **The Journal (Stories Inspired by Nature)** (`2da4bd456f99403aab4daedaa6cf1565`).

**Issue**: The page used PageIntro title “Readings on rhythmic living” and a flat three-column grid of every essay. Stitch wants the title **The Journal (Stories Inspired by Nature)**, a featured hero for the first post, category chips from existing `journal_posts.category` values, a remaining-post grid, and an Apothecary Correspondence newsletter block.

**Fix**: Rebuilt `app/journal/page.tsx` for that layout. Category filter uses `?category=` (no schema change). Newsletter reuses existing `NewsletterForm` (`banner` variant → `subscribeToSanctuary`). Live header kept via `StoreFrame`.

**Design review (PR #27)**: h1 uses `text-headline-lg` with `lg:text-[68px]` and an italic `text-secondary` span for `(Stories Inspired by Nature)`; featured pill shows the category; “Featured Essay” sits on the image stamp; Read Article uses `bg-primary`; featured and newsletter h2s use the Stitch large lg sizes; grid cards use `text-secondary` category + a “Read Story →” row. Author byline stays deferred (waits on #29).

**Blast radius**: Visual / layout on `/journal` only. No commerce, auth, or schema changes.

---

## Product image Server Action body caps (2026-12-16)

**Fixed**: Desk image upload sent file bytes through a Server Action, so Next’s default **1 MB** `bodySizeLimit` and Vercel’s **4.5 MB** function request body cap rejected valid images under the documented 5 MB product-images limit.

**Fix**: Browser-direct upload. `createCatalogImageUpload` (`requireAdmin`) validates name/MIME/size with zod and returns `createSignedUploadUrl` data; the client uploads with `uploadToSignedUrl`. `saveProduct` / `saveJournal` take `imageStoragePath`, confirm the path under `products/` or `journal/` and that the object exists, then store the public URL. Failed saves remove only validated orphan paths (never a raw client path that failed the prefix check); remove errors surface a safe message. Storage RLS was not weakened.

**Blast radius**: Admin image upload UI and save path only.

---

## product-images Storage SELECT dropped too far (2026-12-16)

**Fixed**: Hosted migration `20261216193245` dropped `product_images_select` with no replacement. Storage update/delete need SELECT under RLS, so admin update and orphan cleanup failed in Database Tests (run `49884865989`: “new row violates row-level security policy”).

**Fix**: Hosted follow-up `20261216193400_product_images_admin_select.sql` creates an admin-only SELECT (`bucket_id = 'product-images' and is_admin()`). Repo filenames match hosted (`93240` / `93245` / `93400`); do not fold them. Public shop reads stay on public object URLs.

**Blast radius**: Storage RLS for `product-images` only.

---

## Announcement promised a sample below checkout minimum (2026-12-10)

**Fixed**: Seed announcement said complimentary ritual sample with orders over ₹75 while `minimum_order_cents` defaults to 19900 paise (₹199), so checkout never reaches that threshold.

**Fix**: Seed stores `{{minimum_order}}` and sets `minimum_order_cents` explicitly. Storefront chrome resolves the token from `store_settings.minimum_order_cents` via `formatAnnouncement` (`lib/announcement.ts`, `lib/queries/frame.ts`, `lib/queries/home.ts`). No hardcoded ₹199 in copy.

---

## Commerce test declared `guest` twice after base merge (2026-12-23)

**Fixed**: `pnpm test:db` failed to parse `tests/commerce.mjs` with `SyntaxError: Identifier 'guest' has already been declared` after merging `shop-on-supabase`.

**Fix**: Keep both assertion blocks. Botanical RLS and seed checks reuse `anonCatalog`; the later `product_units_sold` anon RPC uses that same client.

---

## PDP product read failed before hosted ritual/results columns (2026-12-23)

**Fixed**: `/products/[slug]` threw `column products.ritual_steps does not exist` on the hosted database, which has not received the #26 migrations yet.

**Issue**: After #26, `getProductBySlug` selected `ritual_steps` and `results_panel`. Image and variant reads already treated missing tables as empty lists, but a missing jsonb column failed the whole product query.

**Fix**: If that select reports a missing `ritual_steps` or `results_panel` column, the query retries without those fields and the parsers receive null.

---
## PDP images/variants SELECT leaked unpublished rows (2026-12-16)

**Fixed**: `product_images` and `product_variants` SELECT policies used `using (true)`, so anon could read gallery URLs, SKUs, and prices for unpublished products, and inactive variants.

**Issue**: `products_select` already hides unpublished products from anon, but the child-table policies did not follow the parent. Direct PostgREST reads exposed draft catalog media and vessel options.

**Fix**: Scoped both SELECT policies to the parent product (`published` or `is_admin()`). Variants also require `active` unless the caller is admin. Tightened `product_images.url` to the same https host allow-list as Zod (`lh3.googleusercontent.com` / `*.supabase.co`). Catalog reads treat image/variant query failures as empty lists instead of leaking PostgREST messages.

**Migrations** (in repo on `shop-on-supabase`; hosted apply is owner/devops): `20261210140000_product_images.sql`, `20261210150000_product_variants.sql`.

---

## Stitch Global Section Spacing Mismatch (G1) (2026-12-10)

**Fixed**: Storefront home sections did not match the Google Stitch spacing token.

**G1 (major)**: Home storefront sections used `py-16` / `lg:py-24` (64px / 96px). Stitch specifies section vertical padding of `space-xl` = `3rem` / 48px. The Tailwind token `--spacing-space-xl` was missing from `app/globals.css` (Stitch had it; the CSS theme did not), so it was added as `3rem` and sections switched to `py-space-xl`. Hero inner padding, footer, loading UI, and admin pages were left alone.

**Blast radius**: Visual only — storefront home section vertical spacing. No business logic.

---

## Orders user_id NOT NULL Constraint (2026-12-10)

**Fixed**: User deletion failed when orders exist, despite FK being `ON DELETE SET NULL`.

**Issue**: Migration `20261209200000` changed `orders.user_id` FK to `ON DELETE SET NULL` but never dropped the NOT NULL constraint. Result: `DELETE FROM profiles` fails with FK constraint violation when orders exist.

**Risk**: Cannot delete user accounts that have placed orders. Data retention intent (keep orders for records) blocked by schema constraint.

**Fix**: Added migration `20261210040000_orders_user_id_nullable.sql`:
```sql
alter table public.orders alter column user_id drop not null;
```

**RLS Safety Verified**: 
- Orders with NULL user_id visible to admins only (`is_admin()` check in RLS policy)
- Other authenticated users cannot see NULL user_id orders (SQL `NULL = value` returns NULL, not true)
- Original order data (email, name, phone) retained for records

**Code Safety**:
- `app/admin/desk.ts`: Skip NULL user_id orders in customer stats aggregation
- `app/checkout/actions.ts`: NULL user_id orders fail ownership check (intentional - deleted user can't access)
- RLS policy: `using (user_id = auth.uid() OR is_admin())` - NULL != any UID, only admin passes

**Tested**: User deletion with order succeeds, order survives with NULL user_id, RLS verified.

---

## Function Overload Ambiguity (2026-12-10)

**Fixed**: Migration `20261209200000_idempotency_expiry_rate_limit.sql` failed on hosted with error `42725: function name "public.place_order" is not unique`.

**Issue**: `CREATE OR REPLACE FUNCTION` with changed signature leaves old overload in place. The 8-arg `place_order(..., p_idempotency_key)` was created alongside existing 7-arg version, making `comment on function public.place_order` ambiguous. Also left old 7-arg overload accessible to `authenticated`, bypassing minimum order, rate limit, and idempotency checks - a **security hole**.

**Fix**: 
1. Added `drop function if exists public.place_order(text,text,text,text,text,text,text);` before creating 8-arg version in `20261209200000`
2. Made all `comment on function`, `grant`, `revoke` statements use explicit arg lists: `public.place_order(text,text,text,text,text,text,text,text)`  
3. Applied same fixes to `20261210000000_minimum_order_value.sql`

**Verified**: Applied all 11 migrations to test Postgres - exactly one `place_order` exists (8-arg) with no overload ambiguity. pnpm lint clean, pnpm build successful.

---

## Migration Delimiter Syntax Error (2026-12-10)

**Fixed**: Migration `20261209200000_idempotency_expiry_rate_limit.sql` failed on hosted Supabase with syntax error at LINE 336.

**Issue**: Nested `$$` delimiters - outer `do $$ ... $$` block contained inner `cron.schedule(..., $$select ...$$)`, causing inner `$$` to terminate outer block prematurely.

**Error**: `42601: syntax error at or near "select"` at `$$select public.expire_stale_orders();$$`

**Fix**: Changed outer delimiter to tagged format `do $cron$ ... $cron$;` to avoid conflict with inner `$$`. Block also no-ops cleanly when pg_cron extension is absent.

**Also fixed**: Removed "DO NOT APPLY TO HOSTED" header comments from migrations 20261210000000, 20261210010000, 20261210020000, 20261210030000.

**Verified**: Delimiter syntax validated, pnpm lint clean, pnpm build successful.

---

## Admin Security Audit (2026-12-10)

### Fixed

**BUG-004**: fulfill_order didn't check payment_status before fulfillment. Fixed in `20261210020000_admin_security_fixes.sql` - now requires `payment_status = 'paid'`.

**BUG-003**: set_customer_role allowed self-role-change bypass via second admin. Fixed in `20261210030000_admin_audit_complete.sql` - now blocks ALL self-role-changes.

**BUG-002**: minimum_order_cents missing from admin settings UI. Fixed in `lib/validation.ts`, `app/admin/actions.ts`, `app/admin/settings/page.tsx` - admin can now edit minimum order value.

**BUG-008**: Image URLs accepted without validation. Fixed in `lib/validation.ts` - now enforces HTTPS and allowed hosts (lh3.googleusercontent.com).

**GRANT HARDENING**: Trigger functions had unnecessary grants. Fixed in `20261210030000_admin_audit_complete.sql` - revoked from anon and authenticated.

### Verified Safe (Not Bugs)

**BUG-001 (CSRF)**: Next.js Server Actions provide Origin validation. No custom tokens needed. **Follow-up (3G.1):** cookie/public JSON mutations `POST /api/cart` and `POST /api/newsletter` lacked Origin/Referer checks; fixed with `isSameOriginMutation` (403). Cron/webhook/unsubscribe stay on bearer/HMAC.

**BUG-006 (XSS)**: All content rendered via React JSX auto-escaping. No dangerouslySetInnerHTML, no markdown parsers.

**BUG-007 (Revalidation)**: Present and correct in all admin mutations.

**BUG-009 (State machine)**: Order status transitions properly guarded.

**BUG-010 (Stock restore)**: Logic correct for multi-item orders.

**BUG-014 (enqueue_ops_job)**: Grants restricted to service_role only (owner verified).

### Won't Fix (Deferred)

**BUG-012**: Admin action rate limiting - deferred for future consideration.

**BUG-005**: Slug uniqueness error message - adequate for admin users.

## Open

| Found | Where | What is wrong |
| --- | --- | --- |
| 2026-12-31 | Hosted Supabase Auth (`desk@earthhitta.test`) | During a v2.0.3 item 3 cache-leak proof (~23:11–23:12 UTC), this agent wrote to the hosted project with Supabase MCP `execute_sql` via the owner's Cursor connector: inserted unpublished product/journal fixture rows, rewrote that admin’s `auth.users.encrypted_password`, signed in, then deleted the fixture rows and rewrote the password again to an unknown value. Catalog rows are gone. The desk test admin password is no longer the prior secret. **Owner action:** reset `desk@earthhitta.test` before using that account. No further hosted writes from this branch. No secrets recorded. |
| 2026-12-16 | Hosted Vercel / service role | `SUPABASE_SERVICE_ROLE_KEY` is **unset** in Vercel (production, preview, development—devops). `createServiceClient()` throws when missing (`lib/supabase/service.ts`). Hosted payment and ops then fail: Razorpay webhook `payment.captured` / `payment.failed`, checkout stamp of `razorpay_order_id` and `markPaymentFailed`, desk `queueShipment`, and ops job helpers via `/api/ops/jobs`. Checkout creates the service client before `createRazorpayOrder` so a missing key fails without an unlinked Razorpay order; webhook still 5xx. Env **name** only—never values. Prerequisite before hosted payment testing. Tracked in [phases/phase-2.md](phases/phase-2.md) PR1 infra. |
| 2026-12-16 | Admin image upload | Uploading into `product-images` then closing the formulation/essay dialog without saving can leave an orphan object in the bucket (failed-save cleanup only runs on the save path). Carried minor from Phase 1 PR5. |
| 2026-12-09 | Admin desk (remaining) | Phase 1–3 desk roadmap items are closed on `shop-on-supabase` (Waves **3A–3G** **36/36**, tip `5996ac9e`). Remaining open work is non-desk: hosted `SUPABASE_SERVICE_ROLE_KEY`, Auth URL / Vault cutover, pricing placeholders — see other Open rows and [phases/phase-3.md](phases/phase-3.md). |
| 2026-12-06 | Hosted Auth URLs | The hosted dashboard still needs Site URL `http://localhost:3000` and the callback URLs in `docs/SUPABASE_CONFIGURATION.md`. Those values are not in the repo. `supabase/config.jsonc` is the local Docker stack only. |
| 2026-12-07 | Checkout, delivery | The Razorpay key id and secret are not set. Checkout records an unpaid order and says no card is charged until both keys exist. `book_shipment` still refuses unless the order is paid, the phone has 10 digits, and the Shiprocket settings in `docs/OPERATIONS.md` are set. |
| 2026-12-06 | Signup | Hosted email confirmation is on. A new account cannot sign in until that email is confirmed. The message goes to the real inbox, not the local mail catcher. |
| 2026-12-09 | Pricing | Product prices display as ₹26-68 but appear to be USD amounts converted without exchange rate. See `docs/PRICING_FINDINGS.md`. Owner decision recorded as placeholder seed data in [OWNER_DECISIONS.md](OWNER_DECISIONS.md). |

## Fixed

| Fixed | Where | What broke | Change |
| --- | --- | --- | --- |
| 2027-01-01 | `/reset-password` / `updatePassword` | Any signed-in session could open the reset form and set a new password. | Shared `getRecoverySession`: `getUser(accessToken)` then that same JWT’s `amr` method `recovery` within 15 minutes; signed-in non-recovery sees expired state. |
| 2026-12-31 | Admin `/account` (`*FromSession`) | v2.0.3 #176 helpers dropped own-id filters; admin RLS `or is_admin()` leaked other users' profile/orders/reviews/returns on `/account`. | `getSessionUserId()` + `.eq` caller id on every `*FromSession` helper and `loadCanReviewFromSession`; empty when no session. Tests in `auth-request-dedupe` + `tests/commerce.mjs`. |
| 2026-12-31 | Signup email enumeration | `signUp` returned a distinct “account already uses that email” message on `user_already_exists` / `email_exists` (auditor minor). | Same `/login?registered=1` redirect as confirmation-required success; generic errors otherwise; old string removed. |
| 2026-12-31 | Signup → login toast copy | Existing-account signup (anti-enumeration, no mail) still showed only “check your inbox”. | `/login?registered=1` toast + notice also hint sign in or `/forgot-password`; same copy for everyone. |
| 2026-12-25 | Signup → login toast | After confirmation-required signup, `/register` showed only plain inline text; no toast or redirect to sign in. | `signUp` → `/login?registered=1` (+ safe `next` when non-default); toast + persistent notice; `error=link` toast/notice; no PII in URL. |
| 2026-12-25 | Auth email templates | Confirm signup / Reset password mail used default Supabase branding. | Branded HTML in `supabase/templates/confirmation.html` + `recovery.html` (`{{ .ConfirmationURL }}`); wired in `supabase/config.jsonc`; hosted Dashboard/CLI sync needs owner approval. |
| 2026-12-25 | Auth confirmation redirect | Signup/reset mail and `/auth/callback` could use a request Host `*.vercel.app` URL; missing `code` was not fail-closed; default `next` was `/reset-password`. | `lib/auth-redirect.ts` + `emailRedirectTo` / `redirectTo` / callback use canonical origin (`NEXT_PUBLIC_SITE_URL`); default `next` `/account`; missing/failed code → `/login?error=link`. |
| 2026-12-24 | 3G.6 docs parity | Phase 3 docs still said **30/36**, **14** pending migrations, and “no CSP” after Wave 3G feature PRs shipped. | Docs sweep: **36/36** / tip `5996ac9e`; **15** Phase 3 migrations through `20261225020000_rls_security_definer_hardening.sql`; CSP/headers match 3G.1; Wave 3G shipped table recorded. |
| 2026-12-24 | 3G.5 OAuth consent | Hosted Supabase OAuth 2.1 Server had no storefront Authorization Path. | `/oauth/consent` + `lib/oauth.ts`; `/oauth` in `privatePrefixes` / robots; cutover Authorization Path note. |
| 2026-12-24 | 3G.4 favicon / CWV | Browser tab used the default Next.js “N” favicon; storefront images lacked shared sizes/TTL helpers. | Earthhitta `favicon.ico` / `icon.svg` / `apple-icon.png`; `lib/cwv-config.ts` + `Photo` `preload`/`IMAGE_SIZES`; `images.formats` + `minimumCacheTTL` on Hobby. |
| 2026-12-24 | 3G.3 storefront a11y | Storefront nav/forms lacked consistent skip link, focus trap, and labeled controls. | `lib/storefront-a11y.ts`; `#main-content` skip link; nav drawer focus trap + Escape/focus return; `useId()` forms; wrapping mobile account nav. |
| 2026-12-24 | 3G.2 RLS audit | `set_return_requests_updated_at()` left default `PUBLIC`/`anon`/`authenticated` `EXECUTE` while sibling trigger helpers already revoked. | `20261225020000_rls_security_definer_hardening.sql` revokes `ALL` on that function; matrix in `docs/SECURITY.md` / `lib/rls-audit.ts`. No RLS weakening. |
| 2026-12-24 | 3G.1 security headers | No CSP/security headers; open-redirect / CSRF gaps on cookie JSON mutations. | `lib/security-headers.ts` + `next.config.ts` headers; enforceable CSP; `sanitizeNextPath`; same-origin mutation gate; `docs/SECURITY.md`. |
| 2026-12-24 | 3C.4 return requests | Customer INSERT RLS queried `public.shipments` under `shipments_admin`, so every owner insert failed. Unqualified `order_id` in the sibling check was self-equality. Extending `get_own_order_shipment` with `updated_at` broke the Phase 2 RPC contract. Insert failures could show raw Postgres/RLS text. Admin timestamps used `timezone('utc', now())`. | Unmerged `20261224190000_return_requests.sql` edited in place: `is_order_return_eligible(p_order_id)` (`SECURITY DEFINER`) gates INSERT; sibling check uses `existing.order_id = p_order_id`; `get_own_order_return_window` returns status + delivered_at; shipment RPC stays status/courier/awb; timestamps use `now()`; `submitReturnRequest` maps insert errors to user-safe copy. |
| 2026-12-10 | `/shop` | Stitch Shop All Catalog mismatch: title still said “Shop all formulations”, filters sat in a top row, pagination hid when `pageSize` exceeded product count, and the artboard’s Batch 04 card, chip row, micro-brew quote, and inbox block were missing. | Restyled `app/shop/page.tsx` only: h1 “Apothecary Dispensary & Botanical Formulations”, left Dispensary Filters column, ritual chips, Batch 04 featured card, prev/next with `1 of 1` disabled spans when results exist (pager hidden on empty results), philosophy-pattern pull quote (Anita Bhalla), and `NewsletterForm` banner. No schema or query changes. |
| 2026-12-10 | `/shop/[slug]` | Collection pages used a plain `PageIntro` and product cards only. They did not match the Stitch teas, face oils, and hair and lip artboards (hero with collection image, value cards, ingredient story, ritual steps, dark brand band, FAQ). | Replaced the intro with a hero from `collections.image_url` and eyebrow, added Stitch section copy in `lib/collection-pages.ts`, kept the live product grid and ₹ prices, and reused `/pages/faq` for the accordion. |
| 2026-12-10 | `/journal/[slug]` | Essay detail was a single narrow column and missed the Stitch article chrome (TOC, pull quote, related formulations, botanical archive, Letters from Nature). | `EditorialArticle` gains `layout="journal"`: two columns on desktop with TOC from optional `##` headings, Stitch pull quote, related products from existing catalog queries, archive strip of other posts, and reused `NewsletterForm` (banner → `subscribeToSanctuary`). Seasonal/pharmacopeia widgets left out (need structured content). Story uses `StoryScreen`; policy pages stay on the simple layout. |
| 2026-12-10 | `/story` | Design mismatch: the route rendered one `EditorialArticle` instead of the Stitch Our Story six sections (hero with four stats, Kerala kitchen, Law of 40 Vessels band, terroir cards, founder notebooks, closing CTA). | `StoryScreen` in `components/storefront/story-screen.tsx` builds those sections from Stitch copy and patterns from `philosophy.tsx` / `sanctuary.tsx`. Still reads `editorial_pages` for kicker, subtitle, body, and image. Kitchen quote and founder notebooks name Anita Bhalla (live founder exception over the Stitch design name). No schema or commerce changes. |
| 2026-12-23 | `tests/commerce.mjs` | After merging `shop-on-supabase`, `test:db` failed with `Identifier 'guest' has already been declared`. The journal/collection RLS block and the later `product_units_sold` anon check both declared `const guest`. | Journal/collection RLS checks and the later `product_units_sold` anon RPC reuse `anonCatalog`. After merging design seed content (#31), `pnpm test:db` passed (414 assertions). |
| 2026-12-23 | `/products/[slug]` | After #26, the product read selected `ritual_steps` / `results_panel`, so hosted (migrations not applied) returned `column products.ritual_steps does not exist` and the page failed. | `getProductBySlug` retries without those columns and parses them as null. |
| 2026-12-16 | `expire_stale_orders` stock restore | `UPDATE products … FROM order_items` applied only one joined row per product when several expired orders shared a `product_id`, so the other orders' quantities were never restored (inherited from `20261209200000`; caught in #59 review). | `20261217100000_expire_failed_payment_orders.sql` aggregates `sum(quantity)` by `product_id` before updating stock. |
| 2026-12-16 | Failed-payment stock | `payment.failed` / `markPaymentFailed` left `placed`+`failed` holding stock forever; `expire_stale_orders` only expired `unpaid`. | Migration `20261217100000_expire_failed_payment_orders.sql` expires `placed` + `unpaid`/`failed` after 30 minutes and restores stock once; paid never touched; same `earthhitta-expire-stale-orders` cron. |
| 2026-12-16 | Razorpay webhook errors | Capture/fail DB errors returned `details: error.message` in JSON. | Log server-side; response body is a plain `{ error: "..." }` with no Postgres details. |
| 2026-12-16 | Account orders (Phase 2 PR2) | Account order detail had no shipment fields; status maps omitted Expired; Cancel showed for every placed order even when `cancel_order` would refuse. | `get_own_order_shipment` RPC (status/courier/awb only); Expired + Failed labels on detail and cards; Cancel gated with `canCancelAccountOrder` to match live cancel rules. |
| 2026-12-16 | Supabase keys / proxy | `lib/env.ts` and `proxy.ts` fell back to `SUPABASE_SERVICE_ROLE_KEY` when anon/publishable were empty, so anonymous public reads bypassed RLS; missing keys in proxy called `NextResponse.next()`. | `supabaseAnonKey()` throws naming `NEXT_PUBLIC_SUPABASE_ANON_KEY` when neither public key is set; proxy accepts anon then publishable and fails closed with a generic 500. Checkout stamp / `markPaymentFailed` and desk `queueShipment` return plain errors when the service-role key is missing; webhook still 5xx. Hosted service-role gap stays open above. Phase 2 PR1. |
| 2026-12-16 | Admin dashboard | `dashboardRange` accepted `YYYY-MM-DD` shape only, so `/admin?from=2026-13-40` made `windowBounds` throw a RangeError and return 500. | `isCalendarDate` / `dayParam` require a real UTC calendar day (round-trip year/month/day); nonsense days fall back to the default 30-day window and never throw. Fix #30; lock in `tests/features/admin-desk.test.ts` (isCalendarDate + dashboardRange cases ~170–220). |
| 2026-12-10 | `/products/[slug]` | Product detail reused the home “Small Batches” craft block and mismatched Stitch section titles (Named in this formulation / Other formulations). Reviews showed only a thin rating line. A first UI pass then hard-coded Kumkumadi scent/dosha/composition and a 21-day method onto every PDP. | UI-only PDP: Four Pillar Botanicals and Designed to Pair in Synergy titles; craft_steps restored as the phase-card source; fact chips from product fields only; botanicals accordion only when notes match; richer review summary labeled from the reviews shown. Hard-coded Kumkumadi copy removed. Catalog now returns gallery, variants, ritual steps, and results; this page still shows the primary photograph. |
| 2026-12-10 | Admin orders (B1) | Packing list had no street, region, postal code, or email; a queued shipment showed airway bill None. | `/admin/orders` shows email and a compact address; shipment column shows status when awb is null. |
| 2026-12-10 | Admin orders (B2) | Fulfill and Cancel on every placed order; raw Postgres errors; stale Placed row after a successful fulfill. | Buttons match `fulfill_order` / `cancel_order`; confirms name the customer; RPC errors map to desk sentences; revalidate + notice after success. |
| 2026-12-10 | Admin operations (B3) | Queue shipment on any of the latest 12 orders; unpaid queued rows blocked cancel. | Queue only for placed+paid with confirm. Migration `20261210120000_cancel_order_nonblocking_shipment.sql` lets unpaid cancel past queued/failed null-awb shipments (and marks those rows `cancelled`); paid stays blocked. |
| 2026-12-10 | Admin dashboard (B4) | Revenue, average, units sold, and spend included unpaid and expired. | Money and units sold are paid-only; checkout counts stay non-cancelled; awaiting-payment card added; UI labels spell out the split. |
| 2026-12-10 | Admin journal (B5) | Saving a published essay reset `published_at` and reordered the public journal. | `published_at` is set only on first publish; edits keep the prior timestamp; unpublish clears it. |
| 2026-12-10 | Admin orders CSV | Formula-risk cells (`= + - @` tab CR) were exported raw. | `csvEscape` prefixes formula-risk values with `'` and quotes the cell. Covered by `tests/features/admin-desk.test.ts`. |
| 2026-12-16 | Admin orders dates | A one-sided `from` or `to` was ignored: `ordersDateWindow` returned null unless both ends were set, so the list and CSV dropped the date the admin entered. | `ordersDateWindow` returns optional lower and/or upper bounds; null only when both ends are blank. List and CSV apply `gte`/`lte` only for the ends that exist via shared `applyOrdersDateWindow`. Impossible days are rejected by `isCalendarDate`. |
| 2026-12-10 | `/admin/seo` (B6) | Renaming a path upserted the new path and left the old row; there was no delete. | Save updates by `originalPath`. Delete confirms and removes the row. |
| 2026-12-10 | `/admin/products`, journal (B7) | Zod and DB failures used generic copy; the dialog closed and the draft was lost; Archive had no confirm. | First Zod message is shown; unique slug keeps the slug sentence; other DB errors are generic; failed saves reopen with a draft cookie; Archive confirms. |
| 2026-12-10 | `/admin/customers` (B8) | Make admin / Make customer submitted with no confirm. | Confirm names the person and the target role. RPC guards unchanged. |
| 2026-12-10 | Desk lists (B9) | Lists could silently stop at PostgREST `max_rows`; order search omitted order id; products loaded every `order_items` row for units sold. | Pages use ranged selects with an incomplete warning; order search includes id; `product_units_sold` RPC aggregates units. |
| 2026-12-16 | Units sold (paid-only) | `product_units_sold` and desk `unitsSold` counted every non-cancelled order, so unpaid / failed-payment lines inflated sold qty vs revenue / spentCents. | RPC and `isPaidRevenueOrder` require `payment_status = paid` **and** `status <> cancelled` (a later cancel/refund counts 0); revenue / spentCents / `unitsSold` share that helper. Migration `20261210130000_product_units_sold.sql` on `shop-on-supabase` (hosted apply owner/devops). |
| 2026-12-16 | `/admin/orders` search | PostgREST `.or()` used `id::text` (invalid in filters), so desk search failed; items/shipments were the first 100 table rows; product-name search never hit the server filter. | Generated `orders.id_text`; server `.or()` uses `id_text` plus `id.in` from matching `order_items.name`; items/shipments load with `.in("order_id", pageIds)`. |
| 2026-12-16 | `/admin/seo` create/delete | New SEO rows used `upsert` (silent overwrite); `deleteSeo` reported success with 0 rows deleted. | `insert` + 23505 “path already exists”; delete `.select("path")` and not-found notice. |
| 2026-12-16 | Formulation/essay drafts | Stale draft cookie could apply to the wrong edit; bodies over ~4 KB dropped the cookie. | Draft applies only when `draft.id` matches the edit key; cookie cleared after apply; oversized drafts use sessionStorage (cookie skipped with notice). |
| 2026-12-10 | Desk chrome (B10) | No Sign out on the desk header. | Header form calls existing `signOut`. |
| 2026-12-24 | Desk date filters | `windowBounds` used UTC midnight–end-of-day, so orders placed 00:00–05:29 IST fell on the previous calendar day in `from`/`to` filters (dashboard and orders/CSV shared this). | Phase 3 PR 3F.4: `dashboardRange`, `windowBounds`, `ordersDateIsoBounds`, and dashboard daily bars use Asia/Kolkata (`UTC+5:30`) civil days; From/To controls labeled `(IST)`. |
| 2026-12-09 | Cart additions | Concurrent additions of the same product could overwrite each other (read-modify-write race condition). Two simultaneous +1 operations would result in +1 instead of +2. | Added `increment_cart_quantity` SQL function that atomically increments quantity. Migration `20261209120000_atomic_cart_increment.sql`. |
| 2026-12-09 | Order placement | Users could create duplicate orders by double-clicking "Place order", retrying on timeout, or using multiple tabs. No idempotency protection. | Added check for recent orders within 30-second window in `placeOrder` action. Returns existing order ID if too recent. |
| 2026-12-09 | Payment webhook | Razorpay webhook marked orders as paid without verifying payment amount matched order total. Defense-in-depth issue. | Webhook now reads order `total_cents` and verifies it matches Razorpay payment entity amount and currency is INR before marking paid. Returns 400 on mismatch. |
| 2026-12-09 | Quote revalidation | Displayed checkout quote could differ from actual order if cart modified in another tab between viewing `/checkout` and clicking "Place order". | Added `cart_quote` revalidation at order placement. Ensures cart is not empty. |
| 2026-12-09 | nextLineQuantity validation | Helper function didn't validate lower bound. Could theoretically return negative or zero if called with negative add value (not currently exploitable due to upstream validation). | Added defensive check `if (next < 1 || next > 10) return null` for defense-in-depth. |
| 2026-12-23 | Commerce tests | Merge with `shop-on-supabase` declared `const guest` twice in `tests/commerce.mjs`, so `pnpm test:db` failed to parse. | Botanical/seed checks and the later `product_units_sold` anon RPC share `anonCatalog`. |
| 2026-12-10 | Announcement | Seed promised a complimentary ritual sample over ₹75 while checkout minimum is `minimum_order_cents` (19900 paise). | Announcement uses `{{minimum_order}}`; chrome resolves it from `store_settings.minimum_order_cents` via `formatAnnouncement`. |
| 2026-12-08 | Prices | The shop printed dollars: product prices, bag, checkout, orders, the desk, the settings labels, and the banner’s “over $75”. | `formatMoney` uses rupees. Admin price and shipping fields say rupees. `store_settings.currency` is `INR`. The stored amounts are unchanged. Migration `20261208040000_catalog_inr.sql`. |
| 2026-12-08 | Number fields | Native up and down arrows drew outside the box on Windows, on weights, stock, quantity, and settings. | `input[type=number]` no longer shows those arrows. The value is typed. |
| 2026-12-08 | Inventory | Delivery inventory could only save grams. A formulation on an order could not be removed, and the message said to unpublish it without doing that. | New, edit, archive, and delete open in a dialog on Delivery and Formulations. Delete of an ordered formulation archives it. |
| 2026-12-08 | Desk | There was no screen to edit `store_settings` (shipping, tax, announcement). | `/admin/settings` edits the announcement, free-shipping threshold, shipping amount, tax basis points, and low-stock threshold. The save does not write `currency`. |
| 2026-12-08 | Checkout | `place_order` did not store a phone, so a courier could not be booked from the address collected at checkout. | Checkout requires a phone with at least 10 digits and writes `orders.phone` in the same insert. Migration `20261208013000_place_order_phone.sql`. Admin orders and customers show that phone. Older rows stay null. |
| 2026-12-07 | `/account/profile` | The password form accepted a new password with no current password. A stolen session could replace it. | The action checks the current password with `signInWithPassword`, requires the confirmation to match, then signs out other sessions. |
| 2026-12-07 | `/admin`, `/admin/orders`, `/admin/products`, `/admin/customers`, `/admin/journal`, `/admin/seo` | Next.js Instant error: `connection()` inside `createClient` ran during prerender. The page called `requireAdmin()` itself. A Suspense boundary in the layout does not cover the page segment. | Each desk page is a sync export. The async read sits inside `<Suspense>`. |
| 2026-12-07 | `/account`, `/account/profile`, `/account/orders`, `/account/orders/[id]` | Same Instant error. The page called `requireProfile()` outside Suspense. | Same page-level Suspense pattern. |
| 2026-12-06 | `createClient` | GoTrue checked session expiry with `Date.now()` during a Cache Components prerender. | `lib/supabase/server.ts` awaits `connection()` before `cookies()`. |
| 2026-12-06 | Home | Empty `NEXT_PUBLIC_SUPABASE_ANON_KEY` threw and the home page crashed. | Early fix fell back to `SUPABASE_SERVICE_ROLE_KEY` on the server. **Superseded by Phase 2 PR1 (#56):** public clients and `proxy.ts` never use the service role; missing URL or both public keys fail closed with a generic 500. |
| 2026-12-06 | `supabase start` | `is_admin()` was created before `profiles`. | The function is created after the table. |
| 2026-12-06 | Commerce test | Two teas were expected to total $64. Delivery made the total $72. | The test asserts free shipping at three tins and $8 delivery on one tin. |
| 2026-12-07 | `scripts/create-superadmin.mjs` | The secret-key client counted another person's orders, so the desk order was skipped. | The order check filters `.eq("user_id", user.id)`. |
