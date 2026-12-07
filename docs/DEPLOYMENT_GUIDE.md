# Deployment

This repository runs against local Supabase. A public deploy needs a hosted Supabase project and a host for the Next.js app.

## Before pointing the app at a hosted project

1. Create the project and run `npx supabase link` and `npx supabase db push`. Do not paste the service-role key into the client.
2. Set `auth.site_url` and the redirect allow-list to the real origin, including `/auth/callback`.
3. Turn email confirmations on and configure SMTP. The local mail catcher does not exist in production.
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the host’s environment. Keep `SUPABASE_SERVICE_ROLE_KEY` off the Next.js runtime. Use it only from a one-off admin script.
5. Create the first admin with the service role, then stop using that key from laptops that do not need it.
6. Decide whether `supabase/seed.sql` should run. It is the real catalog. It is not demo orders. On a store that already has orders, do not replay the seed blindly.

## What will still be missing

Checkout records an unpaid order and collects a phone. Prices are rupees. It opens Razorpay only when `store_settings.currency` is INR and the Razorpay key id and secret are set. The keys are not set, so no card is charged. See `docs/OPERATIONS.md`.

Photographs are the Stitch image URLs on `lh3.googleusercontent.com`. `next.config.ts` allows that host. A catalog image on another host will not render until the host is added.
