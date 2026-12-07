# Supabase configuration

The shop database is the hosted project `yagjnglohlhdazcabxvv`. `.env.local` holds the project URL, the server-only secret key, and the direct Postgres URL. That file is gitignored.

The publishable key (`sb_publishable_...`) still belongs in the browser variable below. Copy it from the project's Connect dialog or Settings → API Keys. Until that value is set, server code uses the secret key, and a signed-in request still sends the person's session so row level security applies. Do not put the secret key in the variable below.

```
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

Restart `pnpm dev` after changing that value.

## Hosted project

Migrations `20261206180000_earthhitta.sql`, `20261207233000_operations.sql`, and `20261208013000_place_order_phone.sql` are applied, along with `supabase/seed.sql`. The catalog has the six formulations. `store_settings` is present. `desk@earthhitta.test` exists with role `admin`.

Hosted email confirmation is on. The desk account was confirmed by the admin script, so it can sign in. A person who registers through the site must confirm the email before the session is created.

`supabase/config.jsonc` applies to the local Docker stack only. On the hosted project, set Authentication → URL configuration to:

- Site URL: `http://localhost:3000`
- Redirect URLs: `http://localhost:3000/auth/callback` and `http://127.0.0.1:3000/auth/callback`

## Local stack

`npx supabase start` still runs a separate database on this machine. Its keys are not the hosted keys.

## Environment

```
NEXT_PUBLIC_SUPABASE_URL=https://yagjnglohlhdazcabxvv.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_DB_URL=
LOCAL_ADMIN_EMAIL=desk@earthhitta.test
LOCAL_ADMIN_PASSWORD=
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
SHIPROCKET_EMAIL=
SHIPROCKET_PASSWORD=
SHIPROCKET_PICKUP_LOCATION=
JOBS_SECRET=
```

The Razorpay, Shiprocket, and jobs values are explained in [OPERATIONS.md](OPERATIONS.md). Leave them empty until those accounts exist.

`NEXT_PUBLIC_SUPABASE_ANON_KEY` is the publishable key. `SUPABASE_SERVICE_ROLE_KEY` is the secret key. The browser bundle must not contain the secret. `lib/env.ts` and `proxy.ts` read the publishable key when it is set, and the secret key on the server when it is not. `scripts/create-admin.mjs`, `scripts/create-superadmin.mjs`, and `tests/commerce.mjs` read the secret key on purpose. `SUPABASE_DB_URL` is only for applying migrations.

`scripts/create-superadmin.mjs` has been run. `SUPERADMIN_EMAIL` is a second `admin` user. The phone migration does not rewrite the two placed orders from 2026-12-07: Mindful Herbal Tea for that account (₹40) and Kumkumadi Face Oil for the desk account (₹76). Their phones stay null and both stay unpaid. Re-running the script does not add another order when that user already has one. The script now passes a phone because `place_order` requires one. `20261208040000_catalog_inr.sql` sets `store_settings.currency` to `INR` and replaces the banner’s `$75` with `₹75`. The price integers are unchanged.

## First admin

```powershell
node scripts/create-admin.mjs
```

The script creates `LOCAL_ADMIN_EMAIL` if needed and sets `profiles.role` to `admin`. A person who registers through the site is always a customer. That script has already been run against the hosted project.

## Mail

Hosted mail is Supabase's own mailer. Password reset and signup confirmation go to the person's inbox. The local mail catcher at http://127.0.0.1:54324 only sees mail from `npx supabase start`.

## Studio

https://supabase.com/dashboard/project/yagjnglohlhdazcabxvv

## Local reset

```powershell
npx supabase db reset
```

This resets the Docker database only. It does not touch the hosted project.
