# Pricing Findings

## ⚠️ USD vs INR Currency Mismatch (Flagged, Requires Owner Decision)

**Finding**: Product prices in the database (26-68) appear to be USD cent values that have been relabelled as INR, resulting in prices that are approximately 1/100 of what they should be.

**Evidence**:
- Products are priced at **₹26 to ₹68** (26-68 paise, or $0.26-$0.68 USD)
- These values match typical USD cent pricing for cosmetics/skincare ($26-$68 USD)
- If these were intended as INR prices, they would need to be ~100x higher
- The database uses `price_cents` column name, suggesting cent-based storage
- Currency is hardcoded as "INR" in webhook validation and Razorpay integration

**Impact**:
- If prices are correct: Products sell for 26-68 paise (less than $1 USD), likely unprofitable
- If prices are wrong: Need to multiply all prices by 100 and update historical orders/quotes
- Payment integration accepts any amount that matches order total, so technical validation passes
- Customers are charged the displayed amount via Razorpay (in actual INR)

**Recommendation**: Owner must clarify:
1. Are products intentionally priced at ₹0.26-₹0.68 (26-68 paise)?
2. Or should prices be ₹26-₹68 (2600-6800 paise), requiring a data migration?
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
