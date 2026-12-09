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

**Verification**: `tests/check-feature-map.mjs` ensures all features in `docs/features/FEATURE_MAP.md` have:
- Code paths listed
- Tests that cover the feature
- Assertions that verify behavior

**CI**: Runs on every PR and push

---

### 2. Database Tests (`pnpm test:db`)

**Location**: `tests/commerce.mjs`  
**Purpose**: End-to-end tests against live Supabase (local or hosted)

**Coverage**:
- Order placement flow (cart → quote → order)
- Stock deduction
- Shipping and tax calculation
- Minimum order value enforcement
- Idempotency (duplicate prevention)
- Order expiry (30-minute timeout)
- Rate limiting (5 orders per 10 minutes)
- RLS policies (customer vs admin access)
- Role management (cannot remove last admin)

**Environment**: Requires Supabase credentials in `.env.local` or environment variables

**CI**: 
- Runs with Supabase CLI local stack
- **Currently non-blocking** (`continue-on-error: true`)
- Uses local Supabase keys from `supabase status`

---

### 3. Migration Tests (CI only)

**Purpose**: Verify all migrations apply cleanly from scratch

**Coverage**:
- All 13 migrations in `supabase/migrations/`
- Schema creation
- Function definitions
- RLS policies
- Grants and permissions

**Environment**: Postgres 16 container with minimal Supabase stubs (roles, auth.uid(), auth schema)

**Verification**: Checks that `place_order` function exists after all migrations

**CI**: Runs on every PR and push, **required for merge**

---

### 4. Type Checking

**Command**: `npx tsc --noEmit`  
**Purpose**: TypeScript compilation check without output

**Coverage**: All `.ts` and `.tsx` files

**CI**: Runs on every PR and push, **required for merge**

---

### 5. Lint

**Command**: `pnpm lint`  
**Purpose**: ESLint checks for code quality and Next.js best practices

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
- Pull requests to `main` or `shop-on-supabase`
- Pushes to `shop-on-supabase`

**Concurrency**: Cancel in-progress runs on new pushes to same ref

**Jobs** (all parallel except status-check):

| Job | Purpose | Required | Blocking |
|-----|---------|----------|----------|
| `lint` | ESLint | ✅ | Yes |
| `typecheck` | TypeScript | ✅ | Yes |
| `build` | Next.js build | ✅ | Yes |
| `test-features` | Feature tests | ✅ | Yes |
| `migrations` | Migration tests | ✅ | Yes |
| `test-db` | Database tests | ❌ | No (non-blocking) |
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

# Type check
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
- Create test users and products
- Use transaction rollback or cleanup
- Local Supabase resets on `supabase stop`

**Migrations**: Fresh database each run

---

## Continuous Integration

**Status**: 
- ✅ Lint, typecheck, build, feature tests, migrations are **required**
- ⚠️ Database tests are **non-blocking** until stabilized

**Badge**: See README.md for CI status

**Actions URL**: https://github.com/raghavrallan/EARTHHITTA/actions

---

## Future Improvements

- [ ] E2E tests with Playwright (checkout flow, admin desk)
- [ ] Visual regression tests
- [ ] Performance budgets
- [ ] DB test stability → make blocking
- [ ] Coverage reporting
