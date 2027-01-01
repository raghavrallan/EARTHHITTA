# Supabase configuration

The shop database is the hosted project `yagjnglohlhdazcabxvv`. `.env.local` holds the project URL, the server-only secret key, and the direct Postgres URL. That file is gitignored.

The publishable key (`sb_publishable_...`) belongs in the browser variable below. Copy it from the project's Connect dialog or Settings → API Keys. `lib/env.ts` and `proxy.ts` require `NEXT_PUBLIC_SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and never fall back to the secret key. Do not put the secret key in the variable below.

```
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

Restart `pnpm dev` after changing that value.

## Hosted project

The hosted project (`yagjnglohlhdazcabxvv`) currently has **28** `schema_migrations` rows: the **27** migrations on `main` plus out-of-band `20261224132042` (`customer_addresses` applied during Phase 3 3C.1 verification; additive; 0 health lints; no prod impact). That hosted version differs from repo `20261224170000_customer_addresses.sql` and must be reconciled with owner approval + `@earthhitta supabase` at Phase 3 cutover. Other Phase 3 migrations on `shop-on-supabase` through `20261225020000_rls_security_definer_hardening.sql` (**15** pending files, including Wave 3D `inquiries`, Wave 3E `stock_ledger` + `discount_codes`, Wave 3F `customer_notes`, and Wave 3G RLS/`SECURITY DEFINER` hardening) remain local/CI until that approval (full list in [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)). v2.0.3 item 4b adds `20270101120000_fk_covering_indexes.sql` (covering indexes on three FK columns only) — also local/CI until owner yes at release; do not `db push` from the item PR. The catalog has the six formulations. `store_settings` is present. `desk@earthhitta.test` exists with role `admin`.

Hosted email confirmation is on. The desk account was confirmed by the admin script, so it can sign in. A person who registers through the site must confirm the email before the session is created.

`supabase/config.jsonc` applies to the local Docker stack only. On the hosted project, Authentication → URL configuration for local work stays:

- Site URL: `http://localhost:3000`
- Redirect URLs: `http://localhost:3000/auth/callback` and `http://127.0.0.1:3000/auth/callback`

Production Auth Site URL / redirect URLs → `https://www.earthhitta.com` remain **pending** owner confirmation in 1:1 chat with `@earthhitta supabase` (see [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md#wwwearthhittacom-production-cutover-deferred)). When OAuth 2.1 Server is enabled at cutover, set OAuth Server **Authorization Path** to `/oauth/consent` (`https://www.earthhitta.com/oauth/consent`); storefront route is `app/oauth/consent` (Phase **3G.5**). Env **names** only — never values.

## Local stack

`npx supabase start` still runs a separate database on this machine. Its keys are not the hosted keys. `pnpm test:db` and the CI `test-db` job use that stack. CI reads the URL and keys from `supabase status` and does not use the hosted project. A variable already set in the environment wins over `.env.local`.

## Environment

```
NEXT_PUBLIC_SUPABASE_URL=https://yagjnglohlhdazcabxvv.supabase.co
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

`NEXT_PUBLIC_SITE_URL` is optional. When unset, production SEO uses `https://earthhitta.vercel.app` and preview deployments use `VERCEL_URL`. It is also used when building absolute newsletter unsubscribe URLs.

The Razorpay, Shiprocket, jobs, and transactional email values are explained in [OPERATIONS.md](OPERATIONS.md). Leave them empty until those accounts exist. Email env **names** only: `EMAIL_PROVIDER` (default `resend`), `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_DRY_RUN` (dry-run when the API key is blank, when `EMAIL_DRY_RUN` is `true`, or on Vercel preview unless `EMAIL_DRY_RUN` is `false`). Newsletter unsubscribe HMAC env **name**: `NEWSLETTER_UNSUBSCRIBE_SECRET` (never put a value in docs).

`NEXT_PUBLIC_SUPABASE_ANON_KEY` is the publishable key (or set `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` instead). `SUPABASE_SERVICE_ROLE_KEY` is the secret key. The browser bundle must not contain the secret. `lib/env.ts` and `proxy.ts` read only the anon/publishable public key; missing URL or both public keys fails closed. `createServiceClient()` and scripts/tests that need elevated access read `SUPABASE_SERVICE_ROLE_KEY` on purpose (`scripts/create-admin.mjs`, `scripts/create-superadmin.mjs`, `tests/commerce.mjs`). `SUPABASE_DB_URL` is only for applying migrations.

The two placed orders from 2026-12-07 stay as they are: Mindful Herbal Tea (₹40) and Kumkumadi Face Oil (₹76). Their phones stay null and both stay unpaid. `20261208040000_catalog_inr.sql` sets `store_settings.currency` to `INR` and replaces the banner’s `$75` with `₹75`. The price integers are unchanged. Admin email and password are not stored in `.env.local`.

## First admin

```powershell
node scripts/create-admin.mjs you@example.com "a long password" "Your Name"
```

The script creates that account if needed and sets `profiles.role` to `admin`. `scripts/create-superadmin.mjs` does the same thing. There is no separate superadmin role, and the script does not place an order. A person who registers through the site is always a customer. Pass the email and password on the command. Do not put them in `.env.local`.

## Mail

Hosted mail for Auth (password reset and signup confirmation) is currently Supabase’s **built-in mailer**. That mailer only delivers to team/project member addresses and is rate-limited to a few emails per hour, so real customers will **not** reliably receive confirmation or recovery emails until custom SMTP is set. The local mail catcher at http://127.0.0.1:54324 only sees mail from `npx supabase start`.

**Custom SMTP for Auth (pending / not yet configured):** plan is Resend via `smtp.resend.com` with the `earthhitta.com` sending domain verified (SPF/DKIM DNS records), a raised Auth email rate limit in the hosted Dashboard, and Vercel env **names** `RESEND_API_KEY` and `EMAIL_FROM` (same names already used by transactional `lib/email` Resend sends — never put values in docs). Until that lands, treat Auth mail delivery outside the team as unreliable.

### Auth email templates (Confirm signup / Reset password)

Branded HTML lives in the repo and matches the Earthhitta apothecary look used by transactional mail in `lib/email/templates.ts` (parchment canvas `#f7f3eb`, card `#fffdf8`, hairline `#e6ddd0`, Georgia serif, forest-green CTA `#1e3423`). Confirm signup and Reset password share the same layout and styles; only the heading, body copy, and button label differ. CTA anchors use `target="_blank"` and `rel="noopener noreferrer"`.

| Template | File | Local subject (`supabase/config.jsonc`) | Go variable |
| --- | --- | --- | --- |
| Confirm signup | `supabase/templates/confirmation.html` | Confirm your Earthhitta account | `{{ .ConfirmationURL }}` |
| Reset password | `supabase/templates/recovery.html` | Reset your Earthhitta password | `{{ .ConfirmationURL }}` |

Local Docker: `auth.email.template.confirmation` and `auth.email.template.recovery` in `supabase/config.jsonc` point at those `content_path` files (paths relative to the project root, same pattern as the CLI docs). Restart the local stack (`npx supabase stop` then `npx supabase start`) after editing templates or subjects so Auth picks them up. Preview local Auth mail in Mailpit at http://127.0.0.1:54324.

Hosted project (`yagjnglohlhdazcabxvv`): Dashboard → Authentication → Email Templates — paste the same HTML into **Confirm signup** and **Reset password**, and set the subjects above. Alternatively sync via the Supabase CLI when the owner + `@earthhitta supabase` approve (for example `supabase config push` after link) — **do not** push or overwrite hosted Auth templates without that approval. Do not invent template variables; use only `{{ .ConfirmationURL }}`. No secrets, API keys, or external image URLs in the HTML.

Transactional shop mail (order confirmation, payment failed, expiry, shipment, cancel, return) uses the `email_outbox` table and `lib/email/` (Phase 3B.1–3B.5 shipped). Configure env **names** `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_DRY_RUN`, and `CRON_SECRET` on the app host — never put values in this doc. Dry-run performs no HTTP and never logs recipients or bodies (active when the API key is blank, `EMAIL_DRY_RUN` is `true`, or `VERCEL_ENV` is `preview` unless `EMAIL_DRY_RUN` is `false`). pg_cron job `earthhitta-email-outbox` posts `/api/ops/email` each minute using vault secret **names** `earthhitta_site_url` and `earthhitta_cron_secret` (must match `CRON_SECRET`). Hooks: Razorpay webhook + `expire_stale_orders` + `bookShipment` + cancel/return desk actions; admin outbox at `/admin/email`. Wave 3A–3G migrations stay local/CI (except hosted out-of-band `20261224132042` for addresses) until the owner + `@earthhitta supabase` approve hosted apply / reconcile — **15** pending files through `20261225020000_rls_security_definer_hardening.sql`. See [OPERATIONS.md](OPERATIONS.md).

## Studio

https://supabase.com/dashboard/project/yagjnglohlhdazcabxvv

## Storage bucket

Migration `20261216193240_product_images_bucket.sql` inserts bucket `product-images` into `storage.buckets` (public, 5 MB `file_size_limit`, MIME allow-list `image/jpeg` / `image/png` / `image/webp` / `image/avif`) and adds RLS on `storage.objects`: open SELECT plus `insert` / `update` / `delete` only when `is_admin()`. Follow-up `20261216193245_product_images_drop_list_select.sql` drops the open SELECT so anon cannot list keys via the Storage API; `20261216193400_product_images_admin_select.sql` restores admin-only SELECT (`is_admin()`) so desk update/delete work under RLS. Shoppers still load objects via public URLs (`/storage/v1/object/public/...`). Filenames match hosted `schema_migrations`. Journal and formulation uploads share the bucket. The bucket is **not** declared in `supabase/config.jsonc`. Env names already used for clients: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (no new secret names). Public object URLs look like `{NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/product-images/...` and must stay HTTPS for `validateImageUrl` and `next/image`.

Apply this migration on hosted the same way as other migrations (owner / supabase bot). Do not put key values in docs.

## Local reset

```powershell
npx supabase db reset
```

This resets the Docker database only. It does not touch the hosted project.
