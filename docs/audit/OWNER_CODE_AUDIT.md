# Owner Working Copy - Checkout Audit
## Date: December 9, 2026
## Base: owner's local working copy (67 files changed from shop-on-supabase)

---

## Analysis of Previous Fixes vs Current Code

### BUG-001: Race Condition in addToCart - **STILL APPLIES** ✅ PORT

**Current Code** (`app/actions.ts:30-66`):
```typescript
const { data: existing } = await supabase
  .from("cart_items")
  .select("id, quantity")
  .eq("cart_id", cartId)
  .eq("product_id", parsed.data.productId)
  .maybeSingle();

const nextQuantity = nextLineQuantity(existing?.quantity ?? 0, parsed.data.quantity);
if (nextQuantity === null) {
  return { ok: false, error: "A bag holds at most 10 of one formulation." };
}

const write = existing
  ? await supabase.from("cart_items").update({ quantity: nextQuantity }).eq("id", existing.id)
  : await supabase.from("cart_items").insert({...});
```

**Problem**: Read-modify-write race condition remains. The owner moved the calculation to `nextLineQuantity()` helper (validation.ts:61-67), but this doesn't fix the race. Two concurrent adds will still:
1. Both read quantity: 2
2. Both calculate next: 3
3. Both write quantity: 3
Result: Only 1 added instead of 2.

**Fix**: Create atomic `increment_cart_quantity` SQL function (same as before).

**Status**: **MUST PORT**

---

### BUG-002: No Idempotency on Order Placement - **STILL APPLIES** ✅ PORT

**Current Code** (`app/checkout/actions.ts:46-135`):
No changes from original audit. No idempotency check exists.

**Problem**: Users can create duplicate orders via double-click, network retry, or multi-tab submission.

**Fix**: Add check for recent orders within 30-second window (same as before).

**Status**: **MUST PORT**

---

### BUG-003: Payment Webhook Missing Amount Verification - **STILL APPLIES** ✅ PORT

**Current Code** (`app/api/razorpay/webhook/route.ts:18-28`):
```typescript
const { data } = await supabase
  .from("orders")
  .update({ payment_status: "paid", razorpay_payment_id: payment.id })
  .eq("razorpay_order_id", payment.order_id)
  .neq("payment_status", "paid")
  .select("id")
  .maybeSingle();
```

**Problem**: Webhook marks orders paid without verifying payment amount matches order total.

**Fix**: Read order total and verify against payment entity amount (same as before).

**Status**: **MUST PORT**

---

### BUG-004: Cart Editor Input Validation - **PARTIALLY ADDRESSED** ⚠️ MINOR PORT

**Owner's Improvements** (`components/storefront/cart-editor.tsx:87-108`):
- ✅ Replaced free-form `<input type="number">` with +/- buttons
- ✅ Buttons disabled at limits: `disabled={pending || line.quantity >= cap}`
- ✅ Much better UX - prevents typing invalid values

**Remaining Issue**: 
- No client-side validation BEFORE server call
- If button click happens, it goes straight to server
- Minor: could add defensive check to avoid unnecessary round-trip

**Fix**: Add lightweight pre-call validation (less critical than before).

**Status**: **OPTIONAL PORT** (owner already improved significantly)

---

### BUG-005: Cart/Checkout Quote Mismatch - **STILL APPLIES** ✅ PORT

**Current Code** (`app/checkout/actions.ts:46-70`):
No revalidation before calling `place_order`.

**Problem**: User sees quote at page load. Cart modified in another tab. Actual order uses different cart state.

**Fix**: Revalidate cart quote before order placement (same as before).

**Status**: **MUST PORT**

---

## New Bugs Found in Owner's Code

### NEW-001: `nextLineQuantity` Doesn't Check Lower Bound - **LOW**

**Location**: `lib/validation.ts:61-67`

**Code**:
```typescript
export function nextLineQuantity(current: number, add: number): number | null {
  const next = current + add;
  if (next > 10) {
    return null;
  }
  return next;
}
```

**Problem**: Doesn't validate that `next >= 1`. If called with negative `add`, could return 0 or negative.

**Current Use**: Only called from `addToCart` with positive `quantity` (validated by `quantitySchema`), so not exploitable currently.

**Risk**: LOW - Protected by schema validation upstream

**Recommendation**: Add defensive check `if (next < 1 || next > 10) return null;`

**Status**: **MINOR FIX** (defense-in-depth)

---

### NEW-002: Cart Editor `quantityCap` Can Return Negative - **LOW**

**Location**: `components/storefront/cart-editor.tsx:16-18`

**Code**:
```typescript
function quantityCap(line: CartLine): number {
  return Math.min(10, Math.max(line.stock, 0));
}
```

**Problem**: Logic is `Math.max(line.stock, 0)` which means:
- If stock is 5, returns min(10, 5) = 5 ✅
- If stock is 15, returns min(10, 15) = 10 ✅
- If stock is 0, returns min(10, 0) = 0 ⚠️

Actually wait, that's correct - if stock is 0, cap should be 0.

But looking at the usage on line 102:
```typescript
disabled={pending || line.quantity >= cap}
```

If cap is 0 and quantity is 1, the + button would not be disabled. User could try to increment beyond stock.

Actually, the SQL trigger `enforce_cart_quantity` would reject it, so it's safe. But confusing UX.

**Risk**: LOW - Server validates

**Recommendation**: Owner decision - should zero-stock items be in cart at all?

**Status**: **UX FINDING** (not a bug, design question)

---

### NEW-003: Missing Migration from Original Audit

**Location**: N/A

**Problem**: The 4 migrations in `/workspace/supabase/migrations/` don't include:
- `20261209120000_atomic_cart_increment.sql` (the fix for BUG-001)

**Explanation**: This is the owner's pre-fix codebase. When we port BUG-001 fix, we'll add this migration.

**Status**: **EXPECTED** (not an owner bug)

---

## Summary

### Bugs to Fix (Port from Original Audit):

| ID | Bug | Severity | Status |
|----|-----|----------|--------|
| BUG-001 | Race condition in addToCart | HIGH | ✅ Must port |
| BUG-002 | No order idempotency | HIGH | ✅ Must port |
| BUG-003 | Payment amount not verified | MEDIUM-HIGH | ✅ Must port |
| BUG-004 | Cart input validation | LOW | ⚠️ Mostly fixed by owner |
| BUG-005 | Quote revalidation missing | MEDIUM | ✅ Must port |

### New Findings:

| ID | Finding | Severity | Type |
|----|---------|----------|------|
| NEW-001 | `nextLineQuantity` missing lower bound | LOW | Defense-in-depth |
| NEW-002 | Zero-stock cart UX | LOW | UX/Design question |

---

## Porting Plan

1. **BUG-001**: Create `increment_cart_quantity` migration, update `addToCart` to use it
2. **BUG-002**: Add idempotency check to `placeOrder`
3. **BUG-003**: Add amount verification to webhook
4. **BUG-004**: Skip (owner already improved with +/- buttons)
5. **BUG-005**: Add quote revalidation to `placeOrder`
6. **NEW-001**: Add defensive bounds check to `nextLineQuantity`

**Not Porting**:
- BUG-004 client validation (owner's +/- button solution is better)

**New Fixes**:
- NEW-001 defensive improvement

---

## Code Quality: Owner's Improvements Noted

The owner made several good improvements:
- ✅ Cart editor redesigned with +/- buttons (much better UX)
- ✅ Added `nextLineQuantity` helper for reusability
- ✅ Improved checkout page layout with bag recap
- ✅ Added feature testing framework
- ✅ Better error handling with `newsletterResult`

The bugs found are not regressions - they existed in the base code and need the same fixes.
