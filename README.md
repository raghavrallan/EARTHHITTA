# Earthhitta

[![CI](https://github.com/raghavrallan/EARTHHITTA/actions/workflows/ci.yml/badge.svg)](https://github.com/raghavrallan/EARTHHITTA/actions/workflows/ci.yml)

Botanical apothecary. Next.js App Router, TypeScript, and Supabase.

The shop design comes from the Stitch project Earthhitta Botanical Wellness Storefront. Catalog, orders, and accounts are Postgres rows. Setup, schema, and the audit live in [docs/README.md](docs/README.md).

```powershell
npx supabase start
node scripts/create-admin.mjs you@example.com "a long password" "Your Name"
pnpm dev
```

`.env.local` points at the hosted project. Put the publishable key in `NEXT_PUBLIC_SUPABASE_ANON_KEY`. The secret key stays out of the browser. Account email and password are arguments to the admin script, not entries in that file.

`pnpm test:db` checks stock, shipping, and row access against the local database.
