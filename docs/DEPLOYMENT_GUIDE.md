# Deployment Guide

Earthhitta is deployed on Vercel and uses hosted Supabase (project `yagjnglohlhdazcabxvv`).

## CI/CD Pipeline

**Continuous Integration**: All changes go through automated testing before merge.

**Workflow**: `.github/workflows/ci.yml`  
**Triggers**: Pull requests into any base branch; pushes to `main`, `shop-on-supabase`, and `release/**`  
**Tests**: Lint, typecheck, build, feature tests, migration tests, and database tests against the local Supabase stack  
**Status**: [![CI](https://github.com/raghavrallan/EARTHHITTA/actions/workflows/ci.yml/badge.svg)](https://github.com/raghavrallan/EARTHHITTA/actions/workflows/ci.yml)  
**Details**: See [TESTING_STRATEGY.md](TESTING_STRATEGY.md)

Jobs use checkout, pnpm, and a local Supabase CLI stack only—no repository secrets. The `test-db` job exports `DB_URL` (plus API URL and keys) from `supabase status -o env` into `$GITHUB_ENV` so `pnpm test:db` can reach the local Postgres. Concurrency is keyed on `github.ref` (the PR merge ref), so base-branch shape does not affect cancel-in-progress behavior.

**Branch protection** (recommended):
- Require CI passing before merge
- Required checks: `lint`, `typecheck`, `build`, `test-features`, `migrations`, `test-db`, `status-check`

---

## Release branching and tagging

Production on `main` is tagged with annotated semver tags. **Current production:** annotated tag [`v2.0.3`](https://github.com/raghavrallan/EARTHHITTA/releases/tag/v2.0.3) on `d64e97b` (merge `d64e97b2`, PR [#187](https://github.com/raghavrallan/EARTHHITTA/pull/187)); deploy `dpl_JAuHpzddhNV3LNbd4biPinwDhTih` READY on `www.earthhitta.com`, region `bom1`. Rollback target: v2.0.2 `dpl_7jmCamWKxPaw478HchnLESLsDLhc`. (`package.json` `"version"` on that commit is still **`2.0.2`**.)

### Current production line

| Artifact | Purpose |
| --- | --- |
| Annotated tag `v1.0.0` on `main` at `9f0cc1ca` (PR #65) | First production release — Phase 1 complete + Phase 2 PR1/PR2/PR3/PR5; live at https://earthhitta.vercel.app |
| Branch `release/v1.0.0` | Hotfix line for patches against the v1.0.0 production cut |
| Branch `release/v2.0.0` / annotated tag `v2.0.0` | Phase 3 major release (`v2.0.0`) |
| Branch `release/v2.0.1` | Patch on `v2.0.0`: auth confirmation redirect (#160), branded Auth email templates (#162), signup toast + `/login?registered=1` (#164). No migrations. |
| Branch `release/v2.0.2` | Patch on `v2.0.1` (**`2.0.2` released**): production-only 308 from `*.vercel.app` → `https://www.earthhitta.com` (#167; excludes `/api` and `/_next`); signup `/login?registered=1` existing-account copy (#168) + feature tests (#169); signup no-enumeration (#170) + feature tests (#172). No migrations. |
| Annotated tag `v2.0.3` / deploy `dpl_JAuHpzddhNV3LNbd4biPinwDhTih` | **Current prod** (2027-01-01): speed + reset pages on `main` `d64e97b` / PR [#187](https://github.com/raghavrallan/EARTHHITTA/pull/187); `bom1`, ops cron bypass, auth dedupe, public catalog cache, Material Symbols, reset pages; item **4b** FK indexes **hosted applied** (`20270101120000_fk_covering_indexes.sql`). Hosted migrations: **31**. |

### Semver going forward

- **`v1.x.y`** — Phase 2 completion work and minor/patch fixes on the v1 line
- **`v2.0.0`** — Phase 3 major release
- **`v2.0.1`** — Auth confirmation / branded Auth emails / signup toast patch (see above)
- **`v2.0.2`** — Production `*.vercel.app` host redirect to www (#167), signup existing-account copy (#168 / tests #169), signup no-enumeration (#170 / tests #172); `package.json` **`2.0.2`** released
- **`v2.0.3`** — **Released** (tag on `d64e97b`, prod `dpl_JAuHpzddhNV3LNbd4biPinwDhTih`): items 1, 1b, 2–5; font half of 4; **4b** hosted applied — `bom1`, ops cron bypass, auth dedupe, public `"use cache"`, Material Symbols non-blocking, recovery-hardened reset pages
- On every production release to `main`, cut a `release/vX.Y.Z` branch and an annotated `vX.Y.Z` tag on the production commit
- **Hosted Supabase migrations must be applied and verified before merging to `main`**

Example tag message shape: `vX.Y.Z — Earthhitta production release (…)`.

### Hosted Auth URL Configuration (standing prod requirement)

Hosted Supabase Auth → Authentication → URL Configuration (env **names** / public URLs only — never paste secret values into docs):

- **Site URL** = `https://www.earthhitta.com`
- **Redirect URLs** must include `https://www.earthhitta.com/auth/callback**`
- Keep the allow-list tight: no bare `**` and no `https://*.vercel.app/**` wildcards; do not keep a vercel.app alias as Site URL
- Apply the repo’s `supabase/templates/confirmation.html` and `supabase/templates/recovery.html` to hosted Auth (Confirm signup / Reset password) so branded email HTML shows in production mail — local `supabase/config.jsonc` alone does not update hosted templates. **Hosted Reset password template check still pending.**

Also mirrored in [SUPABASE_CONFIGURATION.md](SUPABASE_CONFIGURATION.md). Incident + fix: [BUGS.md](BUGS.md).

---

## Prerequisites

Before deployment, ensure the hosted Supabase project has the migrations under `supabase/migrations/` applied in filename order. The repo on `shop-on-supabase` currently includes:

- `20261206180000_earthhitta.sql` — Base schema
- `20261207233000_operations.sql` — Jobs queue and operations
- `20261208013000_place_order_phone.sql` — Phone field
- `20261208040000_catalog_inr.sql` — INR currency
- `20261209120000_atomic_cart_increment.sql` — Cart atomic ops
- `20261209180000_checkout_hardening.sql` — Checkout hardening
- `20261209200000_idempotency_expiry_rate_limit.sql` — Idempotency, `order_attempts` rate limit, unpaid expiry
- `20261210000000_minimum_order_value.sql` — Minimum order
- `20261210010000_fix_overlapping_policies.sql` — RLS policy fixes
- `20261210020000_admin_security_fixes.sql` — Admin security
- `20261210030000_admin_audit_complete.sql` — Admin audit complete
- `20261210040000_orders_user_id_nullable.sql` — Orders survive profile delete
- `20261210050000_schedule_ops_crons.sql` — `earthhitta-expire-stale-orders` + `earthhitta-ops-jobs`
- `20261210120000_cancel_order_nonblocking_shipment.sql` — Unpaid cancel past pre-booking shipments
- `20261210130000_product_units_sold.sql` — Admin paid-only units sold RPC
- `20261210140000_product_images.sql` / `20261210150000_product_variants.sql` — PDP gallery and variants
- `20261210160000_products_ritual_steps.sql` / `20261210170000_products_results_panel.sql` — PDP jsonb
- `20261210180000_orders_id_text.sql` — Generated `orders.id_text` for desk search
- `20261216193240_product_images_bucket.sql` / `20261216193245_…` / `20261216193400_…` — Storage bucket `product-images` + admin SELECT
- `20261217100000_expire_failed_payment_orders.sql` — Expire failed as well as unpaid
- `20261217110000_customer_order_shipment.sql` — `get_own_order_shipment`
- `20261224000000_journal_posts_author.sql` / `20261224010000_collections_headline.sql` — Journal author + collection headline
- `20261224120000_order_refund_notes.sql` — Admin-only `order_refund_notes` ledger for manual / out-of-band refund notes (**local/CI only** until Phase 3 finishes and the owner approves hosted apply)
- `20261224130000_mark_order_returned.sql` — `orders.returned_at` + admin-only `mark_order_returned` RPC; paid revenue / `product_units_sold` exclude returned (**local/CI only** until Phase 3 finishes and the owner approves hosted apply)
- `20261224140000_email_outbox.sql` — `email_outbox` table + service-role `enqueue_email_outbox` (**local/CI only** until Phase 3 finishes and the owner approves hosted apply)
- `20261224150000_email_outbox_cron.sql` — `claim_email_outbox` + pg_cron `earthhitta-email-outbox` → `/api/ops/email` (**local/CI only** until Phase 3 finishes and the owner approves hosted apply)
- `20261224160000_expire_stale_orders_email.sql` — `expire_stale_orders` best-effort `order_expired` enqueue (**local/CI only** until Phase 3 finishes and the owner approves hosted apply)
- `20261224170000_customer_addresses.sql` — Saved `customer_addresses` + owner-only RLS + `set_default_customer_address` (**reconcile** vs hosted out-of-band `20261224132042` before apply; see below)
- `20261224180000_wishlist_items.sql` — Owner-only `wishlist_items` (SELECT/INSERT/DELETE; anon revoked) (**local/CI only** until Phase 3 finishes and the owner approves hosted apply)
- `20261224190000_return_requests.sql` — `return_requests` + `is_order_return_eligible` / `get_own_order_return_window` + admin approve/reject/complete RPCs (**local/CI only** until Phase 3 finishes and the owner approves hosted apply)
- `20261224200000_verified_buyer_reviews.sql` — `submit_review` paid non-cancelled only; `list_reviews` adds `verified_buyer` (**local/CI only** until Phase 3 finishes and the owner approves hosted apply)
- `20261224210000_newsletter_unsubscribe.sql` — nullable `newsletter_subscribers.unsubscribed_at` (**local/CI only** until Phase 3 finishes and the owner approves hosted apply)
- `20261224220000_inquiries.sql` — `inquiries` + `inquiry_attempts` + `submit_inquiry` / `check_inquiry_rate_limit` / `inquiry_client_ip_from_headers` (**local/CI only** until Phase 3 finishes and the owner approves hosted apply)
- `20261224230000_stock_ledger.sql` — append-only `stock_ledger` + same-txn wires in stock movers + `admin_adjust_product_stock` (**local/CI only** until Phase 3 finishes and the owner approves hosted apply)
- `20261225000000_discount_codes.sql` — `discount_codes` + `discount_redemptions` + `orders.discount_*` + updated `quote_amounts` / `place_order` (**local/CI only** until Phase 3 finishes and the owner approves hosted apply)
- `20261225010000_customer_notes.sql` — admin-only `customer_notes` for `/admin/customers/[id]` (**local/CI only** until the owner approves hosted apply)
- `20261225020000_rls_security_definer_hardening.sql` — revoke `PUBLIC`/`anon`/`authenticated` `EXECUTE` on `set_return_requests_updated_at()` (3G.2; **local/CI only** until the owner approves hosted apply)

**Hosted today (`yagjnglohlhdazcabxvv`):** **31** `schema_migrations` rows (devops 2027-01-01). Includes out-of-band `20261224132042` (`customer_addresses` from 3C.1 verification; differs from repo `20261224170000_customer_addresses.sql`) and v2.0.3 item **4b** `20270101120000_fk_covering_indexes` (**applied** after owner **migration ok**; indexes `customer_notes_author_id_idx`, `order_refund_notes_created_by_idx`, `wishlist_items_product_id_idx` valid; no RLS/policy/data changes). Remaining Phase 3 migration files on `shop-on-supabase` through `20261225020000_rls_security_definer_hardening.sql` still need owner + `@earthhitta supabase` reconcile/apply for full Phase 3 cutover (see list above).

**Pending hosted (15 Phase 3 migration files on `shop-on-supabase`, with address reconcile first):** `20261224120000_order_refund_notes.sql`, `20261224130000_mark_order_returned.sql`, `20261224140000_email_outbox.sql`, `20261224150000_email_outbox_cron.sql`, `20261224160000_expire_stale_orders_email.sql`, `20261224170000_customer_addresses.sql` (vs hosted `20261224132042`), `20261224180000_wishlist_items.sql`, `20261224190000_return_requests.sql`, `20261224200000_verified_buyer_reviews.sql`, `20261224210000_newsletter_unsubscribe.sql`, `20261224220000_inquiries.sql`, `20261224230000_stock_ledger.sql`, `20261225000000_discount_codes.sql`, `20261225010000_customer_notes.sql`, `20261225020000_rls_security_definer_hardening.sql`.

### Applying pending hosted migrations

Owner / devops applies migrations to the hosted project (this repo does not push to hosted from CI). Prefer:

```bash
npx supabase db push
```

When the CLI reports pending migrations that were applied out of band (or versions that exist on remote under a different history), use:

```bash
npx supabase db push --include-all
```

`--include-all` includes every local migration version that is missing from remote `schema_migrations`, including out-of-order versions. Confirm the pending list before running it. For Phase 3 cutover, reconcile hosted `20261224132042` vs repo `20261224170000_customer_addresses.sql` with owner approval + `@earthhitta supabase` **before** blind-applying create-table/create-policy statements. Filenames for the `product-images` bucket trio (`93240` / `93245` / `93400`) must match hosted versions—do not fold those three files together. Never put key values or database URLs into docs or commits.

## Vercel Deployment

### Project Setup

1. Import the repository from GitHub
2. Set the **Production Branch** to `shop-on-supabase` (NOT `main`)
3. Framework preset: Next.js (auto-detected)
4. Build command: `pnpm build` (auto-detected)
5. Output directory: `.next` (auto-detected)
6. Git deployment allowlist: `vercel.json` → `git.deploymentEnabled` (only `main`, `shop-on-supabase`, and `release/*` create deployments)
7. Ignored Build Step: `bash scripts/vercel-ignore.sh` (set in `vercel.json` as `ignoreCommand`; defense-in-depth on allowlisted branches)
8. Function region: `vercel.json` → `"regions": ["bom1"]` (Mumbai; co-located with hosted Supabase `ap-south-1` — see [Function region (bom1)](#function-region-bom1))
9. Web Analytics: root layout includes `@vercel/analytics/next`; turn on **Web Analytics** for the project in the Vercel dashboard (no extra env vars). Phase **3G.1** enforceable CSP in `next.config.ts` already allow-lists `https://va.vercel-scripts.com` (see [SECURITY.md](SECURITY.md))
10. Speed Insights: root layout includes `@vercel/speed-insights/next` (`<SpeedInsights />` in `app/layout.tsx`); turn on **Speed Insights** for the project in the Vercel dashboard (no extra env vars). CSP `script-src` / `connect-src` already allow Vercel Analytics / Speed Insights endpoints (see [SECURITY.md](SECURITY.md))
11. Security headers: `lib/security-headers.ts` + `next.config.ts` `headers()` for `/(.*)` — `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`, HSTS when `VERCEL=1`, and enforceable `Content-Security-Policy` (Razorpay, Supabase, allow-listed images, Next/Tailwind inline, Vercel vitals). `vercel.json` holds `regions`, `git.deploymentEnabled`, and `ignoreCommand` (no Vercel `crons` key).

### Function region (`bom1`)

Serverless / Node functions defaulted to **iad1** (US East) while hosted Supabase is **ap-south-1** (Mumbai). Each Supabase REST/Auth round trip from iad1 was ~0.8 s of network latency; storefront pages make several sequential calls, so function medians sat in the multi-second range (`/cart` ~3041 ms, `/shop` ~2141 ms, product ~2257 ms).

`vercel.json` pins `"regions": ["bom1"]` so functions run in Mumbai next to Supabase. The Vercel **Hobby** plan allows **one** region; this project uses that single slot for `bom1`.

**Rollback:** remove or revert the `regions` key in `vercel.json`, redeploy; functions return to the platform default (historically iad1). No env changes and no database migrations.

**Crons / webhooks:** `vercel.json` has **no** `crons` array. Schedules run via Supabase **pg_cron** + **pg_net** calling `/api/ops/jobs` and `/api/ops/email` over HTTPS (region-agnostic). Razorpay posts to `/api/razorpay/webhook` over HTTPS (also region-agnostic). Moving functions to `bom1` does not change those URLs or secrets.

### Ops cron firewall bypass (`ops cron bypass`)

Vercel managed bot protection (`action: challenge`) was returning **429** to every pg_cron HTTP call into `/api/ops/*`. Prod firewall rule **`ops cron bypass`** bypasses the challenge when:

- the path **starts with** `/api/ops/`, **and**
- an `authorization` header is **present** (presence only).

The rule holds **no** secret. Handlers still authorize with length + `timingSafeEqual` on Bearer `CRON_SECRET` / `JOBS_SECRET` (`app/api/ops/jobs/route.ts`, `isEmailOutboxCronAuthorized`). Bot protection stays on **challenge** everywhere else. Never put secret values in the firewall rule, `vercel.json`, or docs.

### Git deployment allowlist (`git.deploymentEnabled`)

On the Vercel Hobby plan, every deployment record counts toward the 100 deployments / 24h cap — including builds that later become `CANCELED` via `ignoreCommand`. `vercel.json` therefore sets `git.deploymentEnabled` with minimatch rules so Vercel evaluates the branch allowlist at the Git webhook **before** creating any deployment:
| Rule | Effect |
| --- | --- |
| `"*": false` and `"**/*": false` | Default: no Vercel deployment for any branch |
| `"main": true` | Production / mainline deploys |
| `"shop-on-supabase": true` | Integration / production branch deploys |
| `"release/*": true` | Release-line deploys |

Branches such as `dev/*`, `tests/*`, `docs/*`, and `cursor/*` create **0** Vercel deployments and use **0** Hobby quota. GitHub Actions still runs Lint, Type Check, Build, Feature Tests, Migration Tests, and Database Tests on PRs independently of this allowlist.

### Ignored Build Step (branch allowlist + docs/tests)

On allowlisted branches only, `ignoreCommand` remains as defense-in-depth: `vercel.json` sets it to `bash scripts/vercel-ignore.sh` (shipped in [#74](https://github.com/raghavrallan/EARTHHITTA/pull/74); Hobby gate via `git.deploymentEnabled` in [#85](https://github.com/raghavrallan/EARTHHITTA/pull/85) / [#84](https://github.com/raghavrallan/EARTHHITTA/pull/84)) so preview pushes can still skip the build after a deployment record exists.

**Branch allowlist (script-level):** Preview builds continue only for `main`, `shop-on-supabase`, and `release/*`. Individual PR/feature branches (`dev/*`, `tests/*`, `docs/*`, `cursor/*`, and other one-off branches) skip via `ignoreCommand` if a deployment record was created — GitHub Actions already runs the full **7/7** CI gate (Lint, Type Check, Build, Feature Tests, Migration Tests, Database Tests, status-check) on those PRs.

On allowlisted preview branches, the script then diffs `$VERCEL_GIT_PREVIOUS_SHA..HEAD` (the last successfully deployed commit on the branch), not only `HEAD^`. That way a multi-commit push whose tip is docs-only still builds if an earlier commit in the range touched app code.

| Outcome | When |
| --- | --- |
| Always build | `VERCEL_ENV=production` |
| Always build | `VERCEL_GIT_COMMIT_REF` is empty/unset (fail open) |
| Skip (exit 0) | Preview and `VERCEL_GIT_COMMIT_REF` is not `main`, `shop-on-supabase`, or `release/*` |
| Always build | Allowlisted preview, and `VERCEL_GIT_PREVIOUS_SHA` is empty (first deploy on the branch), or `git cat-file -e "$VERCEL_GIT_PREVIOUS_SHA^{commit}"` fails (SHA outside the shallow clone) |
| Skip (exit 0) | Allowlisted preview, and nothing outside `docs/**`, `**/*.md` via `:(exclude,glob)**/*.md` (including root `README.md`), and `tests/**` changed since `VERCEL_GIT_PREVIOUS_SHA` |
| Build (exit 1) | Allowlisted preview with changes under `app/`, `lib/`, `supabase/`, config, `package.json`, `pnpm-lock.yaml`, or any other non-excluded path since that previous SHA |

Skipped builds do not produce a new preview URL. On GitHub, the Vercel check for that commit shows as skipped (Vercel deployment state `CANCELED`; GitHub commit status indicates a skipped deployment; repository_dispatch type `vercel.deployment.ignored`). Redeploy from the Vercel dashboard with “Use project's Ignore Build Step” unchecked if you need a build of a skipped commit. Note: a `CANCELED` deployment still counted toward the Hobby cap before `git.deploymentEnabled` gated non-allowlisted branches at the webhook.

### Environment Variables

Configure these environment variables in Vercel for each environment (Production, Preview, Development):

#### Public Variables (NEXT_PUBLIC_*)

| Variable | Purpose | Required | Example |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | Yes | `https://yagjnglohlhdazcabxvv.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable/anon key (from project settings) | Yes | Env **name** only in docs; or use `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Alternate public key name accepted by `lib/env.ts` / `proxy.ts` | No | Used only when anon key is unset |
| `NEXT_PUBLIC_SITE_URL` | Canonical storefront origin for sitemap, robots, and metadata | No | Production on `main` already bakes `https://www.earthhitta.com` (`f0c558ce`, [#84](https://github.com/raghavrallan/EARTHHITTA/pull/84)). Leave unset on other envs to fall back to `https://earthhitta.vercel.app` when `VERCEL_ENV=production`, else `VERCEL_URL` on previews |

#### Server-Only Secrets

| Variable | Purpose | Required | Notes |
| --- | --- | --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key for server operations | Yes | Never expose to client; webhook / checkout stamp / ops jobs |
| `SUPABASE_DB_URL` | Direct Postgres URL for local/scripts migration apply | No | Not used by the Vercel runtime |
| `RAZORPAY_KEY_ID` | Razorpay account key ID | Yes | Payment processing |
| `RAZORPAY_KEY_SECRET` | Razorpay account secret | Yes | Payment processing |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook signature verification | Yes | Webhook security |
| `SHIPROCKET_EMAIL` | Shiprocket API user email | Yes | Shipping integration |
| `SHIPROCKET_PASSWORD` | Shiprocket API user password | Yes | Shipping integration |
| `SHIPROCKET_PICKUP_LOCATION` | Pickup location name in Shiprocket account | Yes | Must match account |
| `JOBS_SECRET` | Authorization for ops jobs endpoint (backward compat) | Optional | For POST callers |
| `JOBS_URL` | Base URL for `scripts/run-jobs.mjs` | Optional | Defaults to `http://localhost:3000` |
| `CRON_SECRET` | Authorization for ops jobs HTTP endpoint | Yes | Must match Vault secret `earthhitta_cron_secret` |
| `EMAIL_PROVIDER` | Transactional email provider | No | Defaults to `resend` |
| `RESEND_API_KEY` | Resend API key for live sends | No | Blank → dry-run (no HTTP) |
| `EMAIL_FROM` | From address for transactional mail | No | Required for live Resend sends |
| `EMAIL_DRY_RUN` | Force dry-run (`true`) or allow live on preview (`false`) | No | Preview defaults to dry-run unless `false` |
| `NEWSLETTER_UNSUBSCRIBE_SECRET` | HMAC secret for signed newsletter unsubscribe tokens | No* | Required for `/api/newsletter/unsubscribe` to accept tokens; missing/blank fails closed (HTTP 400). Env **name** only — never a value in docs |
| `VERCEL_ENV` / `VERCEL_URL` | Platform SEO / ignore-build / email dry-run inputs | Platform | Set by Vercel; not configured by hand |
| `VERCEL_GIT_PREVIOUS_SHA` | Last successful deploy SHA for ignore-build | Platform | Used by `scripts/vercel-ignore.sh` |

**Security Note:** Never commit secret values to git. Never put service role keys in public client code.

**Important:** 
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` must always be set on Vercel (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as the accepted alternate). `lib/env.ts` and `proxy.ts` never fall back to `SUPABASE_SERVICE_ROLE_KEY`; missing URL or both public keys fails closed with a generic 500.
- `SUPABASE_SERVICE_ROLE_KEY` is **required** on Vercel production and preview for commerce and ops. Without it, `createServiceClient()` throws (`lib/supabase/service.ts`), so the Razorpay webhook cannot mark payments paid/failed, checkout cannot stamp `razorpay_order_id`, and `/api/ops/jobs` cannot book or track shipments. DevOps confirmed the public URL and anon key are set; the service-role env **name** is still missing on hosted Vercel (see [BUGS.md](BUGS.md)). Never put a value in docs or git.
- `CRON_SECRET` in Vercel must exactly match the Vault secret `earthhitta_cron_secret` in Supabase. The pg_cron jobs read from Vault and pass it to `/api/ops/jobs` and `/api/ops/email` as `Authorization: Bearer <value>`.

### Supabase Configuration

In the Supabase dashboard for project `yagjnglohlhdazcabxvv`:

1. **Authentication → URL Configuration:** standing prod values — Site URL `https://www.earthhitta.com`; Redirect URLs include `https://www.earthhitta.com/auth/callback**`; tight allow-list (see [Hosted Auth URL Configuration](#hosted-auth-url-configuration-standing-prod-requirement)). Do not set Site URL to a vercel.app alias.

2. **Authentication → Email:**
   - Enable email confirmations
   - Hosted Auth currently uses Supabase’s **built-in mailer** (team addresses only; a few emails per hour). Real customer confirmation/recovery mail needs **custom SMTP** — planned Resend via `smtp.resend.com` with the `earthhitta.com` domain verified (SPF/DKIM), a raised Auth email rate limit, and Vercel env **names** `RESEND_API_KEY` and `EMAIL_FROM`. **Pending / not yet configured** (see [SUPABASE_CONFIGURATION.md](SUPABASE_CONFIGURATION.md#mail)). Never put key values in docs.

3. **Database → Extensions:**
   - Enable `pg_cron` extension (optional, see Order Expiry section)

### Remote Image Patterns

The app is configured to serve images from:
- `lh3.googleusercontent.com` — Stitch design images
- `yagjnglohlhdazcabxvv.supabase.co/storage/v1/object/public/**` — Supabase Storage (bucket `product-images` for desk uploads; public read)

`next.config.ts` → `images` keeps that host allow-list strict (no wildcard `**` hostnames), prefers `formats: ['image/avif', 'image/webp']`, and sets `minimumCacheTTL` from `lib/cwv-config.ts` (`IMAGE_MINIMUM_CACHE_TTL_SECONDS`, 31 days) so Hobby image optimization reuses cached derivatives. Storefront `Photo` uses layout-matched `IMAGE_SIZES` and Next 16 `preload` only on true LCP heroes. Brand icons are App Router metadata files: `app/favicon.ico`, `app/icon.svg`, `app/apple-icon.png` (Earthhitta wordmark leaf / primary + surface palette)—no manual `<link rel="icon">` in `app/layout.tsx`. Personalized `/cart`, `/checkout`, `/account/**`, `/admin/**`, and `/api/**` stay dynamic under `cacheComponents` (see `routeCachePolicy` in `lib/cwv-config.ts`). `vercel.json` `git.deploymentEnabled` and `scripts/vercel-ignore.sh` are unchanged.

### Production `*.vercel.app` → www host redirect (v2.0.2)

When `VERCEL_ENV === "production"` at build time, `next.config.ts` → `redirects()` (via `lib/vercel-host-redirect.ts`) emits one permanent **308** rule:

| Field | Value |
| --- | --- |
| `has` | `{ type: "host", value: ".*\\.vercel\\.app" }` (matches `earthhitta.vercel.app`, project aliases, `*-git-main-*`, per-deployment prod URLs) |
| `source` | `/:path((?!api(?:/|$)|_next(?:/|$)).*)` — every path **except** `/api` (+ nested) and `/_next` (+ nested) |
| `destination` | `https://www.earthhitta.com/:path` (request query string is preserved by Next) |
| `permanent` | `true` → HTTP 308 |

**Why:** a test signup landed on the production `*.vercel.app` alias instead of www. Browser traffic on those hosts must move to the canonical storefront.

**Exclusions:** `/api/:path*` stays on the request host so pg_net cron/webhook callers (`/api/ops/jobs`, `/api/ops/email`, Razorpay webhook, etc.) are not forced through a redirect they may not follow. `/_next/...` stays local for Next internals.

**Preview:** when `VERCEL_ENV` is `preview` (or unset / not `production`), the rule is **absent** so Preview deployments on `*.vercel.app` keep working.

**Unchanged:** security headers / CSP; apex `earthhitta.com` → `www.earthhitta.com` (Vercel domains 308); www itself is never redirected by this rule.

Ensure migrations `20261216193240_product_images_bucket.sql`, `20261216193245_product_images_drop_list_select.sql`, and `20261216193400_product_images_admin_select.sql` are applied on hosted before relying on desk image upload. Additional hosts can be added in `next.config.ts` → `images.remotePatterns` only when the allow-list in `validateImageUrl` is updated to match.

## Order Expiry & Jobs Strategy (pg_cron)

`placed` orders that stay `unpaid` or `failed` expire after 30 minutes and their stock is restored once (paid orders are never expired). Shipping/tracking jobs process every minute. Both are scheduled using **pg_cron** and work on Vercel Hobby plan.

### Implementation

The migration `20261210050000_schedule_ops_crons.sql` creates two scheduled jobs:

1. **Order Expiry** (every 15 minutes): Calls `expire_stale_orders()` SQL function directly
2. **Ops Jobs** (every minute): Hits `POST /api/ops/jobs` via `pg_net` with secrets from Vault
3. **Email outbox** (every minute): Hits `POST /api/ops/email` via `pg_net` with the same Vault secret **names** (`earthhitta_site_url`, `earthhitta_cron_secret`)

### Setup: Vault Secrets

Before applying the migration, create two secrets in Supabase Vault (run once in SQL Editor with service role):

```sql
-- Production site URL (no trailing slash)
select vault.create_secret('https://your-production-url.vercel.app', 'earthhitta_site_url');

-- Random secure string matching CRON_SECRET env var in Vercel
select vault.create_secret('your-random-secure-cron-secret', 'earthhitta_cron_secret');
```

**Important:** The `earthhitta_cron_secret` value must match the `CRON_SECRET` environment variable set in Vercel. The `/api/ops/jobs` and `/api/ops/email` routes validate `Authorization: Bearer $CRON_SECRET`.

### Applying the Migration

After creating the Vault secrets, apply the migration (and any later pending files) with `npx supabase db push`, or `npx supabase db push --include-all` when the CLI lists out-of-order pending versions (see Prerequisites):

```bash
npx supabase db push
```

The cron migration:
- Enables `pg_cron` and `pg_net` extensions
- Grants vault access to postgres role
- Schedules both jobs (idempotent - safe to re-run)

### Monitoring

**View scheduled jobs:**
```sql
select jobid, jobname, schedule, command 
from cron.job 
where jobname like 'earthhitta-%';
```

**View recent job runs:**
```sql
select jobid, runid, job_pid, status, return_message, start_time, end_time
from cron.job_run_details
where jobid in (select jobid from cron.job where jobname like 'earthhitta-%')
order by start_time desc limit 20;
```

**View HTTP responses (ops_jobs only):**
```sql
select id, status_code, content, created
from net._http_response
order by created desc limit 20;
```

### Manual Testing

**Test expiry function:**
```sql
select public.expire_stale_orders();
```

**Manually trigger ops jobs HTTP call:**
```sql
select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name = 'earthhitta_site_url') || '/api/ops/jobs',
  headers := jsonb_build_object(
    'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'earthhitta_cron_secret'),
    'Content-Type', 'application/json'
  ),
  body := '{}'::jsonb,
  timeout_milliseconds := 30000
);
```

### Unscheduling (if needed)

```sql
-- Unschedule order expiry
select cron.unschedule(jobid) from cron.job where jobname = 'earthhitta-expire-stale-orders';

-- Unschedule ops jobs
select cron.unschedule(jobid) from cron.job where jobname = 'earthhitta-ops-jobs';

-- Unschedule email outbox
select cron.unschedule(jobid) from cron.job where jobname = 'earthhitta-email-outbox';
```

The `expire_stale_orders()` function also runs opportunistically during each checkout, so automated expiry is a safety net.

## Supabase Vault Secrets

The pg_cron jobs read secrets from Supabase Vault at runtime. Create these in the SQL Editor (service role) before the first deployment:

| Vault Secret Name | Purpose | Example Value |
| --- | --- | --- |
| `earthhitta_site_url` | Production site URL (no trailing slash) | `https://earthhitta.vercel.app` |
| `earthhitta_cron_secret` | Bearer token for /api/ops/jobs and /api/ops/email (matches CRON_SECRET in Vercel) | Random secure string |

**Create with:**
```sql
select vault.create_secret('https://your-production-url.vercel.app', 'earthhitta_site_url');
select vault.create_secret('your-random-secure-cron-secret', 'earthhitta_cron_secret');
```

**Update if needed:**
```sql
select vault.update_secret(id, 'new-value', 'earthhitta_site_url') 
from vault.secrets where name = 'earthhitta_site_url';
```

## `www.earthhitta.com` production cutover (deferred)

Owner decision **2026-12-24:** defer the custom-domain cutover until Phase 3 is release-ready. **Phase 3 feature work is complete** on `shop-on-supabase` (**36/36**, tip `5996ac9e`, Wave **3G** shipped). Cutover still waits on hosted migrations + explicit owner yes for prod. Env **names** and public URLs only — never secret values.

| Step | Status | Action |
| --- | --- | --- |
| 1. Vault site URL | **Pending** owner confirmation (1:1 with `@earthhitta supabase`) | Hosted Supabase Vault: update secret **name** `earthhitta_site_url` (used by `earthhitta-ops-jobs` and `earthhitta-email-outbox` pg_cron via `pg_net`) from `https://earthhitta.vercel.app` to `https://www.earthhitta.com` (no trailing slash). |
| 2. Auth URLs | **Done** (owner 2027-01-01; reset redirect verified 10:13 PM IST) | Hosted Supabase Auth → URL Configuration: Site URL `https://www.earthhitta.com`; Redirect URLs include `https://www.earthhitta.com/auth/callback**`; tight allow-list (no bare `**` / `https://*.vercel.app/**`). See [Hosted Auth URL Configuration](#hosted-auth-url-configuration-standing-prod-requirement). |
| 2b. OAuth Server Authorization Path | **Pending** owner confirmation at Phase 3 prod cutover (1:1 with `@earthhitta supabase`) | When OAuth 2.1 Server is enabled: set Auth OAuth Server **Authorization Path** to `/oauth/consent` (`https://www.earthhitta.com/oauth/consent`). Storefront route is `app/oauth/consent`. Env **names** only (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) — never values. No new env vars. |
| 3. Hosted Phase 3 migrations | **Pending** owner + `@earthhitta supabase` | Reconcile hosted `20261224132042` vs repo `20261224170000_customer_addresses.sql`, then apply the remaining queued Phase 3 migrations through `20261225020000_rls_security_definer_hardening.sql` (**15** files; see Prerequisites). |
| 4. Vercel prod bake | **Done** on `main` (`f0c558ce`, [#84](https://github.com/raghavrallan/EARTHHITTA/pull/84)) | `NEXT_PUBLIC_SITE_URL=https://www.earthhitta.com` is already live in the production build (sitemap, robots, metadata). No further prod redeploy required for this env name alone. |
| 5. Optional DNS | Optional | GoDaddy `www` CNAME may be pointed from `earthhitta.com.` to Vercel’s rank-1 target `f7a8aad3f118220a.vercel-dns-017.com.` when the owner is ready to prefer that DNS shape. |

Also mirrored in [OPERATIONS.md](OPERATIONS.md#wwwearthhittacom-production-cutover-deferred) and [phases/phase-3.md](phases/phase-3.md#wave-3a-shipped-55).

## Post-Deployment

1. **Create first admin:**
   ```bash
   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
     node scripts/create-admin.mjs admin@example.com "password" "Name"
   ```

2. **Verify catalog:** Check that the 6 formulations from `seed.sql` are visible

3. **Smoke test key routes:**
   - `/` — Home page
   - `/shop` — Product catalog
   - `/cart` — Shopping cart
   - `/login` — Authentication

4. **Test checkout flow** (without real payment if Razorpay not configured)

5. **Monitor Cron Jobs:** 
   - Vercel Pro: Dashboard → Cron Jobs tab
   - pg_cron: `select * from cron.job_run_details order by start_time desc limit 10;`

## Development vs Production

| Environment | Branch | Database | Purpose |
| --- | --- | --- | --- |
| Local | Any | Local Supabase (`npx supabase start`) | Development |
| Preview | Feature branches | Hosted project (shared) | PR testing |
| Production | `shop-on-supabase` | Hosted project | Live store |

## Troubleshooting

- **Images not loading:** Check `next.config.ts` remote patterns match your image hosts
- **Auth redirects fail:** Verify Supabase redirect URL allow-list includes your domain
- **Cron not running:** Check Vercel Logs → Functions → Filter by cron path
- **Build fails:** Ensure all required env vars are set for the build (at minimum, Supabase URL/anon key)
