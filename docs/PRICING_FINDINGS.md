# Pricing Findings

## ⚠️ USD vs INR Currency Mismatch (Flagged, Requires Owner Decision)

**Finding**: Product prices in the database (2600-6800 paise) display as **₹26-68** but appear to be USD dollar amounts ($26-68) that were converted to paise without exchange rate adjustment.

**Evidence**:
- Products are priced at **₹26 to ₹68** (2600-6800 paise stored in `price_cents`)
- These rupee amounts match typical USD dollar pricing for cosmetics/skincare ($26-$68 USD)
- If these were intended as INR prices, they would need to be ~83x higher (at ₹83 ≈ $1 USD)
- The database uses `price_cents` column name (storing paise), correctly divided by 100 for display
- Currency is hardcoded as "INR" in webhook validation and Razorpay integration
- Free shipping threshold: 7500 paise = ₹75 (looks like $75 USD)
- Shipping amount: 800 paise = ₹8 (looks like $8 USD)

**Impact**:
- If prices are correct: Products sell for ₹26-68 (~$0.31-$0.82 USD), likely unprofitable
- If prices are wrong: Need to multiply all stored paise values by ~83 for proper INR pricing
- Payment integration accepts any amount that matches order total, so technical validation passes
- Customers are charged the displayed amount via Razorpay (in actual INR)

**Recommendation**: Owner must clarify:
1. Are products intentionally priced at ₹26-₹68 (~$0.31-$0.82 USD)?
2. Or should prices be ₹2,158-₹5,644 (USD $26-68 × ₹83 exchange rate), requiring a data migration?
3. If migration needed: How to handle existing unpaid orders, historical data, and in-flight carts?

**Code References**:
- `supabase/seed.sql` - Initial product prices: 2600-6800 (₹26-68 as cents)
- `app/api/razorpay/webhook/route.ts:33` - Hardcoded currency check: `payment.currency !== "INR"`
- `lib/queries/commerce.ts` - Uses `price_cents` from database without transformation
- `lib/formatting.ts:formatMoney` - Divides by 100 and formats as INR

**Next Steps**:
1. Verify with business owner what prices should actually be
2. If migration needed, create data migration script
3. Update seed data if default prices are incorrect
4. Add currency configuration to store_settings if multi-currency support planned

---

**Filed by**: Automated audit (2026-12-09)  
**Status**: Pending owner decision  
**Severity**: High (business-critical, may affect revenue)
