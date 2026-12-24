# Phase 5 — Full-Project Security & Leak Audit (`v4.0.0` major)

**Status:** Approved by owner (Raghav Rallan) on **2026-12-24** for all ten PRs across two waves. Spec (docs only). **Waits for the owner's explicit go-ahead after Phase 4 completes**—does not auto-start when Phase 4 wraps. Dev builds each PR against this document. The auditor (`earthhitta auditor`) reviews each PR against it and gates each 5-PR wave. The test monitor (`earthhitta test monitor`) turns the expected-behavior lists into tests. Auditor approval of the spec text is separate from this owner sign-off.

**Wave progress:** Not started. Blocked on (1) Phase 4 wrap + `v3.0.0` cut per [phase-4.md](phase-4.md), and (2) owner explicit go-ahead in chat.

**Base branch:** `shop-on-supabase`

**Release alignment:** Targets `v4.0.0` major under devops Scheme A (Phase 4 `v3.0.0` → **this phase `v4.0.0`**). Release-tagging and branch workflow live in [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md) and [OPERATIONS.md](../OPERATIONS.md)—this phase doc does not redefine them.

**Source of scope:** Whole-repo secret/PII leak hardening, auth abuse controls, admin auditability, redirect/CSRF/webhook limits, exhaustive RLS/`SECURITY DEFINER` CI gates (including Phase 4 schema), storage/SSRF/XSS/CSV injection, strict CSP enforcement, and supply-chain/secret-scan CI. Current behavior was confirmed against `lib/supabase/service.ts`, `lib/payments/razorpay.ts`, `lib/delivery/shiprocket.ts`, `lib/email/provider.ts`, `lib/errors.ts`, `lib/navigation.ts` (`safeNext`), `next.config.ts`, `.env.example`, `.github/workflows/ci.yml`, `app/api/**/route.ts`, admin/`"use server"` actions, and `supabase/migrations/**` on `shop-on-supabase`.

**Owner ask:** Docs writes `phase-5.md`. Owner signed off 2026-12-24 for all ten PRs and the zero-overlap boundary below. Each Dev PR branches off `shop-on-supabase` as `dev/p5-<wave><n>-...` (example: `dev/p5-5a1-server-only-boundary`).

**Prerequisite:** Phase 4 must complete (15 PRs + hosted migrations + owner `v3.0.0` rules) **and** the owner must explicitly say go in chat before Wave **5A** starts.

---

## Scope

Phase 5 is exactly **ten** PRs into `shop-on-supabase`, shipped in **two waves** (`5A`–`5B`, five PRs each). Inside a wave, PRs merge **sequentially**. Each completed wave is gated by `earthhitta auditor` before the next wave starts.

| Wave | Focus | PRs |
| --- | --- | --- |
| **5A** | Secret/PII leaks, auth & abuse | 5A.1–5A.5 |
| **5B** | RLS, storage, CSP & supply-chain | 5B.1–5B.5 |

| PR | Branch prefix | Priority | Title |
| --- | --- | --- | --- |
| 5A.1 | `dev/p5-5a1-server-only-boundary` | P0 | `server-only` on secret modules + client-bundle boundary tests + `.env.example` sync |
| 5A.2 | `dev/p5-5a2-error-log-sanitization` | P0 | Error & log sanitization (`dbMessage`, actions, API routes) |
| 5A.3 | `dev/p5-5a3-rate-limit-buckets` | P0 | DB-backed `rate_limit_buckets` + `check_rate_limit` across public/auth APIs |
| 5A.4 | `dev/p5-5a4-admin-audit-logs` | P1 | Append-only `admin_audit_logs` + `/admin/audit` viewer |
| 5A.5 | `dev/p5-5a5-redirect-csrf-webhooks` | P1 | `safeNext` fuzz hardening + CSRF/Origin audit + webhook body/replay limits |
| 5B.1 | `dev/p5-5b1-rls-coverage-gate` | P0 | Whole-DB RLS coverage CI gate + negative `test:db` matrix (incl. Phase 4) |
| 5B.2 | `dev/p5-5b2-security-definer-gate` | P0 | Exhaustive `SECURITY DEFINER` CI gate |
| 5B.3 | `dev/p5-5b3-storage-ssrf-xss-csv` | P1 | Storage, SSRF, XSS, CSV formula-injection audit |
| 5B.4 | `dev/p5-5b4-csp-enforce` | P1 | Strict CSP enforce + header regression tests |
| 5B.5 | `dev/p5-5b5-supply-chain-signoff` | P1 | `pnpm audit`, PR secret-scan, `docs/SECURITY.md` & `v4.0.0` sign-off |

Hard constraints for every PR in this phase:

- Do not weaken RLS. Prefer narrow `SECURITY DEFINER` RPCs (fixed `search_path`, `PUBLIC` execute revoked) over broadening table policies.
- Admin-only mutations stay behind `requireAdmin()` / `is_admin()`.
- Minimum order remains **19900** paise (₹199). Dummy prices untouched.
- Stay on Vercel Hobby + Supabase `pg_cron`.
- Env var **names** only—never values or secrets in docs, tests fixtures, or chat.
- Skip Supabase leaked-password protection (Pro feature).
- Deepen—do not duplicate—Phase 3 Wave **3G.1** / **3G.2** baselines (see [Zero-overlap vs Phase 3G](#zero-overlap-vs-phase-3-wave-3g)).

## Explicit non-goals

- No feature commerce work (refunds, Shiprocket, crons)—those belong to [Phase 4](phase-4.md).
- No leaked-password protection (Pro).
- Never weaken RLS to “make tests pass.”
- No secrets in code, docs, PRs, or chat.
- No second monitoring/auth stack.
- Do not replace Phase 3F customer notes (`customer_notes`) with admin audit logs—they are distinct.

## Out of scope (not in the 10 PRs)

Anything not listed above, including pricing redesign, new storefront marketing surfaces, and infrastructure outside the app repo’s CI/Supabase/Vercel Hobby posture.

---

## Zero-overlap vs Phase 3 Wave 3G

| Phase 3 PR | Owns (baseline) | Phase 5 deepens |
| --- | --- | --- |
| **3G.1** | Security headers + **enforceable** CSP (shipped; `'unsafe-inline'` for Next 16 / Tailwind 4), redirect allow-list / bearer-HMAC audit, skip leaked-password protection; `docs/SECURITY.md` | **5A.5** fuzzes `safeNext` / CSRF/Origin / webhook body+replay; **5B.4** **tightens** CSP (reduce `'unsafe-inline'` where possible) + live Checkout.js / Shiprocket / Supabase / `@vercel/analytics` validation + header regression tests |
| **3G.2** | Negative `pnpm test:db` for **Phase 3** tables/RPCs; fixed `search_path` + `PUBLIC` revoke checks for Phase 3 definers | **5B.1** whole-`pg_tables` RLS coverage CI gate + negative matrix for **all** tables including Phase 4 (`razorpay_events`, `order_refunds`, `payment_disputes`, `provider_tokens`, `cron_heartbeats`, …); **5B.2** exhaustive definer gate (overloads, grants inventory) across the **entire** DB |

Phase 5 **must not** reopen 3G.1/3G.2 solely to re-land the same Phase 3-only assertions. If 3G.1/3G.2 are not yet merged when Phase 5 starts, Dev rebases onto them first; Phase 5 PRs still expand coverage rather than replace those baselines.

---

## Current behavior anchors (do not guess)

Verified on `shop-on-supabase` at the time this spec was written. Paths marked **(new)** do not exist yet. Phase 4 tables are **(new in Phase 4)** and must be included in 5B gates once Phase 4 has shipped.

| Concern | Code today |
| --- | --- |
| Service-role client | `lib/supabase/service.ts` — `createServiceClient()` reads `SUPABASE_SERVICE_ROLE_KEY`; **no** `import "server-only"`. |
| Razorpay / Shiprocket / email | `lib/payments/razorpay.ts`, `lib/delivery/shiprocket.ts`, `lib/email/provider.ts` — secret-bearing; **no** `server-only` import. |
| Browser checkout | `lib/payments/open-checkout.ts` — client-safe (key id only). Must stay importable from client components. |
| `.env.example` | Lists Supabase / Razorpay / Shiprocket / `JOBS_SECRET` / `CRON_SECRET` / superadmin **names**. **Missing** `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_DRY_RUN` (names exist in SUPABASE_CONFIGURATION). Phase 4 adds further **names** (e.g. `SHIPROCKET_WEBHOOK_SECRET`) to sync here. |
| `dbMessage` | `lib/errors.ts`: `P0001` returns **raw** `error.message`; some stock messages pass through when text matches. |
| Rate limit | `order_attempts` + `check_order_rate_limit` in `20261209200000_idempotency_expiry_rate_limit.sql` (5 / 10 min) used by `place_order` only. Newsletter / auth / pay-again / public APIs lack a shared DB bucket limiter. |
| Admin audit | No append-only `admin_audit_logs`; Phase 3F `customer_notes` are customer-desk notes—not an admin action audit trail. |
| `safeNext` | `lib/navigation.ts`: requires leading `/`, rejects `//` and `\`. Needs fuzz for `/\`, scheme-relative, encoded variants across auth/redirect entrypoints. |
| Session cookies | Supabase SSR cookie model; document/verify `sameSite=lax` assumptions vs Next 16 CSRF/Origin needs. |
| Webhooks | Razorpay verifies HMAC signature; **no** explicit body-size cap or replay window beyond event ledger (Phase 4A.1). Shiprocket webhook arrives in Phase 4B.5. |
| Security headers / CSP | **3G.1** shipped enforceable CSP + headers (`lib/security-headers.ts`); Phase 5 **5B.4** tightens + regression-tests. |
| `docs/SECURITY.md` | **Exists** (created in 3G.1); 5B.5 completes sign-off. |
| CI | `.github/workflows/ci.yml`: lint, typecheck, build, test-features, migrations, test-db, status-check. **No** `pnpm audit --audit-level=high` job; **no** PR secret-scan gate. |
| Image remote patterns | `next.config.ts` allow-lists Google LH3 + Supabase storage host derived from `NEXT_PUBLIC_SUPABASE_URL` (with hosted fallback hostname). |
| Storage | `product-images` bucket migrations under `20261216193240_*` / `20261216193245_*` / `20261216193400_*` — public-read, admin-write constraints documented in Phase 3F.5. |

---

## Dependency order (wave gating)

| Gate | Blocks |
| --- | --- |
| Phase 4 wrap + owner explicit go-ahead | Entire Phase 5 |
| Phase **3G.1** / **3G.2** (if not already on tip) | Rebase before **5B.4** / **5B.1–5B.2** respectively |
| **5A.1** (server-only boundary) | Informs **5A.2** log/error pass (know which modules are server-only) |
| **5A.3** (rate limits) | Should land before public-abuse-sensitive **5A.5** webhook limits share patterns |
| **5B.1** + **5B.2** | Hard release gates before **5B.5** sign-off |
| **5B.4** (CSP enforce) | After **3G.1** baseline exists |
| **5B.5** | Last — audit, secret-scan, SECURITY.md, `v4.0.0` docs parity |

---

## Wave 5A — Secret/PII Leaks, Auth & Abuse (PRs 1–5)

### PR 5A.1 — `server-only` boundary + client-bundle tests + `.env.example` sync

**Branch:** `dev/p5-5a1-server-only-boundary`

**Priority:** P0

#### Problem and value

Secret/service-role modules can be accidentally imported into Client Components. `.env.example` drifts from documented email/Phase 4 env **names**.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `lib/supabase/service.ts` | Service-role client |
| `lib/payments/razorpay.ts` | Key secret / webhook secret |
| `lib/delivery/shiprocket.ts` | Login password / tokens |
| `lib/email/provider.ts` | Resend API key |
| Other secret modules | e.g. any signing helpers using `NEWSLETTER_UNSUBSCRIBE_SECRET`, reconcile clients—inventory in PR |
| `.env.example` | Sync **names** only |
| New tests | Client-bundle boundary tests **(new)** |

#### Scope

- Add `import "server-only"` to every secret/service-role module listed (and any discovered during inventory).
- Keep client-safe modules (`open-checkout.ts`, public supabase browser client) without `server-only`.
- Client-bundle boundary tests: importing a server-only module from a simulated client graph must fail the test.
- Sync `.env.example` **names only**: add `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_DRY_RUN`, Phase 4 names (`SHIPROCKET_WEBHOOK_SECRET`, any reconcile-only names if introduced)—**never values**.

#### Acceptance criteria

- [ ] Listed modules include `server-only`; client import test fails closed.
- [ ] `.env.example` contains email + Phase 4 **names** with empty values; no secrets committed.
- [ ] Docs: SUPABASE_CONFIGURATION / OPERATIONS / FEATURE_MAP / CHANGELOG as touched; SECURITY if present.

#### Expected behavior (tests)

- Boundary test fails if `createServiceClient` / razorpay secret helpers are pulled into a client entry.
- `.env.example` parse test: required **names** present; values empty.

#### Business rules touched

- None.

#### Infra needed

- Dev dependency only if needed for bundle assertion helpers. No new secrets.

#### Risk / blast radius

- **Medium** (build breaks if a client file incorrectly imported service modules—desired fail-closed).

---

### PR 5A.2 — Error & log sanitization pass

**Branch:** `dev/p5-5a2-error-log-sanitization`

**Priority:** P0

#### Problem and value

`dbMessage` in `lib/errors.ts` returns raw `P0001` messages to user-facing paths. API/`"use server"` handlers risk leaking PostgREST internals, PII, or stacks.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `lib/errors.ts` (`dbMessage`) | Raw `P0001` passthrough |
| All `"use server"` actions under `app/**` | User-facing error strings |
| All `app/api/**/route.ts` | JSON error bodies (webhook/ops already partially genericized in 3A.5) |
| Logging sites | `console.error` in webhook/jobs/email |
| New helpers/tests | Formal redaction policy **(new)** |

#### Scope

- Review `dbMessage`: map known `P0001` business exceptions to stable shopper/admin copy; **do not** pass through raw Postgres text that may include internals. Preserve intentional business messages already designed for users (document allow-list).
- Sweep server actions + API routes: no PostgREST hints, emails, phones, tokens, or stacks in responses.
- Formal log redaction policy (align with `sanitizeEmailOutboxError` / `sanitizeProviderError` patterns): redact Bearer tokens, API keys, emails, phone-like digits where inappropriate; never log raw webhook secrets.
- Tests for redaction helpers + sample route/action mappings.

#### Acceptance criteria

- [ ] User-facing errors never include raw PostgREST/`P0001` internals outside the documented allow-list.
- [ ] Webhook/ops 5xx remain generic (regression).
- [ ] Redaction tests cover token/email/key patterns.
- [ ] Docs: OPERATIONS / TESTING_STRATEGY / FEATURE_MAP / CHANGELOG as touched.

#### Expected behavior (tests)

- `dbMessage` matrix; API 5xx body fixtures; redaction unit tests.

#### Business rules touched

- Shopper-visible SQL raise messages may be rewritten—keep checkout/min-order meaning intact.

#### Infra needed

- None.

#### Risk / blast radius

- **Medium** (over-generic errors hurt desk debugging—keep admin-only diagnostics strips from Phase 3/4).

---

### PR 5A.3 — DB-backed `rate_limit_buckets` + `check_rate_limit`

**Branch:** `dev/p5-5a3-rate-limit-buckets`

**Priority:** P0

#### Problem and value

Only `place_order` is rate-limited via `order_attempts` / `check_order_rate_limit`. Auth, newsletter, pay-again, and other public APIs can be abused.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| New migration | `rate_limit_buckets` + `check_rate_limit` SECURITY DEFINER RPC **(new)** |
| Auth routes/actions | login / signup / reset |
| `app/api/newsletter/route.ts` (+ unsubscribe if present) | Public writes |
| Pay-again / `resumeOrderPayment` | Abuse surface |
| Other public `app/api/**` | Inventory in PR |
| Precedent | `20261209200000_idempotency_expiry_rate_limit.sql` |

#### Scope

- Table `rate_limit_buckets` (bucket key, window start, count) with service-role / definer access only.
- `check_rate_limit(p_bucket text, p_limit int, p_window_seconds int)` — `SECURITY DEFINER`, fixed `search_path`, `REVOKE ALL FROM PUBLIC/anon/authenticated` as appropriate; called from trusted server paths only.
- Wire across auth (login/signup/reset), newsletter, pay-again, and remaining public APIs (extend beyond `order_attempts`—keep `place_order` behavior compatible or migrate it onto the shared RPC carefully without loosening limits).
- Document per-route limits in OPERATIONS (names/thresholds only).

#### Acceptance criteria

- [ ] Over-limit returns safe error; under-limit allowed.
- [ ] Anon cannot read/write buckets directly; RPC not executable by anon/authenticated unless explicitly required (prefer server-only invocation via service role / definer from RPCs).
- [ ] Docs: DATABASE_SCHEMA, AUTHENTICATION_AND_AUTHORIZATION, OPERATIONS, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

**test:db:** bucket increment + deny; direct table RLS denials; grant/revoke checks.

**Feature/API:** newsletter/auth/pay-again over-limit fixtures.

#### Business rules touched

- Abuse protection only; ₹199 / stock rules unchanged.

#### Infra needed

- **1 new migration**.

#### Risk / blast radius

- **Medium** (false-positive lockouts—choose generous but finite windows; document).

---

### PR 5A.4 — Append-only `admin_audit_logs` + `/admin/audit`

**Branch:** `dev/p5-5a4-admin-audit-logs`

**Priority:** P1

#### Problem and value

Refunds, settings, stock, orders, and role changes lack a who/what/when audit trail distinct from Phase 3F `customer_notes`.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| New migration | `admin_audit_logs` **(new)** |
| Admin mutations | refunds (Phase 4), `saveSettings`, stock adjust, cancel/fulfill/return, `set_customer_role`, etc. |
| `app/admin/audit/page.tsx` | **(new)** admin-only viewer |
| `app/admin/desk-chrome.tsx` | Nav link |

#### Scope

- Append-only table: `id`, `actor_user_id`, `action`, `entity_type`, `entity_id`, `before`/`after` jsonb (redact secrets), `created_at`. No update/delete policies for anyone including admin (insert via definer/service only; admin select only).
- Emit logs from high-risk admin mutations (refunds, settings, stock, orders, roles)—inventory checklist in PR.
- `/admin/audit` viewer with filter/pagination; **distinct** from `customer_notes` / Phase 3F customer desk.
- Never log raw secrets or full payment payloads.

#### Acceptance criteria

- [ ] Admin can list logs; customer/anon denied; updates/deletes impossible via client.
- [ ] At least one log row per covered mutation type in tests.
- [ ] Docs: PAGE_INVENTORY, DATABASE_SCHEMA, AUTH, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

**test:db:** append + select admin; deny others; deny update/delete.

**UI:** viewer filters; nav gated by `requireAdmin()`.

#### Business rules touched

- Auditability only.

#### Infra needed

- **1 new migration** + RLS.

#### Risk / blast radius

- **Medium** (PII in before/after—minimize fields).

---

### PR 5A.5 — `safeNext` fuzz + CSRF/Origin + webhook limits

**Branch:** `dev/p5-5a5-redirect-csrf-webhooks`

**Priority:** P1

#### Problem and value

`safeNext` blocks `//` and `\` but needs fuzz hardening (`/\`, scheme-relative, encodings) across all auth/redirect entrypoints. Webhooks lack explicit body-size and replay-window limits. Next 16 CSRF/Origin assumptions around `sameSite=lax` sessions need an explicit audit.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `lib/navigation.ts` (`safeNext`) | Redirect allow helper |
| Auth/login/logout/`next` params | All entrypoints using `safeNext` / `loginPath` |
| `proxy.ts` | Session gate |
| `app/api/razorpay/webhook/route.ts` | Body size / replay |
| `app/api/shiprocket/webhook/route.ts` | Phase 4B.5—same limits |
| Docs | SECURITY / AUTH |

#### Scope

- Fuzz-harden `safeNext` against `/\`, `//`, `\\`, scheme-relative, backslash variants, encoded slashes—fallback always internal.
- Audit all redirect entrypoints for bypasses.
- Document and verify CSRF/Origin posture under Next 16 + Supabase SSR `sameSite=lax` cookies; add Origin checks on state-changing routes that accept cross-site POSTs without other tokens if required.
- Webhook body size cap + replay window (tie to Phase 4 `razorpay_events` / Shiprocket webhook timestamps)—reject oversize/old payloads safely.

#### Acceptance criteria

- [ ] Fuzz corpus all rejected or normalized to fallback.
- [ ] Oversize/replay webhook → 4xx; valid recent body still processes.
- [ ] Docs: SECURITY, AUTHENTICATION_AND_AUTHORIZATION, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- `safeNext` fuzz table; webhook size/replay fixtures; redirect entrypoint inventory test.

#### Business rules touched

- None beyond security.

#### Infra needed

- None new beyond Phase 4 event ledger for replay.

#### Risk / blast radius

- **Medium** (over-strict Origin checks can break legitimate desk POSTs—test admin actions).

---

## Wave 5B — RLS, Storage, CSP & Supply-Chain (PRs 6–10)

### PR 5B.1 — Whole-DB RLS coverage CI gate + negative matrix

**Branch:** `dev/p5-5b1-rls-coverage-gate`

**Priority:** P0

#### Problem and value

Phase **3G.2** covers Phase 3 tables only. Phase 4 adds `razorpay_events`, `order_refunds`, `payment_disputes`, `provider_tokens`, `cron_heartbeats`, etc. Any public table without RLS is a release blocker.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `tests/commerce.mjs` / `pnpm test:db` | Extend negative matrix |
| CI migrations job / new check script | `pg_tables` RLS coverage gate |
| `supabase/migrations/**` | All `public` tables including Phase 4 |

#### Scope

- CI gate: every `public` table has RLS enabled **and** explicit policy coverage (or a documented service-role-only exception list reviewed by auditor—default deny).
- Negative `pnpm test:db` matrix for **all** tables, explicitly including Phase 4 tables: `razorpay_events`, `order_refunds`, `payment_disputes`, `provider_tokens`, `cron_heartbeats`, plus Phase 3 tables regressions.
- Never weaken RLS to pass.

#### Acceptance criteria

- [ ] CI fails if a new `public` table ships without RLS.
- [ ] Negative assertions green for Phase 4 tables.
- [ ] Docs: TESTING_STRATEGY, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Coverage query fixture; anon/auth/other-user denials per table.

#### Business rules touched

- Never weaken RLS.

#### Infra needed

- Existing CI local Supabase.

#### Risk / blast radius

- **High** if skipped—hard `v4.0.0` gate.

---

### PR 5B.2 — Exhaustive `SECURITY DEFINER` CI gate

**Branch:** `dev/p5-5b2-security-definer-gate`

**Priority:** P0

#### Problem and value

Definer functions without fixed `search_path`, with PUBLIC execute, or with overloads are a classic privilege-escalation footgun. Phase 3G.2 starts this; Phase 5 makes it exhaustive.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| CI check script / `pnpm test:db` | Enumerate `pg_proc` definers |
| All `SECURITY DEFINER` RPCs | Including Phase 4 reconcile/reap/rate-limit/audit helpers |

#### Scope

- CI gate across **all** `SECURITY DEFINER` functions:
  - fixed `search_path`
  - `REVOKE ALL FROM PUBLIC/anon/authenticated` where appropriate
  - explicit grants inventory
  - **zero** function overloads for sensitive names (match migrations job’s `place_order` single-overload precedent)
  - service-role-only RPC inventory documented
- Fail CI on violations.

#### Acceptance criteria

- [ ] Gate green on tip; intentionally broken fixture would fail (documented in test harness).
- [ ] Docs: TESTING_STRATEGY, DATABASE_SCHEMA (RPC inventory), FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Enumeration assertions; revoke/search_path checks; overload count = 1 for critical RPCs.

#### Business rules touched

- Never weaken definer grants.

#### Infra needed

- CI only.

#### Risk / blast radius

- **High** if skipped—hard release gate.

---

### PR 5B.3 — Storage, SSRF, XSS, CSV formula-injection audit

**Branch:** `dev/p5-5b3-storage-ssrf-xss-csv`

**Priority:** P1

#### Problem and value

Storage policies, remote URL allow-lists, email HTML, and CSV exports can leak data or enable injection if unchecked after Phases 3–4.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `product-images` bucket migrations | Policy audit |
| `next.config.ts` `images.remotePatterns` | SSRF/image host allow-list |
| Admin image URL validators | `lib/validation.ts` / admin actions |
| `lib/email/templates.ts` | HTML escaping regression |
| CSV exporters | `/admin/orders/export`, newsletter CSV (3D.4), any Phase 3/4 exports |

#### Scope

- Confirm `product-images` policies (public-read, admin-write, size/mime) and **no unexpected buckets**.
- SSRF: image/remote URL allow-lists in `next.config.ts` + admin validators; reject arbitrary hosts.
- XSS: re-scan email HTML templates and any markdown/rich content for unescaped interpolation.
- CSV formula-injection: neutralize leading `=`, `+`, `-`, `@` in exported cells across orders/newsletter/Phase 3–4 exports.

#### Acceptance criteria

- [ ] Unexpected bucket fails audit test; bad image host rejected.
- [ ] Template escape tests; CSV export prefixes dangerous cells.
- [ ] Docs: SECURITY, OPERATIONS, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Storage policy assertions; URL allow-list; XSS escape; CSV formula fixtures.

#### Business rules touched

- Export still admin-only for PII.

#### Infra needed

- None.

#### Risk / blast radius

- **Medium**.

---

### PR 5B.4 — Strict CSP enforcement + header regression tests

**Branch:** `dev/p5-5b4-csp-enforce`

**Priority:** P1

#### Problem and value

Phase **3G.1** already shipped **enforceable** CSP (with `'unsafe-inline'` for Next 16 / Tailwind 4). `v4.0.0` needs a **tighter** CSP validated against live third parties plus header regression tests — not a report-only→enforce flip.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `next.config.ts` | Headers / CSP |
| `vercel.json` | Ensure ignoreCommand preserved; prefer Next headers on Hobby |
| Checkout | Razorpay Checkout.js (`lib/payments/open-checkout.ts` script URL) |
| Analytics | `@vercel/analytics` if present |
| Supabase / Shiprocket admin fetches | Allow-list as needed |

#### Scope

- Move CSP from report-only → **enforce** with directives allowing: Razorpay Checkout.js, Supabase, Shiprocket (if browser-hit), `@vercel/analytics`, allow-listed images.
- Security header regression tests (presence + CSP not blocking checkout script).
- Skip leaked-password protection (Pro)—unchanged.

#### Acceptance criteria

- [ ] HTML responses include enforced CSP + baseline headers.
- [ ] Checkout.js loads in test/browser check; admin desk still works.
- [ ] Docs: SECURITY, CHANGELOG, FEATURE_MAP.

#### Expected behavior (tests)

- Header regression suite; CSP allows Checkout.js / Supabase / analytics; blocks obvious foreign script host.

#### Business rules touched

- Skip leaked-password protection.

#### Infra needed

- Vercel Hobby compatible headers only.

#### Risk / blast radius

- **High** for checkout if CSP too strict—validate before merge.

---

### PR 5B.5 — CI audit + secret-scan + `docs/SECURITY.md` & `v4.0.0` sign-off

**Branch:** `dev/p5-5b5-supply-chain-signoff`

**Priority:** P1

#### Problem and value

CI lacks `pnpm audit --audit-level=high` and a PR secret-scan gate. `docs/SECURITY.md` needs final `v4.0.0` sign-off parity with shipped Phase 5 controls.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `.github/workflows/ci.yml` | Add audit + secret-scan jobs; wire into `status-check` |
| `docs/SECURITY.md` | Create/update sign-off |
| `docs/phases/phase-5.md` | Record final shipped decisions |
| `docs/features/FEATURE_MAP.md` | Security-related blocks as needed |
| `docs/audit/CHANGELOG.md` | `v4.0.0` notes |

#### Scope

- CI: `pnpm audit --audit-level=high` (fail on high/critical).
- CI: PR secret-scan gate (e.g. gitleaks or equivalent already usable in Actions—pick one; scan diff/PR; **never** print secret values).
- Complete `docs/SECURITY.md` with headers/CSP, RLS/definer gates, rate limits, audit logs, webhook limits, env **name** inventory—**no values**.
- Docs parity for `v4.0.0`; `pnpm test:features` green.

#### Acceptance criteria

- [ ] CI status-check requires audit + secret-scan success.
- [ ] SECURITY.md committed without secrets; phase/FEATURE_MAP/CHANGELOG aligned.
- [ ] Owner sign-off checklist for `v4.0.0` documented.

#### Expected behavior (tests)

- Workflow jobs present; feature-map zero drift; optional audit fixture policy documented.

#### Business rules touched

- Supply-chain only.

#### Infra needed

- GitHub Actions only; no new runtime secrets required for the gate itself.

#### Risk / blast radius

- **Low–medium** (audit may require dependency bumps—keep minimal, no drive-by refactors).

---

## Build order

1. Owner explicit go-ahead after Phase 4 / `v3.0.0`.
2. **Wave 5A** — 5A.1 → 5A.2; 5A.3; then 5A.4 / 5A.5.
3. **Wave 5B** — 5B.1 + 5B.2 as hard gates; 5B.3; 5B.4 after 3G.1 baseline; **5B.5** last for sign-off.

Each Phase 5 PR branches off `shop-on-supabase` as `dev/p5-<wave><n>-...`. Sequential merges inside a wave.

---

## Testing note (CI triggers)

`.github/workflows/ci.yml` runs on pull requests and on pushes to `main`, `shop-on-supabase`, and `release/**`. Phase 5 PRs target `shop-on-supabase`. **5B.1** / **5B.2** / **5B.5** are blocked on green migrations + test-db + (after 5B.5) audit/secret-scan jobs.

---

## Merge gate

Phase 5 does **not** merge to `main` / cut `v4.0.0` until all of the following are true:

| Gate | Requirement |
| --- | --- |
| Owner approval | Status is **Approved (owner sign-off 2026-12-24)** for all 10 PRs; owner gave **explicit go-ahead** after Phase 4. |
| Phase 4 prerequisite | Phase 4 wrap + hosted migrations per [phase-4.md](phase-4.md). |
| CI green per PR | Including new audit + secret-scan jobs after **5B.5**. |
| Wave gating | `earthhitta auditor` signed each 5-PR wave. |
| RLS / definer | **5B.1** and **5B.2** green on whole DB including Phase 4 tables. |
| CSP | **5B.4** enforce mode validated against Checkout.js. |
| Docs | SECURITY.md + FEATURE_MAP + CHANGELOG + phase doc parity; **no secrets**. |
| Business rules | 19900 paise minimum; dummy prices untouched; never weaken RLS; skip leaked-password protection. |

---

## Path legend

| Draft name | Actual on `shop-on-supabase` |
| --- | --- |
| Service role module | `lib/supabase/service.ts` |
| Error helper | `lib/errors.ts` (`dbMessage`) |
| Redirect helper | `lib/navigation.ts` (`safeNext`) |
| Rate-limit precedent | `order_attempts` + `check_order_rate_limit` (`20261209200000_*`) |
| Customer notes (not audit) | Phase 3F `customer_notes` — distinct from `admin_audit_logs` |
| SECURITY.md | Created in 3G.1 (preferred) / completed in **5B.5** |

---

## References

- [phase-3.md](phase-3.md) (3G.1 / 3G.2 baselines)
- [phase-4.md](phase-4.md) (schema/routes this audit must cover)
- [TESTING_STRATEGY.md](../TESTING_STRATEGY.md)
- [AUTHENTICATION_AND_AUTHORIZATION.md](../AUTHENTICATION_AND_AUTHORIZATION.md)
- [OPERATIONS.md](../OPERATIONS.md)
- [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md)
- [FEATURE_MAP.md](../features/FEATURE_MAP.md)
