# Pricing Findings

## ℹ️ Current Prices Are Dummy Data (Owner Confirmed)

**Status**: Prices are placeholder values only. Real product pricing will be set via the admin dashboard when actual products are added.

**Current dummy values:**
- Product prices: ₹26-68 (2600-6800 paise)
- Free shipping threshold: ₹75 (7500 paise)
- Shipping amount: ₹8 (800 paise)
- Minimum order value: ₹199 (19900 paise)

**Pricing Logic Verification** (all confirmed correct):

✅ **Paise math**: All amounts stored as integer paise, divided by 100 for display  
✅ **quote_amounts**: Correctly calculates shipping and tax from subtotal  
✅ **Free shipping threshold**: Orders ≥ ₹75 subtotal ship free (shipping_cents = 0)  
✅ **Tax calculation**: Uses bigint casting to prevent overflow  
✅ **Minimum order**: Subtotal must be ≥ ₹199 to place order  
✅ **Currency**: Hardcoded as INR throughout (webhook, Razorpay, display)

**Notable interaction** (by design with current dummy values):
- Minimum order (₹199) is above free-shipping threshold (₹75)
- Therefore, ₹8 delivery fee can never be charged on a successfully placed order
- Delivery fee logic still works correctly for carts below threshold (tested via `quote_amounts`)
- When real products are added, owner can adjust thresholds via admin settings

**Code References**:
- `supabase/seed.sql` - Dummy product prices
- `store_settings` table - Shipping threshold, shipping fee, minimum order value
- `lib/formatting.ts:formatMoney` - Paise → rupee display conversion
- `public.quote_amounts()` - Shipping and tax calculation with threshold logic

---

**Filed by**: Automated audit (2026-12-09)  
**Resolved**: 2026-12-10 (confirmed dummy data)  
**Action**: None required - pricing logic verified correct
