# Earthhitta

Botanical apothecary. Next.js App Router, TypeScript, and Supabase.

The shop design comes from the Stitch project Earthhitta Botanical Wellness Storefront. Catalog, orders, and accounts are Postgres rows. Setup, schema, and the audit live in [docs/README.md](docs/README.md).

```powershell
npx supabase start
node scripts/create-admin.mjs
pnpm dev
```

`.env.local` points at the hosted project. Put the publishable key in `NEXT_PUBLIC_SUPABASE_ANON_KEY`. The secret key stays out of the browser. The desk account email and password are `LOCAL_ADMIN_EMAIL` and `LOCAL_ADMIN_PASSWORD` in that file.

`pnpm test:db` checks stock, shipping, and row access against the local database.
