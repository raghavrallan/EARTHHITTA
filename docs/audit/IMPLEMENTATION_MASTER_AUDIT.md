# Implementation master audit

Updated 23 Dec 2026 against `shop-on-supabase` after Phase 1, Phase 2 5/5, release workflow v1, and Phase 3 spec.

## Inspected

Next.js App Router storefront + admin desk on Supabase Auth/Postgres. Stitch project `14477927101625137337` remains the design reference for shop, product, collections, cart, account, story, ingredients, journal, and admin screens.

## Implemented

Routes in [PAGE_INVENTORY.md](../PAGE_INVENTORY.md). Data from Supabase. Catalog seed is the shop’s formulations. Orders, reviews, newsletter, Shiprocket queue, and Razorpay webhook paths are in code.

Phase 1 desk PRs (#30, #32, #23, #24, #25) and data #29 are on `shop-on-supabase`. Phase 2 **5/5** on `shop-on-supabase`: PR1 (#56), PR2 (#61), PR3 (#59), PR4 (#58 — `/admin/orders/[id]` pack slip + print), PR5 (#62). Also on the branch: `/story` Stitch layout (#19), release workflow v1 (#68), Phase 3 spec (#70).

## Files

- `supabase/migrations/**` (through journal `author` / collection `headline`), `supabase/seed.sql`, `supabase/config.jsonc`
- `proxy.ts`, `lib/supabase`, `lib/queries`, `lib/desk-helpers`, `app/**` (including `app/admin/orders/[id]` and `app/admin/orders/detail.ts`)
- `docs/` for inventory, schema, phases, and this audit

## Migrations

Local stack applies every file under `supabase/migrations/`. Hosted apply is owner/devops (`npx supabase db push` or `npx supabase db push --include-all` when pending versions are out of order)—see [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md).

## Tested

See [TESTING_AUDIT.md](TESTING_AUDIT.md) and [TESTING_STRATEGY.md](../TESTING_STRATEGY.md). CI runs lint, typecheck, build, feature tests, migration checks, and `pnpm test:db` against the local stack.

## Still open

- Hosted Vercel missing `SUPABASE_SERVICE_ROLE_KEY` (env **name** only in docs)—blocks hosted payment/ops. See [BUGS.md](../BUGS.md).
- Razorpay / Shiprocket secrets may be unset until those accounts are wired ([OPERATIONS.md](../OPERATIONS.md)).
- Later ADMIN_ROADMAP items (filter retention, phone layout, jobs retry, Asia/Kolkata window, etc.) and Phase 3 waves ([phases/phase-3.md](../phases/phase-3.md)).
- Hosted Auth Site URL / redirect URLs and email confirmation behavior as noted in BUGS / SUPABASE_CONFIGURATION.

## Next

Set the hosted service-role key before payment testing; execute Phase 3 per the approved wave plan; keep docs in the same change as behavior ([keep-docs-current](../../.cursor/rules/keep-docs-current.mdc)).
