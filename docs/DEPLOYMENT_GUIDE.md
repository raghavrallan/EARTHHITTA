# Deployment Guide

Earthhitta is deployed on Vercel and uses hosted Supabase (project `yagjnglohlhdazcabxvv`).

## Prerequisites

Before deployment, ensure the hosted Supabase project has these migrations applied in order:

- `20261206180000_earthhitta.sql` — Base schema
- `20261207233000_operations.sql` — Jobs queue and operations
- `20261208013000_place_order_phone.sql` — Phone field
- `20261208040000_catalog_inr.sql` — INR currency
- `20261209120000_atomic_cart_increment.sql` — Cart atomic ops
- `20261209180000_checkout_hardening.sql` — Checkout hardening
- `20261209200000_idempotency_expiry_rate_limit.sql` — Expiry and rate limits
- `20261210000000_minimum_order_value.sql` — Minimum order
- `20261210010000_fix_overlapping_policies.sql` — RLS policy fixes
- `20261210020000_admin_security_fixes.sql` — Admin security
- `20261210030000_admin_audit_complete.sql` — Admin audit complete

Apply them with:
```bash
npx supabase db push
```

## Vercel Deployment

### Project Setup

1. Import the repository from GitHub
2. Set the **Production Branch** to `shop-on-supabase` (NOT `main`)
3. Framework preset: Next.js (auto-detected)
4. Build command: `pnpm build` (auto-detected)
5. Output directory: `.next` (auto-detected)

### Environment Variables

Configure these environment variables in Vercel for each environment (Production, Preview, Development):

#### Public Variables (NEXT_PUBLIC_*)

| Variable | Purpose | Required | Example |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | Yes | `https://yagjnglohlhdazcabxvv.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable/anon key (from project settings) | Yes | `eyJhbGc...` |

#### Server-Only Secrets

| Variable | Purpose | Required | Notes |
| --- | --- | --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key for server operations | Yes | Never expose to client |
| `RAZORPAY_KEY_ID` | Razorpay account key ID | Yes | Payment processing |
| `RAZORPAY_KEY_SECRET` | Razorpay account secret | Yes | Payment processing |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook signature verification | Yes | Webhook security |
| `SHIPROCKET_EMAIL` | Shiprocket API user email | Yes | Shipping integration |
| `SHIPROCKET_PASSWORD` | Shiprocket API user password | Yes | Shipping integration |
| `SHIPROCKET_PICKUP_LOCATION` | Pickup location name in Shiprocket account | Yes | Must match account |
| `JOBS_SECRET` | Authorization for ops jobs endpoint (backward compat) | Optional | For POST callers |
| `CRON_SECRET` | Authorization for all cron endpoints (jobs + expiry) | Yes | Random secure string |
| `SUPERADMIN_EMAIL` | First admin account email (scripts only, not runtime) | No | Used by create-superadmin.mjs |
| `SUPERADMIN_PASSWORD` | First admin account password (scripts only, not runtime) | No | Used by create-superadmin.mjs |

**Security Note:** Never commit secret values to git. Never put service role keys in public client code.

**Important:** `NEXT_PUBLIC_SUPABASE_ANON_KEY` must always be set on Vercel. While `lib/env.ts` and `proxy.ts` fall back to `SUPABASE_SERVICE_ROLE_KEY` when the anon key is missing (for local dev convenience), this fallback should never be relied upon in production. Always set the anon/publishable key explicitly.

### Supabase Configuration

In the Supabase dashboard for project `yagjnglohlhdazcabxvv`:

1. **Authentication → URL Configuration:**
   - Site URL: `https://your-domain.vercel.app` (your production URL)
   - Redirect URLs: Add `https://your-domain.vercel.app/auth/callback`

2. **Authentication → Email:**
   - Enable email confirmations
   - Configure SMTP settings

3. **Database → Extensions:**
   - Enable `pg_cron` extension (optional, see Order Expiry section)

### Remote Image Patterns

The app is configured to serve images from:
- `lh3.googleusercontent.com` — Stitch design images
- `yagjnglohlhdazcabxvv.supabase.co/storage/v1/object/public/**` — Supabase Storage

Additional hosts can be added in `next.config.ts` → `images.remotePatterns`.

## Order Expiry & Jobs Strategy

### Vercel Cron (Requires Pro Plan or Higher)

**⚠️ Vercel Hobby Plan Limitation:** Vercel Hobby crons run at most once per day. The jobs runner needs every-minute execution, and order expiry needs every 15 minutes. **Vercel Pro plan or higher is required** for this configuration.

Unpaid orders expire after 30 minutes and their stock is restored. Shipping/tracking jobs process every minute.

#### Cron Endpoints

Both routes accept `GET` or `POST` with `Authorization: Bearer $CRON_SECRET`:

- `GET/POST /api/ops/expire-orders` — Calls `expire_stale_orders()` RPC
- `GET/POST /api/ops/jobs` — Processes shipping and tracking jobs

The jobs route also accepts `Bearer $JOBS_SECRET` for backward compatibility with the existing `scripts/run-jobs.mjs`.

Configuration in `vercel.json`:
```json
{
  "crons": [
    {
      "path": "/api/ops/expire-orders",
      "schedule": "*/15 * * * *"
    },
    {
      "path": "/api/ops/jobs",
      "schedule": "* * * * *"
    }
  ]
}
```

**Why Vercel Cron over pg_cron:**
- Consistent pattern for both operations
- Cron secrets managed in Vercel environment (not exposed in Postgres)
- Automatic retries and monitoring via Vercel dashboard
- API secrets (Razorpay, Shiprocket) already live in Next.js runtime

### pg_cron Alternative (Hobby Plan Compatible)

If Vercel Pro is not available, use **pg_cron + pg_net** to call the endpoints from Postgres:

1. **Enable extensions** in Supabase Dashboard → Database → Extensions:
   - `pg_cron`
   - `pg_net`

2. **Schedule jobs** (run once in SQL Editor):
   ```sql
   -- Order expiry every 15 minutes
   select cron.schedule(
     'expire-stale-orders',
     '*/15 * * * *',
     $$select net.http_post(
       url := 'https://your-domain.vercel.app/api/ops/expire-orders',
       headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET')
     );$$
   );

   -- Ops jobs every minute
   select cron.schedule(
     'ops-jobs',
     '* * * * *',
     $$select net.http_post(
       url := 'https://your-domain.vercel.app/api/ops/jobs',
       headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET')
     );$$
   );
   ```

3. **Store secret securely:** Replace `YOUR_CRON_SECRET` with the actual value, or store it in a Postgres table with restricted access.

**Trade-offs:**
- ✅ Works on Vercel Hobby
- ⚠️ Manual pg_cron schedule management
- ⚠️ Cron secret lives in Postgres (use Vault if sensitive)
- ⚠️ No built-in monitoring (check `cron.job_run_details` manually)

The `expire_stale_orders()` function also runs opportunistically during each checkout, so automated expiry is a safety net.

## Operations Jobs

Shipping and tracking jobs run via Vercel Cron hitting `POST /api/ops/jobs` every minute. See `docs/OPERATIONS.md` for job details.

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
