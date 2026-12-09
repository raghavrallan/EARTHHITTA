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
| `JOBS_SECRET` | Authorization for ops jobs cron endpoint | Yes | Random secure string |
| `CRON_SECRET` | Authorization for order expiry cron endpoint | Yes | Random secure string |

**Security Note:** Never commit secret values to git. Never put service role keys in public client code.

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

## Order Expiry Strategy

Unpaid orders expire after 30 minutes and their stock is restored. This deployment uses **Vercel Cron** (not pg_cron):

### Implementation

A Vercel Cron job hits `POST /api/ops/expire-orders` every 15 minutes. The route:
- Validates `Authorization: Bearer $CRON_SECRET`
- Calls the `expire_stale_orders()` RPC with service role
- Returns count of expired orders

Configuration in `vercel.json`:
```json
{
  "crons": [
    {
      "path": "/api/ops/expire-orders",
      "schedule": "*/15 * * * *"
    }
  ]
}
```

**Why Vercel Cron over pg_cron:**
- Consistent with existing ops jobs pattern (`/api/ops/jobs`)
- No manual pg_cron schedule management needed
- Cron secrets managed in Vercel environment (not Postgres)
- Automatic retries and monitoring via Vercel dashboard

The function also runs opportunistically during each checkout, so manual expiry is rare.

## Operations Jobs

Shipping and tracking jobs run via Vercel Cron hitting `POST /api/ops/jobs` every minute. See `docs/OPERATIONS.md` for job details.

## Post-Deployment

1. **Create first admin:**
   ```bash
   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
     node scripts/create-admin.mjs admin@example.com "password" "Name"
   ```

2. **Verify catalog:** Check that the 6 formulations from `seed.sql` are visible

3. **Test checkout flow** (without real payment if Razorpay not configured)

4. **Monitor Cron Jobs:** Vercel Dashboard → Cron Jobs tab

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
