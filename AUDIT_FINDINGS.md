# Earthhitta Checkout Audit Findings
## Audit Date: December 9, 2026

## Executive Summary
Comprehensive audit of the checkout flow including cart operations, price calculations, stock management, order creation, payment processing, and security policies. Found **5 confirmed bugs** requiring fixes and **3 UX improvements** recommended.

---

## Critical & High Severity Bugs

### BUG-001: Race Condition in addToCart (HIGH)
**Location**: `app/actions.ts:40-59`  
**Severity**: HIGH  
**Type**: Data Integrity  

**Problem**:
Concurrent additions of the same product can result in lost updates due to read-modify-write pattern:
1. Request A reads current quantity: 2
2. Request B reads current quantity: 2  
3. Request A writes quantity: 3 (2 + 1)
4. Request B writes quantity: 3 (2 + 1)
Result: Only 1 item added instead of 2

**Current Code**:
```typescript
const nextQuantity = (existing?.quantity ?? 0) + parsed.data.quantity;
const write = existing
  ? await supabase.from("cart_items").update({ quantity: nextQuantity }).eq("id", existing.id)
  : await supabase.from("cart_items").insert({...});
```

**Fix Required**: Use atomic UPDATE with SQL addition operator
**Status**: TO FIX

---

### BUG-002: No Idempotency Protection on Order Placement (HIGH)
**Location**: `app/checkout/actions.ts:46-135`  
**Severity**: HIGH  
**Type**: Duplicate Orders  

**Problem**:
Users can create duplicate orders through:
- Double-clicking "Place order" button
- Network retry on timeout
- Browser back/forward navigation
- Multiple tab submissions

The UI disables the button after submission, but this is insufficient:
- Network delays mean user might click multiple times before first request completes
- Page refresh re-enables the button
- No server-side deduplication

**Current Behavior**: Each call to `placeOrder` creates a new order and clears the cart

**Fix Required**: Implement idempotency checks (order fingerprint, timestamp window, or idempotency tokens)
**Status**: TO FIX

---

### BUG-003: Payment Webhook Doesn't Verify Amount (MEDIUM-HIGH)
**Location**: `app/api/razorpay/webhook/route.ts:16-28`  
**Severity**: MEDIUM-HIGH  
**Type**: Payment Verification  

**Problem**:
The Razorpay webhook marks orders as paid without verifying the payment amount matches the order total:

```typescript
const { data } = await supabase
  .from("orders")
  .update({ payment_status: "paid", razorpay_payment_id: payment.id })
  .eq("razorpay_order_id", payment.order_id)
  .neq("payment_status", "paid")
  .select("id")
  .maybeSingle();
```

While Razorpay is a trusted payment gateway, defense-in-depth requires verifying:
- Payment amount matches order total_cents
- Currency is INR
- Order belongs to expected store

**Risk**: If Razorpay is compromised or webhook is replayed, orders could be marked paid incorrectly

**Fix Required**: Fetch order total and verify against payment entity amount
**Status**: TO FIX

---

## Medium Severity Bugs

### BUG-004: Cart Editor Allows Invalid Quantity Input (MEDIUM)
**Location**: `components/storefront/cart-editor.tsx:62-67`  
**Severity**: MEDIUM  
**Type**: UX / Input Validation  

**Problem**:
The quantity input has HTML5 min/max attributes but no JavaScript validation:

```tsx
<input
  type="number"
  min={1}
  max={Math.min(10, line.stock)}
  defaultValue={line.quantity}
  disabled={pending}
  onChange={(event) => update(line.id, Number(event.target.value))}
  className="ml-2 w-20 rounded-[0.125rem] border border-outline-variant bg-surface px-2 py-1"
/>
```

Users can:
- Type invalid values (negative, zero, decimals, > max)
- onChange fires immediately on each keystroke
- Server rejects invalid quantities, but after unnecessary round-trip
- Poor UX: error appears after typing completes

**Fix Required**: Add client-side validation before calling server action, or debounce onChange
**Status**: TO FIX

---

### BUG-005: Cart/Checkout Quote Can Mismatch Order Total (MEDIUM)
**Location**: Checkout flow overall  
**Severity**: MEDIUM  
**Type**: UX / Data Consistency  

**Problem**:
The displayed quote at checkout can differ from the actual order total:

1. User views `/checkout` - sees quote based on current cart
2. User opens another tab and modifies cart (adds/removes items)
3. User clicks "Place order" in first tab
4. Order is placed with current cart state (from tab 2)
5. Actual total differs from displayed quote

**Current Behavior**:
- `/checkout` page loads cart and quote at render time
- `placeOrder` recalculates from current cart state
- No validation that displayed quote matches final order
- No cart locking during checkout

**Impact**: User confusion, potential disputes

**Fix Required**: Either lock cart during checkout or revalidate quote before placement
**Status**: TO FIX

---

## Low Severity / Edge Cases

### FINDING-006: No Rate Limiting on Cart Operations (LOW)
**Location**: All server actions and API routes  
**Severity**: LOW  
**Type**: Resource Abuse  

**Observation**: No rate limiting on:
- `addToCart` - could spam additions
- `placeOrder` - limited by cart clearing
- `subscribeToSanctuary` - could spam newsletter
- `/api/cart` - no throttling

**Risk**: Low - abuse would be caught by monitoring, and operations are lightweight

**Recommendation**: Add rate limiting middleware (e.g., Vercel rate limiting or Upstash)
**Status**: DEFER TO OWNER

---

### FINDING-007: Minimum Order Value Not Enforced (LOW)
**Location**: `place_order` function  
**Severity**: LOW  
**Type**: Business Logic  

**Observation**: 
- Razorpay requires minimum 100 paise (₹1)
- `place_order` allows any positive subtotal
- If shipping and tax are both 0, could theoretically place ₹0.01 order
- Current pricing makes this unlikely (cheapest item ₹26, min shipping ₹8)

**Recommendation**: Add minimum order check if business requires it
**Status**: DEFER TO OWNER

---

### FINDING-008: Razorpay Checkout Lost on Page Refresh (LOW)
**Location**: `components/storefront/checkout-form.tsx:128-163`  
**Severity**: LOW  
**Type**: UX Recovery  

**Observation**:
- After `placeOrder` returns `status: "pay"`, component opens Razorpay modal
- If user refreshes page before modal opens, payment UI is lost
- Order is created and unpaid, but no way to retry payment from same page
- User must visit `/account/orders/[id]` to see unpaid order

**Current Mitigation**: User can view order and retry (if payment flow supports it)

**Recommendation**: Check for unpaid orders on checkout page load, show payment button
**Status**: DEFER TO OWNER

---

## Security Analysis - PASSED

### ✓ Authentication & Authorization
- **Proxy middleware** correctly enforces auth on `/account`, `/checkout`, `/cart`, `/admin`
- **RLS policies** properly restrict data access:
  - Customers can only read/write their own cart
  - Customers can only read their own orders
  - Orders/order_items use service role for sensitive updates
  - Admin actions check `is_admin()` function

### ✓ Server-Side Price Calculation
- **Client prices NOT trusted**: `place_order` recalculates from current product prices
- **Quote calculation** in SQL function, not client-side
- **Shipping & tax** applied server-side from `store_settings`

### ✓ SQL Injection Protection
- All queries use parameterized statements via Supabase client
- SQL functions use proper parameter binding
- No string concatenation in queries

### ✓ Stock Management
- **Products locked** with `FOR UPDATE` during order placement
- **Stock decremented** atomically within transaction
- **Trigger validates** cart quantities against stock
- **Cancel restores** stock correctly

### ✓ Payment Security
- **Razorpay secrets** never sent to client (only key ID)
- **Webhook signature** verified with `timingSafeEqual`
- **Service role client** used for payment status updates (not user session)
- **Payment status** can only be set to 'paid' by webhook

### ✓ Next.js 16 API Usage
- Proper use of `connection()` before `cookies()` (Cache Components safe)
- Server Actions correctly marked with `"use server"`
- `revalidatePath` used appropriately after mutations
- Suspense boundaries in page components

---

## Recommendations Summary

### Must Fix (Before Production)
1. **BUG-001**: Fix addToCart race condition
2. **BUG-002**: Add idempotency to placeOrder
3. **BUG-003**: Verify payment amount in webhook

### Should Fix (Quality)
4. **BUG-004**: Validate cart editor input
5. **BUG-005**: Handle cart/quote mismatch UX

### Consider (Owner Decision)
6. **FINDING-006**: Rate limiting
7. **FINDING-007**: Minimum order value
8. **FINDING-008**: Payment retry UX

---

## Test Coverage Assessment

**Existing Tests** (`tests/commerce.mjs`):
- ✓ Stock deduction on order placement
- ✓ Stock restoration on cancel
- ✓ Phone validation (10+ digits)
- ✓ Shipping calculation (free over threshold)
- ✓ Order isolation (customers can't see each other's orders)
- ✓ Admin-only fulfill operations

**Missing Tests** (Should Add):
- Concurrent cart additions (race condition)
- Duplicate order submission (idempotency)
- Cart modification during checkout
- Invalid quantity inputs
- Payment webhook amount verification

---

## Blast Radius Assessment

| Bug | Impact | Blast Radius |
|-----|--------|--------------|
| BUG-001 | Lost cart additions | Medium - affects multi-tab users, concurrent API calls |
| BUG-002 | Duplicate orders | High - affects any user with slow network or double-click |
| BUG-003 | Incorrect payment marking | Low - requires Razorpay compromise or webhook replay |
| BUG-004 | Poor input UX | Low - server validates, just annoying |
| BUG-005 | Confused users | Medium - affects multi-tab checkout |

---

## Audit Methodology

**Code Reviewed**:
- All Server Actions in `app/actions.ts`, `app/checkout/actions.ts`, `app/admin/actions.ts`
- API routes: `/api/cart`, `/api/razorpay/webhook`
- SQL migrations: cart tables, orders, RLS policies, functions
- Client components: cart editor, checkout form
- Helper modules: auth, payments, validation, queries

**Tested**:
- RLS policy enforcement
- Stock locking behavior
- Phone validation
- Quote calculation
- Order placement flow

**Not Tested** (Out of Scope):
- Actual Razorpay integration (requires test keys)
- Production Supabase environment
- Performance under load
- UI/UX with real data

---

## Next Steps

1. Review findings with product owner
2. Prioritize bug fixes
3. Implement fixes on feature branch
4. Add regression tests for fixed bugs
5. Update documentation
6. Deploy and monitor
