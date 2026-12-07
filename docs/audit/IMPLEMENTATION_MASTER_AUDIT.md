# Implementation master audit

Updated 6 Dec 2026, after the local database and the browser pass.

## Inspected

The repository was the flagship home with a cookie bag and a JSON newsletter file. Stitch project `14477927101625137337` has the shop, product, collections, cart, account, story, ingredients, journal, and six admin screens. Login was not among them.

## Implemented

The routes in [PAGE_INVENTORY.md](../PAGE_INVENTORY.md). Data comes from local Supabase. The catalog seed is the shop’s formulations. Orders, reviews, and newsletter addresses are created by use.

## Files

- `supabase/config.jsonc`, `supabase/migrations/20261206180000_earthhitta.sql`, `supabase/seed.sql`
- `proxy.ts`, `lib/supabase`, `lib/queries`, `app/actions.ts`, and the route files under `app/`
- `docs/` for the inventory, schema, and this audit
- Removed `lib/storefront.ts`, `lib/cart.ts`, and `lib/newsletter.ts`

## Migrations

`20261206180000_earthhitta.sql` applied. Seed applied.

## Tested

See [TESTING_AUDIT.md](TESTING_AUDIT.md). `pnpm test:db`, `tsc`, and `lint` passed. The browser walked home, login, bag, checkout, and the desk.

## Still open

- No payment provider. Checkout records a `placed` order and moves stock. `/admin/settings` can edit shipping and tax basis points, and it does not write `currency`.
- Register, password reset through the mail catcher, and the formulation, journal, SEO, and customer forms were not clicked in that pass. The order and role rules they rely on were tested in SQL.
- The admin desk uses the shop type and color: a rail, a top bar, and tables. Sample figures from the Stitch artboards are not shown.
- Hosted Supabase and production email are not configured. See [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md).

## Next

Connect a payment provider if the shop should take money, and turn on email confirmation before a public URL.
