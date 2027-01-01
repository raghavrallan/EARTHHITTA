# Implementation phases

Phased specs that Dev builds against, the auditor reviews against, and the test monitor turns into tests. Each phase file lists PRs into `shop-on-supabase`, acceptance criteria, and code anchors—not calendar estimates.

| Phase | Document | Status |
| --- | --- | --- |
| 1 — Admin desk enhancements | [phase-1.md](phase-1.md) | **Shipped** into `shop-on-supabase` (#30, #32, #23, #24, #25); data #29 |
| 2 — Keys, tracking, stock, pack page, SEO | [phase-2.md](phase-2.md) | Approved (owner sign-off 2026-12-17). **Shipped 5/5:** PR1 (#56), PR2 (#61), PR3 (#59), PR4 (#58), PR5 (#62) |
| 3 — Major release (ops, email, accounts, discovery, ledger, CMS, readiness) | [phase-3.md](phase-3.md) | Approved (owner sign-off 2026-12-24; 36 PRs in waves 3A–3G). **Shipped 36/36** into `shop-on-supabase` through tip `5996ac9e` (Wave **3G** complete: 3G.1 #145/#146, 3G.2 #148/#149, 3G.3 #150/#151, 3G.4 #152/#153, 3G.5 #154/#155, 3G.6 #156). Release-parity ready for `v2.0.0`; hosted cutover still needs owner + `@earthhitta supabase` |
| 4 — Razorpay, Shiprocket & Crons (`v3.0.0` major) | [phase-4.md](phase-4.md) | Approved (owner sign-off 2026-12-24; 15 PRs in waves 4A–4C). **Queued** to start automatically once Phase 3 wraps (sequential PRs inside waves; 5-PR wave gating by `earthhitta auditor`) |
| 5 — Full-project security & leak audit (`v4.0.0` major) | [phase-5.md](phase-5.md) | Approved (owner sign-off 2026-12-24; 10 PRs in waves 5A–5B). **Waits** for owner's explicit go-ahead after Phase 4 completes |

### Release specs (not numbered phases)

| Release | Document | Status |
| --- | --- | --- |
| v2.0.3 — Speed + reset pages | [v2.0.3.md](v2.0.3.md) | **Shipped into `release/v2.0.3`** (items 1, 1b, 2–5; font half of 4; **4b** merged in [#189](https://github.com/raghavrallan/EARTHHITTA/pull/189) (`02a78dcb`) with tests in [#190](https://github.com/raghavrallan/EARTHHITTA/pull/190) / `20270101120000_fk_covering_indexes.sql`). Phase 4 / Phase 5 stay on hold. |

Earlier product notes for the desk live in [../audit/ADMIN_ROADMAP.md](../audit/ADMIN_ROADMAP.md). Phase docs narrow that roadmap into mergeable PR scopes.
