# Operations

Inventory, payment, and delivery stay in this app. There is no second worker process. Postgres holds the queue. The Next.js server does the HTTP calls to Razorpay and Shiprocket.

**CI**: `.github/workflows/ci.yml` runs on pull requests into any base branch, and on pushes to `main`, `shop-on-supabase`, and `release/**`. The `test-db` and `migrations` jobs share `.github/scripts/supabase-start-ci.sh`: log holders of `:5432x` ports before `supabase start`, exclude Mailpit (`-x mailpit`; neither job reads 54324), and on a port/bind start failure run `supabase stop --no-backup`, remove leftover `supabase_` containers, wait, and retry start once (other start failures fail immediately). See [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) and [TESTING_STRATEGY.md](TESTING_STRATEGY.md).

### Release branching and tagging

Ops and deploy follow the same release cut as [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md#release-branching-and-tagging):

- Production tag **`v1.0.0`** is the annotated tag on `main` at `9f0cc1ca` (PR #65); hotfix work for that cut lives on **`release/v1.0.0`**.
- Phase 3 major work integrates on **`release/v2.0.0`** and ships as **`v2.0.0`**.
- **`v2.0.1`** patch on **`release/v2.0.1`**: auth confirmation redirect (#160), branded Auth email templates (#162), signup toast + `/login?registered=1` (#164). No migrations.
- **`v2.0.2`** patch on **`release/v2.0.2`** (**`2.0.2` released**): production-only 308 from Host `*.vercel.app` → `https://www.earthhitta.com` (#167; same path + query; excludes `/api` and `/_next`); signup `/login?registered=1` existing-account copy (#168) + feature tests (#169); signup no-enumeration (#170) + feature tests (#172). No migrations.
- **`v2.0.3`** **released** — tag on `d64e97b` (PR [#187](https://github.com/raghavrallan/EARTHHITTA/pull/187)); prod deploy `dpl_JAuHpzddhNV3LNbd4biPinwDhTih` READY on `www.earthhitta.com` (`bom1`). Items 1, 1b, 2–5; font half of 4; item **4b** FK indexes **hosted applied** 2027-01-01 (`20270101120000_fk_covering_indexes.sql`; hosted **31** migrations). Rollback: v2.0.2 `dpl_7jmCamWKxPaw478HchnLESLsDLhc`.
- Semver: **`v1.x.y`** for Phase 2 completion / minor & patch fixes; **`v2.0.0`** for the Phase 3 major release; **`v2.0.1`** / **`v2.0.2`** for the Auth and vercel.app-host patches above; **`v2.0.3`** current prod for speed + reset pages. Every production release to `main` gets a `release/vX.Y.Z` branch and an annotated `vX.Y.Z` tag.
- **Hosted Supabase migrations must be applied and verified before merging to `main`.**
- Hosted Auth URL Configuration (standing prod): Site URL `https://www.earthhitta.com`; Redirect URLs include `https://www.earthhitta.com/auth/callback**`; tight allow-list — see [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md#hosted-auth-url-configuration-standing-prod-requirement) / [SUPABASE_CONFIGURATION.md](SUPABASE_CONFIGURATION.md). Apply `supabase/templates` confirmation/recovery HTML to hosted Auth so branded email shows in production (**hosted Reset password template check still pending**).
- For **`v2.0.2`**, production builds bake `next.config.ts` `redirects()` from `lib/vercel-host-redirect.ts` only when `VERCEL_ENV === "production"`: Host `.*\\.vercel\\.app` → `https://www.earthhitta.com/:path` (308). `/api` and `/_next` are excluded so pg_net cron/webhooks are not redirected. Preview `VERCEL_ENV` omits the rule. Apex → www remains a Vercel domain redirect (unchanged).
- For **`v2.0.3`**, `vercel.json` sets `"regions": ["bom1"]` so serverless functions run in Mumbai next to Supabase `ap-south-1`. Hobby allows one region. Rollback: remove/revert `regions` and redeploy (or redeploy prior deploy id above). Schedules stay on Supabase pg_cron → HTTPS `/api/ops/jobs` and `/api/ops/email` (region-agnostic); Razorpay webhook stays HTTPS `/api/razorpay/webhook`. Prod firewall rule **`ops cron bypass`** lets those cron calls through bot protection when the path starts with `/api/ops/` **and** an `authorization` header is present (rule holds **no** secret; handlers still Bearer-check with `timingSafeEqual`).

`20261207233000_operations.sql`, `20261208013000_place_order_phone.sql`, and `20261208040000_catalog_inr.sql` are applied on the hosted database. Checkout calls `place_order`, which stores the delivery phone and leaves `payment_status` at `unpaid`. `store_settings.currency` is `INR`. Prices, shipping, and order totals are the stored paise shown as rupees. Checkout opens Razorpay only when both `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set. Until then the page says no card is charged. `book_shipment` refuses unless the currency is `INR`, `payment_status` is `paid`, the phone has at least 10 digits, and the Shiprocket settings below are set.

## Delivery

For a light prepaid parcel, a direct Delhivery contract is the expensive option at this volume. Published cards checked in 2026 put the free aggregator tiers close together:

| Service | What they publish | Fit for this shop |
| --- | --- | --- |
| NimbusPost Essential | About ₹25.50 per 500 g, no monthly fee. COD remittance about T+3. | Slightly cheaper headline rate. |
| Shiprocket Lite | About ₹26 per 500 g on one July 2026 card. Shiprocket's own plan page later described Lite as a low monthly cap with a higher average shipment cost. | The API this shop calls. |
| Delhivery direct | Often quoted around ₹40–55 per 500 g at low volume. | Worth it around 30 shipments a day, not before. |

Sources: a July 2026 rate card updated 27 August 2026, and aggregator pages read 16 November 2026. Couriers reprice. Confirm the live pincode quote before the first label. The ₹1 gap is smaller than a failed pickup or a return.

Earthhitta books **Shiprocket**, prepaid only. One API user can hand the parcel to whichever partner is cheap and serviceable for that pin, including Delhivery. COD is not offered: the COD fee and the return trip cost more than the freight on a small tin.

The API user is created in Shiprocket under Settings → API. It is not the normal login. The login call is `POST https://apiv2.shiprocket.in/v1/external/auth/login`. The token lasts 10 days and is requested again on each job. The ad hoc order call is `POST /v1/external/orders/create/adhoc`. Pickup location must already exist in the Shiprocket account. The name of that location is `SHIPROCKET_PICKUP_LOCATION`. The default box sent with the booking is 12 × 10 × 8 cm. Each formulation's grams are edited on `/admin/operations`. The same page opens a dialog to add a formulation, change it, archive it off the shop, or delete it. A formulation that is already on an order is archived instead of deleted. New rows start at 250 g.

## Payments

Razorpay orders are created on the server with the key id and key secret. The browser receives the key id only when Checkout.js opens. It never receives the secret.

That path runs after `place_order` succeeds, and only when `store_settings.currency` is `INR` and both Razorpay keys are set. The amount is `orders.total_cents` as integer paise (SQL post-discount total from `place_order`; never a client-supplied discount or total), the same number the shop stored. The server then writes `razorpay_order_id` with the service-role client, because authenticated users cannot update `orders`. Stock has already moved inside `place_order`. Account **Pay again** (`resumeOrderPayment`) may reopen Checkout for the same order under the 30-minute window without a second stock decrement only when `checkoutChargesCard()` is true: it reuses a non-empty `razorpay_order_id` or creates and stamps one with a conditional update.

`POST /api/razorpay/webhook` trusts a body only when `X-Razorpay-Signature` matches HMAC-SHA256 of the raw body and `RAZORPAY_WEBHOOK_SECRET`. `payment.captured` is the only writer of `payment_status = paid`. It matches `orders.razorpay_order_id`, stores `razorpay_payment_id`, and queues `book_shipment`. A repeat of the same capture does not queue a second job. `payment.failed` sets `failed` on an unpaid match and does not queue a courier. If Checkout.js reports a failed attempt and the customer closes it, the browser asks the server to set `failed` on that person's own unpaid order. Closing the window without a failed attempt leaves the order `unpaid`. Neither path books a courier.

While a Razorpay key is missing, checkout skips Razorpay, says no card is charged, and leaves the order unpaid. The two orders already on the desk were not sent to Razorpay. They stay unpaid, and their phone is null. Their totals display as ₹76 and ₹40, the same integers that were stored.

## Jobs

`ops_jobs` is the queue. Kinds are `book_shipment` and `sync_tracking`. A job is `queued`, then `running`, then `done` or `failed`. Five attempts, one minute apart, then it stays failed.

`claim_ops_jobs` locks a batch with `for update skip locked`, so two runners cannot take the same row. Only the service role can claim or enqueue. Admins can select the rows (including `payload`); updates go through the service-role helpers. RLS is not weakened.

The runner is the Next.js route `GET/POST /api/ops/jobs`, authorized with `Authorization: Bearer $CRON_SECRET` (or `Bearer $JOBS_SECRET` for backward compatibility). Missing or bad bearer still returns 401. It claims up to 10 jobs and calls Shiprocket. On an unhandled runner failure the route returns HTTP 500 with a plain `{ error: "Failed to process ops jobs" }` body (no `error.message` / Postgres text); details are logged server-side only. An admin on `/admin/operations` can also press **Run now**, which calls the same `runOpsJobs(10)` path after `requireAdmin()` via the service-role client (not the browser).

`/admin/operations` shows a read-only **Ops diagnostics** strip above the jobs table: open failed count (plus failed in the last 24 hours), queued count, running count, latest failure timestamp (newest failed `locked_at`, falling back to `created_at`), and latest run (`locked_at`) timestamp. Counts and timestamps only — no secrets, env values, stack traces, or raw `last_error` in the strip (row `last_error` stays on the jobs table). Jobs show `payload.orderId` as a link to `/admin/orders/[id]` when present. **Retry** on a failed row re-queues it (`status = queued`, `attempts = 0`, `run_after` now) so `claim_ops_jobs` can pick it up. If the job is `book_shipment` and the order already has a shipment `awb`, Retry marks the job `done` and does **not** re-book Shiprocket. `book_shipment` itself also short-circuits when an `awb` already exists.

Run one pass against the dev server:

```powershell
node scripts/run-jobs.mjs
```

In production, pg_cron hits that URL once a minute via `pg_net` (see `docs/DEPLOYMENT_GUIDE.md` for setup). The pg_cron job reads the site URL and bearer token from Supabase Vault at runtime. The courier and Razorpay calls stay in the Next.js route because the API secrets live in the app environment.

`book_shipment` reads the order and refuses unless the currency is INR, `payment_status` is `paid`, the phone has at least 10 digits, and `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, and `SHIPROCKET_PICKUP_LOCATION` are set. It then creates the Shiprocket order unless a shipment `awb` already exists for that order. A booked airway bill queues `sync_tracking` for 30 minutes later. Tracking keeps re-queueing until the status is delivered, returned, or cancelled.

When tracking maps to returned (RTO / return wording), `sync_tracking` only sets `shipments.status = 'returned'`. It does **not** restore stock. An admin confirms the return on `/admin/orders/[id]` with **Confirm return & restore stock**, which calls `mark_order_returned` (`20261224130000_mark_order_returned.sql`; ledger wire in `20261224230000_stock_ledger.sql`): locks the order row, requires `payment_status = paid` and a shipment in `booked` | `in_transit` | `delivered` | `returned`, sets `orders.returned_at`, marks eligible shipments `returned`, restores `order_items` quantities to `products.stock` once, and appends `stock_ledger` `return` rows in the same transaction. A second call is a no-op (idempotent on `returned_at`; no second ledger write). Returned orders are excluded from paid revenue / units sold. Local/CI migration only until owner applies on hosted.

**Stock ledger (3E.1 / 3E.2):** `stock_ledger` is append-only (`20261224230000_stock_ledger.sql` — local/CI until owner applies on hosted). `place_order`, `cancel_order`, `expire_stale_orders`, and `mark_order_returned` write exact delta rows in the same transaction as the `products.stock` change. Desk formulation saves that change stock call `admin_adjust_product_stock` (`reason = adjust`). Bulk set-stock on `/admin/products` calls the same RPC with `reason = bulk` only when delta ≠ 0. Admin SELECT via `is_admin()`; anon/authenticated INSERT/UPDATE/DELETE privileges revoked; BEFORE UPDATE rejects mutation except the FK `orders` `ON DELETE SET NULL` carve-out that nulls `order_id` only after the order is gone. Product FK `ON DELETE CASCADE` still clears ledger rows when a product fixture is removed.

Customers may also open a return request on `/account/orders/[id]` when `is_order_return_eligible` is true (paid + delivered within 7 days of `shipments.updated_at`). The account page reads the window from `get_own_order_return_window`; `get_own_order_shipment` stays status/courier/awb. The desk queue `/admin/returns` approves, rejects, or completes those rows; **Complete** calls `mark_order_returned` once via `complete_return_request` (`20261224190000_return_requests.sql` — local/CI until owner applies on hosted). Stock is never restored by the customer intake alone.

## Auth email (Supabase built-in mailer)

Hosted **Auth** confirmation and recovery mail still goes through Supabase’s built-in mailer (team addresses; a few emails per hour). Customer-facing Auth delivery needs custom SMTP — planned Resend via `smtp.resend.com` with `earthhitta.com` verified (SPF/DKIM), a raised Auth rate limit, and Vercel env **names** `RESEND_API_KEY` and `EMAIL_FROM`. **Pending / not yet configured.** Env **names** only — see [SUPABASE_CONFIGURATION.md](SUPABASE_CONFIGURATION.md#mail) and [AUTHENTICATION_AND_AUTHORIZATION.md](AUTHENTICATION_AND_AUTHORIZATION.md). This is separate from the transactional Resend path below.

## Transactional email

`email_outbox` queues transactional mail (schema from Phase 3B.1). `lib/email/provider.ts` sends via Resend (`POST https://api.resend.com/emails`) with Bearer auth and an `Idempotency-Key`. `lib/email/templates.ts` renders the six allowed templates (`order_confirmation`, `payment_failed`, `order_expired`, `shipment_booked`, `order_cancelled`, `order_returned`) with HTML-escaped dynamic values. `sendOutboxRow` in `lib/email/outbox.ts` advances a `queued` or claimed `processing` row: dry-run marks `sent` with **zero HTTP** and logs only template + outbox row id (never recipient, secrets, or full bodies); live success marks `sent` and clears `last_error`; live failure stores a sanitized `last_error` and follows the same retry contract as `ops_jobs` (five attempts, 60s `run_after` backoff, then `failed`).

The runner is `GET/POST /api/ops/email`, authorized with `Authorization: Bearer $CRON_SECRET` only (constant-time compare). Missing or bad bearer returns 401 with a generic `{ error: "Unauthorized" }` body. It claims up to **10** due rows via service-role `claim_email_outbox` (`FOR UPDATE SKIP LOCKED`, status → `processing`, `attempts` incremented once in SQL) and processes each with `sendOutboxRow` so attempts are not double-incremented. If one claimed row throws, the runner re-queues or fails that row with the same 5-attempt / 60s contract and continues the rest of the batch. Response is `{ claimed, sent, retried, failed, skipped }` counts only — no PII, bodies, or secrets. Unhandled failure → 500 with `{ error: "Failed to process email outbox" }` only.

In production, pg_cron job **`earthhitta-email-outbox`** hits that URL once a minute via `pg_net` (`20261224150000_email_outbox_cron.sql`), reading vault secret **names** `earthhitta_site_url` and `earthhitta_cron_secret` (same pair as `earthhitta-ops-jobs`; never hardcoded values). `CRON_SECRET` in Vercel must match the vault secret `earthhitta_cron_secret`.

**Payment / expiry enqueue hooks (3B.4):** `lib/email/hooks.ts` builds idempotency keys `order:{id}:confirmation`, `order:{id}:failed`, and `order:{id}:expired`, plus template payloads, and wraps `enqueueEmailOutbox` so failures are caught and logged (template + order id + sanitized error only — never recipient, payload, or secrets). The Razorpay webhook enqueues confirmation on a successful `payment.captured` paid update (before shipment queue; duplicate captures enqueue at most once) and payment-failed on `payment.failed` only when the order is still `placed` and `failed`. Unpaid `place_order` enqueues nothing. A delayed `payment.failed` on a cancelled or expired order does not enqueue. `expire_stale_orders` (`20261224160000_expire_stale_orders_email.sql`) best-effort enqueues expired mail for newly expired unpaid/failed rows only; paid orders never get expired mail; enqueue exceptions never abort stock restore.

**Ship / cancel / return enqueue hooks (3B.5):** same best-effort wrapper. `bookShipment` enqueues `order:{id}:shipment` / `shipment_booked` after a new AWB is persisted (AWB short-circuit stays free of extra order reads); outbox failure never rolls back booking. Every `cancel_order` app caller (desk `cancelOrderAction` + account `app/account/actions.ts`) enqueues `order:{id}:cancelled` / `order_cancelled` only after the RPC succeeds. `markOrderReturnedAction` enqueues `order:{id}:returned` / `order_returned` only after `mark_order_returned` succeeds (Owner decision 5); RPC failure never enqueues. Admin desk `/admin/email` lists outbox rows (admin-select RLS + `requireAdmin()`); Resend inserts a new row with key `resend:{sourceId}:{iso}` and never mutates the original.

Dry-run is active when `RESEND_API_KEY` is unset/blank, or `EMAIL_DRY_RUN` is `true`, or `VERCEL_ENV` is `preview` and `EMAIL_DRY_RUN` is not explicitly `false`. Live sends also need `EMAIL_FROM`. `EMAIL_PROVIDER` defaults to `resend`; any other non-empty value fails closed with a sanitized unsupported-provider error (no HTTP).

## Environment

Env **names** only (never values) for commerce and ops:

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
NEXT_PUBLIC_SITE_URL=
NEWSLETTER_UNSUBSCRIBE_SECRET=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_DB_URL=
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
SHIPROCKET_EMAIL=
SHIPROCKET_PASSWORD=
SHIPROCKET_PICKUP_LOCATION=
JOBS_SECRET=
CRON_SECRET=
JOBS_URL=
EMAIL_PROVIDER=
RESEND_API_KEY=
EMAIL_FROM=
EMAIL_DRY_RUN=
```

`NEXT_PUBLIC_SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is required for public clients and `proxy.ts` (anon first). `JOBS_URL` is optional; `scripts/run-jobs.mjs` uses `http://localhost:3000` when it is empty. Email env **names**: `EMAIL_PROVIDER` (default `resend`), `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_DRY_RUN` (preview defaults to dry-run unless set to `false`). Newsletter unsubscribe HMAC env **name**: `NEWSLETTER_UNSUBSCRIBE_SECRET` (required for `/api/newsletter/unsubscribe` to accept tokens; missing/blank secret fails closed with HTTP 400). `NEXT_PUBLIC_SITE_URL` is used when building absolute unsubscribe URLs. Platform vars used by SEO / ignore-build / email dry-run (`VERCEL_ENV`, `VERCEL_URL`, `VERCEL_GIT_PREVIOUS_SHA`) are set by Vercel. Full deployment list: [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

## Newsletter desk & unsubscribe

`/admin/newsletter` lists `newsletter_subscribers` (admin select RLS + `requireAdmin()`). Status filter `all` / `active` / `unsubscribed`, email search `q`, summary counts, and CSV export at `/admin/newsletter/export` (PII; formula-injection neutralized; `Cache-Control: no-store`). Signed-token unsubscribe is `GET`/`POST /api/newsletter/unsubscribe?token=...` — HMAC-SHA256 over the lowercased email with `NEWSLETTER_UNSUBSCRIBE_SECRET`, constant-time verify, service-role update of `unsubscribed_at` (idempotent; no public UPDATE RLS). Duplicate subscribe still returns the clean “already joined” path without weakening insert RLS.

Hosted schema updates use `npx supabase db push`, or `npx supabase db push --include-all` when pending migration versions are out of order relative to remote `schema_migrations` (owner/devops). Phase 3 cutover must reconcile hosted out-of-band `20261224132042` (`customer_addresses`) against repo `20261224170000_customer_addresses.sql` with owner approval + `@earthhitta supabase` before applying the other queued Phase 3 migrations (see [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) and [phases/phase-3.md](phases/phase-3.md#wave-3a-shipped-55)).

## Vercel Web Analytics & Speed Insights

Root `app/layout.tsx` renders `<Analytics />` from `@vercel/analytics/next` and `<SpeedInsights />` from `@vercel/speed-insights/next`. Enable **Web Analytics** and **Speed Insights** for the project in the Vercel dashboard. No extra env vars. Phase **3G.1** ships an enforceable `Content-Security-Policy` via `lib/security-headers.ts` + `next.config.ts` `headers()`; CSP already allow-lists `https://va.vercel-scripts.com` and Vercel vitals `connect-src` hosts so Analytics / Speed Insights are not blocked (full matrix in [SECURITY.md](SECURITY.md)). See [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md#project-setup).

## Core Web Vitals & brand icons (Hobby)

Phase 3 **3G.4** keeps the storefront on Vercel Hobby without extra always-on services. `lib/cwv-config.ts` exports `IMAGE_SIZES`, `IMAGE_FORMATS` / `IMAGE_MINIMUM_CACHE_TTL_SECONDS`, brand icon paths/colors, and `routeCachePolicy` / `PERSONALIZED_ROUTE_PREFIXES` so cart, checkout, account, admin, and API routes stay dynamic while public catalog/home/editorial may use `cacheComponents`. Optimized images use AVIF+WebP with a 31-day minimum cache TTL. Browser tab / home-screen icons are the Earthhitta botanical mark (`/favicon.ico`, `/icon.svg`, `/apple-icon.png`)—not the default Next.js “N”.

## Vercel function region (`bom1`)

`vercel.json` pins `"regions": ["bom1"]` (Mumbai) so Next.js serverless functions run next to hosted Supabase **ap-south-1**. Before this pin, functions ran in **iad1** (US East); each Supabase REST/Auth call paid ~0.8 s of cross-region RTT, and pages that issue 3–6 sequential calls saw multi-second function medians. Hobby allows **one** region — this project uses that slot for `bom1`.

**Rollback:** remove or revert `regions` in `vercel.json` and redeploy (no env or migration changes). **Crons/webhooks:** no Vercel `crons` in `vercel.json`; pg_cron + pg_net call `/api/ops/jobs` and `/api/ops/email` over HTTPS (region-agnostic); Razorpay uses `/api/razorpay/webhook` over HTTPS.

See [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md#function-region-bom1) and [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md#ops-cron-firewall-bypass-ops-cron-bypass).

## Vercel deployments (Hobby quota)

`vercel.json` → `git.deploymentEnabled` is the primary Hobby-quota gate ([#85](https://github.com/raghavrallan/EARTHHITTA/pull/85) / [#84](https://github.com/raghavrallan/EARTHHITTA/pull/84)): Vercel evaluates the branch allowlist at the Git webhook before creating any deployment record. Rules: `"*": false`, `"**/*": false`, then `"main": true`, `"shop-on-supabase": true`, `"release/*": true`. Only those three patterns trigger deployments; all other branches (`dev/*`, `tests/*`, `docs/*`, `cursor/*`, and the rest) create **0** Vercel deployments and use **0** of the 100/24h cap. `CANCELED` deployments from `ignoreCommand` alone still counted toward that cap, which is why the allowlist must run before a deployment is created. GitHub Actions still runs the full **7/7** CI gate (Lint, Type Check, Build, Feature Tests, Migration Tests, Database Tests, status-check) on PRs independently of this allowlist.

On allowlisted branches, `scripts/vercel-ignore.sh` (`vercel.json` → `ignoreCommand`; shipped in [#74](https://github.com/raghavrallan/EARTHHITTA/pull/74)) remains defense-in-depth: it still skips non-allowlisted `VERCEL_GIT_COMMIT_REF` values if a deployment record exists, and on allowlisted preview branches it skips pushes that only touch `docs/**`, markdown (`**/*.md`, including root `README.md`), or `tests/**` since `VERCEL_GIT_PREVIOUS_SHA` (last successful deploy on the branch). Production always builds. If `VERCEL_GIT_COMMIT_REF` is empty/unset, or `VERCEL_GIT_PREVIOUS_SHA` is unset or not in the shallow clone, the script builds (fail open). A skipped commit shows the Vercel GitHub check as skipped (deployment state `CANCELED`). See [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md#git-deployment-allowlist-gitdeploymentenabled) and [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md#ignored-build-step-branch-allowlist--docstests).
**Hosted Vercel prerequisite:** `SUPABASE_SERVICE_ROLE_KEY` must be set (env **name** only in docs—never a value) in production and preview before hosted payment or ops testing. `createServiceClient()` throws when it is missing (`lib/supabase/service.ts`). Without it the Razorpay webhook cannot mark captures paid or record failures, checkout cannot stamp `razorpay_order_id`, and `/api/ops/jobs` / Shiprocket booking fail. See [BUGS.md](BUGS.md) (open item 2026-12-16) and [phases/phase-2.md](phases/phase-2.md) PR1 infra for the full caller list. DevOps has confirmed the public URL and anon key are set; the service-role key is the remaining gap.

## `www.earthhitta.com` production cutover (deferred)

Owner decision **2026-12-24:** defer until Phase 3 is release-ready. **Phase 3 feature work is complete** on `shop-on-supabase` (**36/36**, tip `5996ac9e`). Cutover still waits on hosted migrations + explicit owner yes. Same checklist as [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md#wwwearthhittacom-production-cutover-deferred) (no secrets):

1. **Vault (pending owner confirmation in 1:1 with `@earthhitta supabase`):** update hosted secret **name** `earthhitta_site_url` (read by `earthhitta-ops-jobs` and `earthhitta-email-outbox` pg_cron) from `https://earthhitta.vercel.app` to `https://www.earthhitta.com`.
2. **Auth (done 2027-01-01):** Site URL `https://www.earthhitta.com`; Redirect URLs include `https://www.earthhitta.com/auth/callback**` (tight allow-list). When OAuth 2.1 Server is enabled, set OAuth Server **Authorization Path** to `/oauth/consent` (`https://www.earthhitta.com/oauth/consent`). Env **names** only — never values. See [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md#hosted-auth-url-configuration-standing-prod-requirement).
3. **Hosted Phase 3 migrations (pending owner + `@earthhitta supabase`):** hosted has **31** rows (includes out-of-band `20261224132042` for `customer_addresses` and v2.0.3 **4b** indexes). Reconcile `20261224132042` vs repo `20261224170000_customer_addresses.sql`, then apply remaining queued Phase 3 migrations through `20261225020000_rls_security_definer_hardening.sql` on `shop-on-supabase`.
4. **Vercel prod bake (done):** `NEXT_PUBLIC_SITE_URL=https://www.earthhitta.com` is already live on `main` (`f0c558ce`, [#84](https://github.com/raghavrallan/EARTHHITTA/pull/84)). Current prod deploy: `dpl_JAuHpzddhNV3LNbd4biPinwDhTih` (`v2.0.3`).
5. **Optional DNS:** GoDaddy `www` CNAME from `earthhitta.com.` → `f7a8aad3f118220a.vercel-dns-017.com.`.

## Order Expiry

Orders that remain `placed` with `payment_status` `unpaid` **or** `failed` for 30+ minutes automatically expire and their stock is restored exactly once. Paid orders are never expired. Within that same 30-minute age gate (strictly under 30 minutes, `expired_at` null), the owner may **Pay again** via `resumeOrderPayment` (reuses `razorpay_order_id` when present; never calls `place_order` / never changes stock). This is handled by `expire_stale_orders()` (failed path in `20261217100000_expire_failed_payment_orders.sql`; expired-mail enqueue in `20261224160000_expire_stale_orders_email.sql`), which:

- Selects only `status = 'placed'` and `payment_status in ('unpaid','failed')` with `expired_at is null` and `created_at` older than 30 minutes (row lock / WHERE re-check so a concurrent capture that already set `paid` cannot expire)
- Restores line quantities to `products.stock` once, appends per-line `stock_ledger` `expire` rows (`actor = cron`), then sets `status = 'expired'` and `expired_at`
- Best-effort enqueues `order:{id}:expired` / template `order_expired` into `email_outbox` for each newly expired row (duplicate runs enqueue at most once; enqueue errors are swallowed so stock restore + ledger always commit)
- Runs opportunistically during each checkout (before `place_order` completes)
- Runs via the existing pg_cron job every 15 minutes in production (`20261210050000_schedule_ops_crons.sql`)—no new schedule
- Is idempotent and safe to run frequently (`expired_at` prevents a second stock restore)

`payment.failed` and `markPaymentFailed` only flip `payment_status` to `failed`; stock release is owned by expiry after the age gate. A capture that lands while the order is still `placed` and under 30 minutes (including failed → paid) remains valid and still enqueues shipment.

**Production expiry:**

The pg_cron job `earthhitta-expire-stale-orders` calls `expire_stale_orders()` directly in SQL every 15 minutes. No HTTP call is needed for expiry. See `docs/DEPLOYMENT_GUIDE.md` for monitoring queries.

**Local development:**

The function runs opportunistically during checkout. Manual invocation via RPC is not needed in local dev.

If a customer attempts to pay for an expired order, the Razorpay webhook will reject the payment and log it for manual refund. If expiry (or cancel) wins the race between the webhook’s fetch and its `placed`-only capture update, the handler re-reads the order, logs REFUND REQUIRED, and returns 400—never a silent `{ ok: true }`. Webhook 500 responses return a plain error body (no Postgres `details` / `error.message`); details are logged server-side only.

## Security Configuration

### Leaked Password Protection (Skipped on current plan)

Leaked password protection (HaveIBeenPwned) is a **Supabase Pro** Auth feature. **Owner decision (2026-12-16):** skip it on the current plan. Recorded in [audit/ISSUES_AND_RESOLUTIONS.md](audit/ISSUES_AND_RESOLUTIONS.md). Do not treat it as a required dashboard action for this project until the plan includes it.

If the project later moves to a plan that includes the feature, enable it under Supabase Dashboard → Authentication → Policies and prefer **block** over warn.

### RLS Auto-Enable Function

If `rls_auto_enable()` function exists in the hosted database (created outside migrations), it should be captured into version control. Run this in a SQL console:

```sql
SELECT pg_get_functiondef(oid) 
FROM pg_proc 
WHERE proname = 'rls_auto_enable';
```

If found, save the output to a new migration file. If not found, this step can be skipped.
