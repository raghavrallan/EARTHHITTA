# Owner Decisions Required

This document tracks business and architectural decisions that need owner input.

## Open Decisions

_(None)_

---

## Resolved Decisions

### 1. Unpaid Orders Holding Stock Indefinitely (Resolved)

**Issue**: When a user places an order but never pays, stock is decremented immediately and held forever.

**Resolution**: Unpaid orders expire after 30 minutes via `expire_stale_orders`, which restores stock. Opportunistic cleanup runs on checkout; `pg_cron` job `earthhitta-expire-stale-orders` schedules the same function. See migrations `20261209200000_idempotency_expiry_rate_limit.sql` and `20261210050000_schedule_ops_crons.sql`.

**Filed**: 2026-12-09  
**Resolved**: 2026-12-10 (owner decision recorded with Phase 1 PR1)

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

**How to use this document**:
- Agents: Add findings that require owner judgment, don't implement without owner direction
- Owner: Review each section, provide decision in PR comments or directly edit this file
- Once decided: Move to "Resolved Decisions" with date and chosen option
