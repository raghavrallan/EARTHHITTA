# Owner Decisions Required

This document tracks business and architectural decisions that need owner input.

## Open Decisions

### 1. Unpaid Orders Holding Stock Indefinitely

**Issue**: When a user places an order but never pays, stock is decremented immediately and held forever. No expiry or cleanup mechanism exists.

**Technical Options**:
1. **TTL approach**: Add `expires_at` to orders, background job cancels+restocks expired unpaid orders
2. **Payment deadline**: Show countdown in UI, auto-cancel after N minutes
3. **Manual cleanup**: Admin dashboard for reviewing/cancelling stale orders
4. **No change**: Accept that some stock may be held by abandoned orders

**Trade-offs**:
- Option 1: Most automated, but requires background job infrastructure
- Option 2: Best UX, creates urgency, but may frustrate slow users
- Option 3: Simplest code, most manual work
- Option 4: Simplest overall, risk of "phantom" stock shortage

**Current State**: No expiry mechanism. Flagged in BUGS.md, awaiting decision.

**Filed**: 2026-12-09

---

### 2. Pricing Currency (Resolved)

**Issue**: Product prices displayed as ₹26-68 appeared unusually low.

**Resolution**: Confirmed dummy data. All current prices are placeholders. Real products will be added via admin dashboard when ready.

**Pricing logic verified**:
- ✅ Paise math correct (stored as integer, divided by 100 for display)
- ✅ Free-shipping threshold works correctly
- ✅ Tax calculation uses bigint to prevent overflow
- ✅ Minimum order value enforced in SQL

**Filed**: 2026-12-09  
**Resolved**: 2026-12-10

---

## Resolved Decisions

_(None yet)_

---

**How to use this document**:
- Agents: Add findings that require owner judgment, don't implement without owner direction
- Owner: Review each section, provide decision in PR comments or directly edit this file
- Once decided: Move to "Resolved Decisions" with date and chosen option
