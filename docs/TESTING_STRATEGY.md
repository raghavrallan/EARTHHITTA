# Testing Strategy

This document describes the testing approach for Earthhitta.

---

## Test Levels

### 1. Feature Tests (`pnpm test:features`)

**Location**: `tests/features/*.test.ts`  
**Runner**: Node.js built-in test runner with TypeScript support  
**Purpose**: Unit and integration tests for validation logic, money formatting, navigation, and business rules

**Coverage**:
- Validation schemas (zod)
- Money conversion (rupees ↔ paise)
- Navigation helpers (safe redirects)
- Product form validation
- Settings validation
- Bag quantity logic
- Weight validation
- Admin desk helpers (including Wave 3A: `orderStatusParam`/`expired`, `isPaidRevenueOrder` + `returned_at`, ops Retry/Run now, refund notes, `mark_order_returned`, admin `error.tsx`, ops diagnostics strip — see `docs/features/FEATURE_MAP.md`)
- Wave 3B transactional email (outbox enqueue/send/runner, Resend dry-run, templates, payment/expiry/ship/cancel/return hooks, `/admin/email` resend — see `docs/features/FEATURE_MAP.md`)
- Wave 3C customer self-serve (addresses, checkout picker, wishlist, return requests, pay-again — see `docs/features/FEATURE_MAP.md`)
- Wave 3D discovery & engagement (`shop-facets`, verified-buyer `reviews`, `ritual-companions`, `newsletter-admin`, `inquiries` — see `docs/features/FEATURE_MAP.md`)
- v2.0.3 speed / auth surfaces (see `docs/features/FEATURE_MAP.md` for status): `tests/features/vercel-region.test.ts`, `tests/features/auth-request-dedupe.test.ts`, `tests/features/public-catalog-cache.test.ts`, `tests/features/material-symbols-nonblocking.test.ts`, `tests/features/auth-password-reset-pages.test.ts`

**Verification**: `tests/check-feature-map.mjs` ensures all features in `docs/features/FEATURE_MAP.md` have:
- Code paths listed
- Tests that cover the feature
- Assertions that verify behavior

**CI**: Runs on every PR and push

---

### 2. Database Tests (`pnpm test:db`)

**Location**: `tests/commerce.mjs`  
**Purpose**: End-to-end tests against the local Supabase stack

**Coverage**:
- Order placement flow (cart → quote → order)
- Stock deduction
- Shipping and tax calculation
- Minimum order value enforcement
- Idempotency (duplicate prevention)
- Order expiry (30-minute timeout)
- Rate limiting (5 orders per 10 minutes)
- RLS: a customer cannot insert, update, or delete a product; an admin can
- RLS: anon can read `product_images` and active `product_variants` for published products and cannot write them; an admin can write them and can read unpublished / inactive rows
- Seeded Kumkumadi `ritual_steps` and `results_panel` are readable anonymously
- Phase 3 negative RLS / RPC denials (anon, signed-in non-admin, cross-tenant) for `email_outbox`, `order_refund_notes`, `customer_addresses`, `wishlist_items`, `return_requests`, `stock_ledger`, `discount_codes`, `discount_redemptions`, `inquiries`, `customer_notes`, `mark_order_returned`, and related Phase 3 `SECURITY DEFINER` RPCs — **owned by the test monitor** stacked on the 3G.2 audit PR; expected matrix lives in `docs/SECURITY.md` and `lib/rls-audit.ts`
- Postgres catalog audit (every `public` table `relrowsecurity = true`; every `SECURITY DEFINER` has pinned `search_path` in `proconfig` and `PUBLIC` lacks `EXECUTE`) — same test-monitor ownership; expectations in `lib/rls-audit.ts` `CATALOG_AUDIT_EXPECTATIONS`

**Environment**: Local Supabase only. `pnpm test:db` reads `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and (in CI) `DB_URL`. A variable already set in the environment wins over `.env.local`, so a hosted project file cannot replace the local stack.

**CI**:
- Required for merge
- `supabase/setup-cli@v1` at `v4.0.0-next.100`, then shared `.github/scripts/supabase-start-ci.sh` (`supabase start -x mailpit`, bind-only retry on flaky `0.0.0.0:54324` — see [#178](https://github.com/raghavrallan/EARTHHITTA/pull/178) / [#181](https://github.com/raghavrallan/EARTHHITTA/pull/181))
- URL, keys, and `DB_URL` come from `supabase status -o env` on that local stack and are written to `$GITHUB_ENV`. Hosted project keys are not used.

---

### 3. Migration Tests (CI only)

**Purpose**: Verify all migrations apply cleanly from scratch on the real local Supabase stack

**Coverage**:
- Every file in `supabase/migrations/` (**42** files on `shop-on-supabase`: **27** `main` + **15** Phase 3 through `20261225020000_rls_security_definer_hardening.sql` — including Wave 3A `order_refund_notes` + `mark_order_returned`, Wave 3B `email_outbox` + `email_outbox_cron` + `expire_stale_orders_email`, Wave 3C `customer_addresses` + `wishlist_items` + `return_requests`, Wave 3D `verified_buyer_reviews` + `newsletter_unsubscribe` + `inquiries`, Wave 3E `stock_ledger` + `discount_codes`, Wave 3F `customer_notes`, and Wave 3G RLS/`SECURITY DEFINER` hardening)
- Schema, functions, RLS, and grants
- `pg_cron` / `pg_net` jobs from `20261210050000_schedule_ops_crons.sql` and `20261224150000_email_outbox_cron.sql`

**Environment**: `supabase/setup-cli@v1` pinned to `v4.0.0-next.100`. The job starts via the same `.github/scripts/supabase-start-ci.sh` as Database Tests (`-x mailpit`, bind-only retry), then runs `supabase db reset` so the same files apply again to an empty database. `psql` uses `ON_ERROR_STOP=1`. The script is `set -euo pipefail` and does not hide a failed command.

**Verification**: After start and again after reset, `public.place_order` exists exactly once (9 arguments: address, phone, idempotency key, optional `p_discount_code`), and the migrations CI job asserts `cron.job` contains `earthhitta-email-outbox`, `earthhitta-expire-stale-orders`, and `earthhitta-ops-jobs`. `earthhitta-email-outbox` is created by `20261224150000_email_outbox_cron.sql` and is also asserted in `pnpm test:db` (`tests/commerce.mjs`).

**CI**: Runs on every PR and push, **required for merge**

---

### 4. Type Checking

**Command**: `npx next typegen` then `npx tsc --noEmit`  
**Purpose**: TypeScript check, including Next.js route helpers

**Coverage**: All `.ts` and `.tsx` files. `app/layout.tsx` types its props as `LayoutProps<"/">`. That helper is generated by `next typegen` (also by `next dev` and `next build`). `next-env.d.ts` is gitignored, so CI generates it before `tsc`. Next.js 16 documents this as `next typegen && tsc --noEmit`.

**CI**: Runs on every PR and push, **required for merge**

---

### 5. Lint

**Command**: `pnpm lint`  
**Purpose**: ESLint checks for code quality and Next.js best practices, plus `scripts/check-use-cache-public-client.mjs` (every `"use cache"` file that talks to Supabase must use `createPublicClient` and must not import the cookie session client — file-level guard)

**CI**: Runs on every PR and push, **required for merge**

---

### 6. Build

**Command**: `pnpm build`  
**Purpose**: Next.js production build verification

**Environment**: Uses dummy Supabase credentials (local defaults) so build doesn't require production secrets

**CI**: Runs on every PR and push, **required for merge**

---

## CI Pipeline

**Workflow**: `.github/workflows/ci.yml`

**Triggers**:
- Pull requests into any base branch (including stacked test PRs into `dev/**`, `data/*`, `tests/*`, and other integration bases)
- Pushes to `main`, `shop-on-supabase`, and `release/**` (see `.github/workflows/ci.yml`)

Feature PRs that skip Vercel preview (via `scripts/vercel-ignore.sh`) still gate on this **7/7** GitHub Actions suite.

**Concurrency**: Cancel in-progress runs on new pushes to same ref

**Jobs** (all parallel except status-check):

| Job | Purpose | Required | Blocking |
|-----|---------|----------|----------|
| `lint` | ESLint | ✅ | Yes |
| `typecheck` | TypeScript | ✅ | Yes |
| `build` | Next.js build | ✅ | Yes |
| `test-features` | Feature tests | ✅ | Yes |
| `migrations` | Migration tests | ✅ | Yes |
| `test-db` | Database tests | ✅ | Yes |
| `status-check` | Aggregate status | ✅ | Yes |

**Cache**: pnpm store cached by `actions/setup-node`

**Node version**: 22 (from package.json `packageManager`)

---

## Running Tests Locally

### Prerequisites

```bash
# Install dependencies
pnpm install

# Local Supabase (for test:db)
supabase start
```

### Run All Tests

```bash
# Feature tests (no Supabase needed)
pnpm test:features

# Database tests (requires Supabase)
pnpm test:db

# Type check (route helpers, then tsc)
npx next typegen
npx tsc --noEmit

# Lint
pnpm lint

# Build
pnpm build
```

### Run Specific Feature Test

```bash
node --test tests/features/validation.test.ts
```

---

## Test Data

**Feature tests**: Use hardcoded test fixtures (no database)

**Database tests**:
- Create test users, place orders, and write one unpublished product as an admin
- Delete those rows before exit
- Local Supabase resets on `supabase stop`

**Migrations**: Fresh database each run

---

## Continuous Integration

**Status**: Lint, typecheck, build, feature tests, migrations, and database tests are required. `status-check` fails unless every one of those jobs succeeds.

**Badge**: See README.md for CI status

**Actions URL**: https://github.com/raghavrallan/EARTHHITTA/actions

---

## Future Improvements

- [ ] E2E tests with Playwright (checkout flow, admin desk)
- [ ] Visual regression tests
- [ ] Performance budgets
- [x] Database tests are a required CI job
- [ ] Coverage reporting
