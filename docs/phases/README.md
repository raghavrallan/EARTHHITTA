# Implementation phases

Phased specs that Dev builds against, the auditor reviews against, and the test monitor turns into tests. Each phase file lists PRs into `shop-on-supabase`, acceptance criteria, and code anchors—not calendar estimates.

| Phase | Document | Status |
| --- | --- | --- |
| 1 — Admin desk enhancements | [phase-1.md](phase-1.md) | **Shipped** into `shop-on-supabase` (#30, #32, #23, #24, #25); data #29 |
| 2 — Keys, tracking, stock, pack page, SEO | [phase-2.md](phase-2.md) | Approved (owner sign-off 2026-12-17). **Shipped 5/5:** PR1 (#56), PR2 (#61), PR3 (#59), PR4 (#58), PR5 (#62) |
| 3 — Major release (ops, email, accounts, discovery, ledger, CMS, readiness) | [phase-3.md](phase-3.md) | Approved (owner sign-off 2026-12-24; 36 PRs in waves 3A–3G; Wave 3G = 6 PRs). **Wave 3A shipped 5/5** (#72, #75, #73, #78, #80). **Wave 3B shipped 5/5** (#82/#86, #87/#88, #89/#90, #91/#92, #93/#94). **Wave 3C shipped 5/5** (#97/#98, #99/#100, #101/#102, #103/#104/#105, #106/#107). **Wave 3D shipped 5/5** (#109/#110, #111/#112, #113/#114, #115/#116, #118/#119). **Wave 3E shipped 5/5** (#121/#123, #125/#126, #127/#128, #129/#130, #131/#132). **Wave 3F shipped 5/5** (#134/#135, #136/#137, #138/#139, #140/#141, #142/#143) — Phase 3 now **30/36** PRs merged; Wave **3G** next (6 PRs remaining) |
| 4 — Razorpay, Shiprocket & Crons (`v3.0.0` major) | [phase-4.md](phase-4.md) | Approved (owner sign-off 2026-12-24; 15 PRs in waves 4A–4C). **Queued** to start automatically once Phase 3 wraps (sequential PRs inside waves; 5-PR wave gating by `earthhitta auditor`) |
| 5 — Full-project security & leak audit (`v4.0.0` major) | [phase-5.md](phase-5.md) | Approved (owner sign-off 2026-12-24; 10 PRs in waves 5A–5B). **Waits** for owner's explicit go-ahead after Phase 4 completes |

Earlier product notes for the desk live in [../audit/ADMIN_ROADMAP.md](../audit/ADMIN_ROADMAP.md). Phase docs narrow that roadmap into mergeable PR scopes.
