# Phase 4 — Razorpay, Shiprocket & Crons (`v3.0.0` major)

**Status:** Approved by owner (Raghav Rallan) on **2026-12-24** for all fifteen PRs across three waves. Spec (docs only). Queued to start **automatically once Phase 3 wraps**. Dev builds each PR against this document. The auditor (`earthhitta auditor`) reviews each PR against it and gates each 5-PR wave. The test monitor (`earthhitta test monitor`) turns the expected-behavior lists into tests. Auditor approval of the spec text is separate from this owner sign-off.

**Wave progress:** Not started. Waits for Phase 3 merge gate (all 35 PRs + hosted migrations + owner prod cutover rules as defined in [phase-3.md](phase-3.md)).

**Base branch:** `shop-on-supabase`

**Release alignment:** Targets `v3.0.0` major under devops Scheme A (`v1.0.0` live on `main` → Phase 2 finish → Phase 3 `v2.0.0` → **this phase `v3.0.0`**). Release-tagging and branch workflow live in [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md) and [OPERATIONS.md](../OPERATIONS.md)—this phase doc does not redefine them.

**Source of scope:** Payment capture recovery gaps, missing Razorpay refund/dispute surface, incomplete Shiprocket booking (login-per-call, no AWB assign / pickup / label / cancel / serviceability webhook), and Hobby-safe cron/queue reliability (stuck locks, flat 60s backoff, no heartbeats, no prune). Current behavior was confirmed against `app/api/razorpay/webhook/route.ts`, `lib/payments/{razorpay,open-checkout,pay-again}.ts`, `lib/delivery/shiprocket.ts`, `lib/ops/jobs.ts`, `lib/email/outbox.ts`, `lib/errors.ts`, `lib/navigation.ts`, `app/admin/operations/page.tsx`, `app/admin/orders/{detail.ts,[id]/page.tsx,actions.ts}`, `next.config.ts`, `.github/workflows/ci.yml`, `.env.example`, and `supabase/migrations/**` on `shop-on-supabase` (tip at branch time of this spec).

**Owner ask:** Docs writes `phase-4.md`. Owner signed off 2026-12-24 for all fifteen PRs, the [Locked Owner Decisions](#locked-owner-decisions), and the wave gating below. Each Dev PR branches off `shop-on-supabase` as `dev/p4-<wave><n>-...` (example: `dev/p4-4a1-razorpay-events-ledger`).

**Prerequisite:** Phase 3 must wrap (waves 3A–3G shipped into `shop-on-supabase`, CI green, hosted migration reconcile complete per Phase 3 merge gate) before Wave **4A** starts. Phase 4 **must not** re-build Phase 3 surfaces listed under [Zero-overlap baseline](#zero-overlap-baseline--what-phase-3-already-owns).

---

## Scope

Phase 4 is exactly **fifteen** PRs into `shop-on-supabase`, shipped in **three waves** (`4A`–`4C`, five PRs each). Inside a wave, PRs merge **sequentially**. Each completed wave is gated by `earthhitta auditor` before the next wave starts.

| Wave | Focus | PRs |
| --- | --- | --- |
| **4A** | Razorpay payments & refunds | 4A.1–4A.5 |
| **4B** | Shiprocket delivery end-to-end | 4B.1–4B.5 |
| **4C** | Crons, queues & ops reliability | 4C.1–4C.5 |

| PR | Branch prefix | Priority | Title |
| --- | --- | --- | --- |
| 4A.1 | `dev/p4-4a1-razorpay-events-ledger` | P0 | `razorpay_events` webhook ledger + paid-without-shipment recovery |
| 4A.2 | `dev/p4-4a2-reconcile-payments` | P0 | `reconcile_payments` cron (`POST /api/ops/reconcile` every 5m) |
| 4A.3 | `dev/p4-4a3-razorpay-refunds` | P0 | Razorpay Refund API + `order_refunds` + `refunded` / `partially_refunded` |
| 4A.4 | `dev/p4-4a4-late-capture-refund-queue` | P1 | Late-capture refund queue + 1-click admin approval on `/admin/orders/[id]` |
| 4A.5 | `dev/p4-4a5-payment-disputes-health` | P2 | `payment_disputes` + Payment & Webhook Health card on `/admin/operations` |
| 4B.1 | `dev/p4-4b1-shiprocket-token-serviceability` | P0 | `provider_tokens` JWT cache + `/api/delivery/serviceability` |
| 4B.2 | `dev/p4-4b2-shiprocket-booking-pipeline` | P0 | Full booking pipeline + `shipment_id` / `manifest_url` / `pickup_scheduled_at` + `label_url` |
| 4B.3 | `dev/p4-4b3-label-gst-invoice` | P1 | Admin label PDF + printable GST/tax invoice + optional `store_settings.gstin` |
| 4B.4 | `dev/p4-4b4-shiprocket-cancel-rto` | P1 | Shiprocket cancel/void on admin cancel + RTO desk alert banner |
| 4B.5 | `dev/p4-4b5-shiprocket-webhook-emails` | P1 | `POST /api/shiprocket/webhook` + `out_for_delivery` + OFD/delivered emails |
| 4C.1 | `dev/p4-4c1-reap-sweep` | P0 | `reap_stuck_queues()` + `sweep_paid_without_shipment()` every 5m |
| 4C.2 | `dev/p4-4c2-exponential-backoff` | P0 | Exponential backoff + Hobby-safe batch cap |
| 4C.3 | `dev/p4-4c3-cron-heartbeats` | P1 | `cron_heartbeats` + staleness alert strip on `/admin/operations` |
| 4C.4 | `dev/p4-4c4-dlq-pagination` | P1 | Dead-letter pagination/filter + bulk retry (AWB short-circuit) |
| 4C.5 | `dev/p4-4c5-prune-docs-parity` | P2 | Daily `prune_completed_queues()` + `v3.0.0` docs parity |

Hard constraints for every PR in this phase:

- Do not weaken RLS. Prefer narrow `SECURITY DEFINER` RPCs (fixed `search_path`, `PUBLIC` execute revoked) over broadening table policies.
- Admin-only mutations stay behind `requireAdmin()` in server actions and `is_admin()` in SQL.
- Minimum order remains `store_settings.minimum_order_cents` with migration default **19900** paise (₹199). Dummy / seed catalog prices stay untouched.
- Cron continues via Supabase `pg_cron` on **Vercel Hobby** (no always-on side workers; HTTP timeout budget ≤30s).
- Env var **names** only in docs and code comments—never values or secrets.
- Webhook + `reconcile_payments` remain the **sole** writers of `orders.payment_status = 'paid'` (Locked Owner Decision 1). Browser Checkout success handlers never write `paid`.
- Late-capture refunds on expired/cancelled orders use **1-click admin approval** on `/admin/orders/[id]`—never auto-refund (Locked Owner Decision 2).
- Include printable GST/tax invoice + optional `store_settings.gstin` in **4B.3** (Locked Owner Decision 3).
- Skip Supabase leaked-password protection (Pro feature).
- Never re-build Phase 3 surfaces listed under [Zero-overlap baseline](#zero-overlap-baseline--what-phase-3-already-owns).

## Explicit non-goals

- No dummy-price or seed-amount changes ([PRICING_FINDINGS.md](../PRICING_FINDINGS.md)).
- No Supabase leaked-password protection (Pro).
- Never weaken RLS.
- No secrets in code, docs, PRs, or chat (env **names** only).
- Stay on Vercel Hobby + Supabase `pg_cron`.
- No browser-side write of `orders.payment_status = 'paid'`.
- No automatic Razorpay refund on late capture (admin 1-click only).
- Do not replace Phase 3 `order_refund_notes` (manual ledger stays; `order_refunds` is the Razorpay API ledger).
- Do not replace Phase 3 ops Retry / Run-now, `email_outbox`, `return_requests`, pay-again, or Wave 3G baseline security/RLS work.

## Out of scope (not in the 15 PRs)

Anything not listed in the wave tables above stays out of Phase 4, including multi-warehouse inventory, marketplace connectors, pricing redesign, and the full-repo security/leak audit (that is [Phase 5](phase-5.md)).

---

## Locked Owner Decisions

Owner sign-off **2026-12-24** (Raghav Rallan). Each call below is **approved and locked**.

1. **Paid-status writers:** Webhook (`app/api/razorpay/webhook/route.ts`) + `reconcile_payments` (4A.2) remain the **sole** writers of `orders.payment_status = 'paid'`. Browser Razorpay Checkout (`lib/payments/open-checkout.ts` success handler) and pay-again resume paths never stamp `paid`. *Approved by owner 2026-12-24.*
2. **Late-capture refunds:** Expired/cancelled captured payments enter a refund queue and require **1-click admin approval** on `/admin/orders/[id]` (4A.4). No auto-refund. *Approved by owner 2026-12-24.*
3. **GST / tax invoice (4B.3):** Admin printable GST/tax invoice ships with optional nullable `store_settings.gstin`. Label PDFs stay admin-only (never customer-facing). *Approved by owner 2026-12-24.*

---

## Zero-overlap baseline — what Phase 3 already owns

Phase 4 **extends** these; it does **not** re-implement them:

| Phase 3 surface | Already shipped / specified | Phase 4 must not redo |
| --- | --- | --- |
| Ops Retry / Run-now | **3A.1** — `retryFailedOpsJob`, `runJobsNow`, payload order link on `/admin/operations` | Do not replace desk Retry/Run-now; **4C.4** only adds DLQ pagination + bulk retry on top |
| Ops diagnostics strip | **3A.5** — failed/queued/running counts | **4A.5** / **4C.3** add Payment Health + cron heartbeat strips beside it |
| Manual refund notes | **3A.3** — `order_refund_notes` (manual/out-of-band ledger; no Razorpay API) | Keep notes; **4A.3**/**4A.4** add `order_refunds` for API refunds |
| Returns | **3A.4** `mark_order_returned` + **3C.4** `return_requests` | **4B.4** keeps admin confirmation via `mark_order_returned` before stock restore; RTO banner only alerts |
| Transactional email | **3B** — `email_outbox`, Resend provider, `earthhitta-email-outbox`, hooks | **4B.5** only adds OFD/delivered templates via existing outbox enqueue |
| Pay-again | **3C.5** — `lib/payments/pay-again.ts`, `resumeOrderPayment`, `open-checkout.ts` | Reuse; never write `paid` from browser |
| Security headers / CSP | **3G.1** — baseline headers + **enforceable** CSP (shipped) | Phase 5 deepens; Phase 4 only adds what a new webhook/route requires |
| Phase 3 RLS audit | **3G.2** — Phase 3 tables/RPCs negative tests | Phase 5 covers whole DB including Phase 4 tables |

Standing rules (carry forward from Phases 2–3):

- ₹199 minimum = **19900** paise (`store_settings.minimum_order_cents`).
- Dummy / seed prices untouched.
- Vercel Hobby + Supabase `pg_cron` schedules only.
- Never weaken RLS.
- Skip leaked-password protection (Pro).
- Env var **names** only—never values.

---

## Current behavior anchors (do not guess)

Verified on `shop-on-supabase` at the time this spec was written. Paths marked **(new)** do not exist yet.

| Concern | Code today |
| --- | --- |
| Razorpay webhook | `app/api/razorpay/webhook/route.ts`: HMAC via `verifyRazorpayWebhook` (`x-razorpay-signature`); **no** `x-razorpay-event-id` ledger; `payment.captured` selects with `.neq("payment_status","paid")`, stamps `paid` + `razorpay_payment_id` only when `status='placed'`, then confirmation email + `enqueueShipment`. |
| Paid-without-shipment race | After paid update, if `enqueueShipment` throws, webhook returns **500**. Razorpay retries; fetch again uses `.neq("payment_status","paid")` → empty → **400** "Order not found or already paid" → **`book_shipment` never re-queued**. |
| Late capture | `status === 'expired'` or race to cancelled/expired → `console.error` with `REFUND REQUIRED` + **400** JSON; **no** persisted refund queue row. |
| Browser paid write | `lib/payments/open-checkout.ts` success handler only calls `onSuccess()` (redirect); **does not** write `payment_status`. Checkout/pay-again rely on webhook. |
| Razorpay client | `lib/payments/razorpay.ts`: `createRazorpayOrder`, `verifyRazorpayPayment`, `verifyRazorpayWebhook`, `razorpayConfigured`. **No** Refund API, **no** Orders fetch for reconcile. |
| Pay-again | `lib/payments/pay-again.ts` + `resumeOrderPayment` in `app/checkout/actions.ts` (Phase 3C.5)—reuses `razorpay_order_id`, zero stock change. |
| Shiprocket client | `lib/delivery/shiprocket.ts`: `token()` hits `/auth/login` **on every call**; `createShiprocketOrder` → `/orders/create/adhoc` only; `shiprocketTrack` → `/courier/track/awb/{awb}`. No JWT cache, no serviceability, no AWB assign / pickup / label / cancel. |
| Booking job | `lib/ops/jobs.ts` `bookShipment`: paid+placed gate, AWB short-circuit via `existingShipmentAwb`, upserts `shipments` (`provider_order_id`, `awb`, `courier`, `status`), enqueues `sync_tracking` + `shipment_booked` email. Does **not** persist `label_url` (column exists unused). |
| `shipments` schema | `20261207233000_operations.sql`: `label_url` already present; status CHECK = `queued\|booked\|in_transit\|delivered\|returned\|cancelled\|failed` (**no** `out_for_delivery`); **no** `shipment_id`, `manifest_url`, `pickup_scheduled_at`. |
| `payment_status` CHECK | `unpaid\|paid\|failed` only (`20261207233000_operations.sql`). Admin type `AdminPaymentStatus` in `app/admin/orders/detail.ts` matches. |
| Revenue rule | `isPaidRevenueOrder` in `app/admin/desk.ts`: `payment_status = 'paid'` AND `status <> 'cancelled'` AND `returned_at` null. `product_units_sold` SQL matches paid/non-cancelled. |
| Ops retry backoff | `runOpsJobs` / `runEmailOutboxBatch`: flat **60s** `run_after`; max 5 attempts; claim batch default/max **10**. |
| Stuck locks | `ops_jobs.status='running'` + `locked_at`; `email_outbox.status='processing'`. **No** stale-lock reaper today. |
| Cron jobs | `earthhitta-ops-jobs` (`* * * * *` → `POST /api/ops/jobs`, 30s timeout); `earthhitta-expire-stale-orders` (`*/15` → SQL `expire_stale_orders()`); `earthhitta-email-outbox` (every minute → `POST /api/ops/email`). Vault secret **names**: `earthhitta_site_url`, `earthhitta_cron_secret`. |
| Expiry window | `expire_stale_orders` expires `placed` + `unpaid\|failed` older than **30 minutes** (stock restore). Missed webhook on a captured-but-still-unpaid row can be expired at 30m—**4A.2** closes that hole. |
| Ops desk | `app/admin/operations/page.tsx`: delivery queue, jobs table (payload link, Retry, Run now), diagnostics strip (3A.1/3A.5). **No** Payment Health card, **no** cron heartbeats, **no** DLQ pagination. |
| Order detail | `app/admin/orders/[id]/page.tsx` + helpers in `app/admin/orders/detail.ts`; refund notes (**3A.3**); return confirm (**3A.4**). **No** Razorpay refund trigger, **no** label download, **no** GST invoice. |
| `dbMessage` | `lib/errors.ts`: `P0001` returns **raw** `error.message` to callers. |
| `safeNext` | `lib/navigation.ts`: rejects non-`/` start, `//`, and `\`; further fuzz cases are Phase 5. |
| Env example | `.env.example` lists Razorpay/Shiprocket/`JOBS_SECRET`/`CRON_SECRET` names; **missing** `EMAIL_*` / `RESEND_*` (documented in SUPABASE_CONFIGURATION; sync is Phase **5A.1**). |
| Security headers | Phase **3G.1** shipped enforceable CSP + security headers via `lib/security-headers.ts` / `next.config.ts` `headers()`; `vercel.json` remains ignoreCommand / deployment allowlist. Phase 5 deepens (regression tests / tighter directives). |
| `store_settings.gstin` | **Does not exist** yet (added in **4B.3**). |

---

## Dependency order (wave gating)

| Gate | Blocks |
| --- | --- |
| Phase 3 wrap (3A–3G + hosted migrations per Phase 3 merge gate) | Entire Phase 4 |
| **4A.1** (event ledger + paid-without-shipment fix) | **4A.2**, **4A.5** (health card reads ledger), **4C.1** sweep (complements recovery) |
| **4A.3** (Refund API + `order_refunds` + status CHECK) | **4A.4** (late-capture admin refund trigger) |
| **4B.1** (token cache) | **4B.2**–**4B.5** (all Shiprocket HTTP) |
| **4B.2** (booking pipeline + shipment columns) | **4B.3** (label download), **4B.4** (cancel uses provider ids), **4B.5** (status machine) |
| **4C.1** (reaper + sweep) | **4C.3** (heartbeats for new crons) |
| **4C.2** (backoff + batch cap) | Should land before heavy DLQ bulk retry load in **4C.4** |
| All Phase 4 tables/RPCs | Documented for Phase **5** RLS/definer gates (not rebuilt here) |

Preferred merge cadence: finish a wave’s P0s before starting the next wave’s P0s when they share payment/shipment tables. Sequential PRs inside each wave. `earthhitta auditor` signs each 5-PR wave before the next wave opens.

---

## Wave 4A — Razorpay Payments & Refunds (PRs 1–5)

### PR 4A.1 — `razorpay_events` webhook ledger + paid-without-shipment recovery

**Branch:** `dev/p4-4a1-razorpay-events-ledger`

**Priority:** P0

#### Problem and value

There is no durable idempotency ledger for Razorpay webhook deliveries. Worse: when `payment.captured` marks an order `paid` and then `enqueueShipment` fails, the handler returns 500; on Razorpay retry the select uses `.neq("payment_status","paid")`, returns 400, and **never re-queues `book_shipment`**—leaving a paid order with no shipment job.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/api/razorpay/webhook/route.ts` | Capture / fail handlers; paid→`enqueueShipment` race |
| `lib/ops/jobs.ts` (`enqueueShipment`) | Upsert `shipments` + `enqueue_ops_job('book_shipment')` |
| New migration | `razorpay_events` **(new)** |
| `lib/payments/razorpay.ts` | Signature verify (unchanged contract) |

#### Scope

- Table `razorpay_events`: at minimum `event_id` (unique, from `x-razorpay-event-id`), `event_type`, `razorpay_order_id`, `razorpay_payment_id`, `order_id`, `payload` (jsonb, redacted of secrets), `processing_status`, `last_error`, `created_at`, `processed_at`. Admin-select RLS only; service-role writes.
- Deduplicate on `x-razorpay-event-id` before side effects; duplicate delivery returns 200 with no second paid write / no second email.
- **Paid-without-shipment recovery:** if order is already `paid` and has no claimable `book_shipment` / no shipment AWB, webhook (or a dedicated recovery helper called from the already-paid path) must call `enqueueShipment` (or equivalent) instead of 400. Prefer returning 200 after successful re-queue so Razorpay stops retrying.
- Still refuse late capture on `expired` / `cancelled` with refund-required signal (persistence of that queue is **4A.4**).
- Sole paid writer remains this webhook path (+ later **4A.2**)—never browser.

#### Acceptance criteria

- [ ] Duplicate `x-razorpay-event-id` does not double-stamp `paid` or double-enqueue confirmation email.
- [ ] Paid order whose `enqueueShipment` failed is recovered on retry (or via explicit already-paid branch) and gets a `book_shipment` job without clearing `paid`.
- [ ] Anon/customer cannot select `razorpay_events`.
- [ ] Docs: DATABASE_SCHEMA, OPERATIONS, FEATURE_MAP, CHANGELOG; env **names** only.

#### Expected behavior (tests)

- Dedupe: same event id → single paid write / single confirmation enqueue.
- Recovery: fixture paid + no awb + no queued `book_shipment` → recovery enqueues job; response not 400-already-paid dead-end.
- Signature failure still 400; missing event id policy documented (reject or synthesize stable hash—pick one in PR, test it).
- RLS denials on `razorpay_events`.

#### Business rules touched

- Webhook remains a sole `paid` writer (Owner decision 1). Paid-only booking unchanged.

#### Infra needed

- **1 new migration** + RLS. Existing env **names**: `RAZORPAY_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`. No new secrets required for ledger itself.

#### Risk / blast radius

- **High** commerce (payment + shipment enqueue). Mistaken 200 on unverified events is unacceptable—signature check stays first.

---

### PR 4A.2 — `reconcile_payments` cron (`POST /api/ops/reconcile` every 5m)

**Branch:** `dev/p4-4a2-reconcile-payments`

**Priority:** P0

#### Problem and value

If Razorpay captures a payment but the webhook is delayed/missed, `expire_stale_orders` can expire a still-`unpaid`/`failed` `placed` order at **30 minutes** even though money was captured—creating a refund-required incident and lost fulfillment.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/api/ops/reconcile/route.ts` | **(new)** bearer runner |
| `lib/payments/razorpay.ts` | Add Orders/Payments fetch helpers for reconcile |
| `lib/payments/reconcile.ts` | **(new)** scan + apply paid via same invariants as webhook |
| `expire_stale_orders` | Context: 30m unpaid/failed expiry |
| New migration | `reconcile_payments` helpers / pg_cron `earthhitta-reconcile-payments` **(new)** |

#### Scope

- Bearer-protected `POST /api/ops/reconcile` (`CRON_SECRET` and/or `JOBS_SECRET`—match ops jobs precedent; document chosen gate).
- Scan open `placed` orders with non-null `razorpay_order_id` and `payment_status in ('unpaid','failed')` (bounded batch for Hobby).
- Fetch Razorpay order/payment status; when captured + amount/currency match, stamp `paid` + `razorpay_payment_id` **only** through the shared paid-writer helper (same checks as webhook: INR, amount, not cancelled/expired).
- Enqueue confirmation email (idempotent) + `enqueueShipment` after paid stamp.
- `pg_cron` job `earthhitta-reconcile-payments` every **5 minutes**, vault secret **names** `earthhitta_site_url` / `earthhitta_cron_secret`, `timeout_milliseconds := 30000`.
- Never mark `paid` from the browser; never expire a row this cron just paid in the same tick without shipment enqueue attempt.

#### Acceptance criteria

- [ ] Captured Razorpay order with local `unpaid` becomes `paid` and gets `book_shipment` queued.
- [ ] Amount/currency mismatch refused; cancelled/expired not stamped paid (refund path stays **4A.4**).
- [ ] Missing/bad bearer → 401; Hobby batch stays inside 30s budget.
- [ ] Docs: OPERATIONS, SUPABASE_CONFIGURATION (cron **names**), FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Happy reconcile → paid + shipment enqueue + idempotent confirmation key.
- Mismatch / expired / cancelled → no paid write.
- 401 without bearer; batch clamp.

#### Business rules touched

- Sole `paid` writers = webhook + reconcile (Owner decision 1). 30m expiry must not beat a captured payment once reconcile lands.

#### Infra needed

- **1 new migration** (pg_cron schedule). Env **names**: `CRON_SECRET` / `JOBS_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`.

#### Risk / blast radius

- **High** commerce (can mark paid). Must share invariants with webhook.

---

### PR 4A.3 — Razorpay Refund API + `order_refunds` + refunded statuses

**Branch:** `dev/p4-4a3-razorpay-refunds`

**Priority:** P0

#### Problem and value

Phase 3 only has manual `order_refund_notes`. There is no Razorpay Refund API client, no `order_refunds` table, and `payment_status` cannot express `refunded` / `partially_refunded`. Revenue helpers would keep counting refunded orders as paid revenue.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `lib/payments/razorpay.ts` | Add refund create/fetch client |
| New migration | `order_refunds`; expand `orders.payment_status` CHECK; webhook refund handlers |
| `app/api/razorpay/webhook/route.ts` | Handle `refund.processed` / `refund.failed` |
| `app/admin/desk.ts` (`isPaidRevenueOrder`) | Exclude refunded / partially_refunded from revenue |
| `app/admin/orders/detail.ts` | Extend `AdminPaymentStatus` |
| `product_units_sold` / desk aggregates | Align with revenue rule |

#### Scope

- `createRazorpayRefund` (and fetch if needed) in `lib/payments/razorpay.ts` using existing key env **names**.
- Table `order_refunds`: `id`, `order_id`, `razorpay_payment_id`, `razorpay_refund_id` (unique), `amount_paise`, `status` (`queued\|processed\|failed`), `reason`, `created_by`, `created_at`, `processed_at`, etc. Admin-select RLS; service-role / admin RPC writes.
- Expand `orders.payment_status` CHECK to include `'refunded'` and `'partially_refunded'` (keep `unpaid|paid|failed`).
- Webhook handlers for `refund.processed` / `refund.failed` with event-ledger dedupe (**4A.1**).
- Align `isPaidRevenueOrder` (and SQL mirrors such as `product_units_sold`) so `refunded` / `partially_refunded` are **not** counted as paid revenue (document partial rule: exclude both, or count only non-refunded remainder—**default: exclude both from revenue** unless owner revises).
- Do **not** remove `order_refund_notes`; notes remain the out-of-band ledger.

#### Acceptance criteria

- [ ] Refund API success persists `order_refunds` and updates `payment_status` appropriately (full → `refunded`; partial → `partially_refunded`).
- [ ] `isPaidRevenueOrder` false for refunded / partially_refunded.
- [ ] Anon/customer denied on `order_refunds`; duplicate `razorpay_refund_id` idempotent.
- [ ] Docs: DATABASE_SCHEMA, BUSINESS_LOGIC, OPERATIONS, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

**test:db:** CHECK accepts new statuses; RLS denials; revenue exclusion.

**test:features:** `isPaidRevenueOrder` matrix includes refunded statuses; webhook refund handlers idempotent via event ledger.

#### Business rules touched

- Revenue exclusion; paid cancel still refused; manual notes remain valid alongside API refunds.

#### Infra needed

- **1 new migration**. Env **names**: existing Razorpay keys. No new secret names required.

#### Risk / blast radius

- **High** commerce + money movement. Partial refund math must not over-refund.

---

### PR 4A.4 — Late-capture refund queue + 1-click admin approval

**Branch:** `dev/p4-4a4-late-capture-refund-queue`

**Priority:** P1

#### Problem and value

Late `payment.captured` on `expired` / `cancelled` only logs `REFUND REQUIRED` and returns 400—operators have no durable queue or 1-click trigger on `/admin/orders/[id]`.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/api/razorpay/webhook/route.ts` | Expired/cancelled capture branches |
| `app/admin/orders/[id]/page.tsx` + `app/admin/orders/actions.ts` | 1-click approve refund UI/action |
| `app/admin/orders/detail.ts` | Surface queue state / payment ids |
| `order_refunds` / refund client | From **4A.3** |
| Optional migration | Late-capture queue columns or status on `order_refunds` **(new if needed)** |

#### Scope

- On late capture, **persist** a refund-needed record (prefer `order_refunds` row with status `queued` + reason `late_capture`, or a dedicated queue table—document choice in PR) including `order_id`, `razorpay_payment_id`, `amount_paise`. Still return a non-500 response strategy that does not leave Razorpay retrying forever once persisted (document: 200 after durable enqueue vs 400—prefer **200 after durable persist** so retries do not storm).
- Admin order detail: show late-capture refund needed + **1-click** “Approve Razorpay refund” behind `requireAdmin()` + confirm control.
- Click calls Refund API (**4A.3**); never auto-refund without admin click (Owner decision 2).
- Keep `order_refund_notes` available for out-of-band commentary.

#### Acceptance criteria

- [ ] Late capture persists a visible queue row on `/admin/orders/[id]`.
- [ ] 1-click admin refund succeeds once; second click is idempotent / no double refund.
- [ ] Non-admin denied; no auto-refund without click.
- [ ] Docs: APPLICATION_WORKFLOWS, BUSINESS_LOGIC, PAGE_INVENTORY, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Webhook late-capture → durable row; admin approve → refund API once; non-admin denied; duplicate approve safe.

#### Business rules touched

- Owner decision 2 (no auto-refund). Stock already restored by expiry/cancel paths—refund does not re-touch stock.

#### Infra needed

- Builds on **4A.3**. Possible small migration for queue metadata.

#### Risk / blast radius

- **High** (money). Confirm UI + idempotency mandatory.

---

### PR 4A.5 — `payment_disputes` + Payment & Webhook Health card

**Branch:** `dev/p4-4a5-payment-disputes-health`

**Priority:** P2

#### Problem and value

Chargebacks/disputes have no table or webhook handlers, and `/admin/operations` has no payment/webhook health visibility.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| New migration | `payment_disputes` **(new)** |
| `app/api/razorpay/webhook/route.ts` | `payment.dispute.*` handlers |
| `app/admin/operations/page.tsx` | Payment & Webhook Health card |
| `razorpay_events` | From **4A.1** (counts / latest errors) |

#### Scope

- `payment_disputes` table (order/payment ids, dispute id unique, status, amount, payload summary, timestamps). Admin-select RLS.
- Webhook handlers for `payment.dispute.*` with event-ledger dedupe.
- Read-only **Payment & Webhook Health** card on `/admin/operations`: recent event success/fail counts, latest refund-required / dispute, reconcile hint—**no secrets**, no raw payloads with PII in the card.

#### Acceptance criteria

- [ ] Dispute webhook upserts one row per dispute id; admin can see it on operations (summary) and/or order detail.
- [ ] Health card renders without secrets; non-admin denied page remains via `requireAdmin()`.
- [ ] Docs: PAGE_INVENTORY, DATABASE_SCHEMA, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Dispute upsert idempotent; RLS denials; health card fixtures omit secrets.

#### Business rules touched

- None beyond visibility; stock/revenue rules unchanged until a future owner decision ties disputes to refunds.

#### Infra needed

- **1 new migration**.

#### Risk / blast radius

- **Medium** (PII in dispute payloads—store minimally, admin-only).

---

## Wave 4B — Shiprocket Delivery End-to-End (PRs 6–10)

### PR 4B.1 — `provider_tokens` Shiprocket JWT cache + serviceability API

**Branch:** `dev/p4-4b1-shiprocket-token-serviceability`

**Priority:** P0

#### Problem and value

`lib/delivery/shiprocket.ts` `token()` calls `/auth/login` on **every** book/track call. Checkout has no pincode serviceability/ETA check before payment.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `lib/delivery/shiprocket.ts` | Replace per-call login with cached token |
| New migration | `provider_tokens` **(new)** |
| `app/api/delivery/serviceability/route.ts` | **(new)** |
| Checkout UI | `components/storefront/checkout-form.tsx` / cart—call serviceability |

#### Scope

- Table `provider_tokens` (provider key, access token ciphertext or vault-backed reference, `expires_at`, `updated_at`). Service-role only; **no** anon/authenticated select. Prefer encrypt-at-rest or store only in a service-role table with RLS denying all client roles.
- Cache Shiprocket JWT (~10-day TTL) with a **safe refresh buffer** (e.g. refresh when &lt;24h remain—document exact buffer in PR).
- `GET`/`POST /api/delivery/serviceability` for pincode (+ optional weight/cod flags); rate-limit friendly; returns ETA/serviceable boolean without leaking provider errors raw to clients.
- Checkout shows non-serviceable pincode before Razorpay opens.

#### Acceptance criteria

- [ ] Second Shiprocket call within TTL does not hit `/auth/login`.
- [ ] Non-serviceable pincode blocks or warns before Checkout open (document UX choice; prefer block place when not serviceable).
- [ ] Client roles cannot read `provider_tokens`.
- [ ] Docs: OPERATIONS, APPLICATION_WORKFLOWS, FEATURE_MAP, CHANGELOG; env **names** only (`SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_PICKUP_LOCATION`).

#### Expected behavior (tests)

- Token cache hit/miss/refresh buffer; serviceability happy/fail; RLS denials.

#### Business rules touched

- ₹199 min and stock reservation unchanged; serviceability is an additional checkout gate.

#### Infra needed

- **1 new migration**. Existing Shiprocket env **names**.

#### Risk / blast radius

- **Medium** (credentials handling). Never log password or raw JWT.

---

### PR 4B.2 — Full Shiprocket booking pipeline + shipment columns

**Branch:** `dev/p4-4b2-shiprocket-booking-pipeline`

**Priority:** P0

#### Problem and value

Booking stops at `/orders/create/adhoc`. AWB assign, pickup, and label generation are missing; `label_url` exists on `shipments` but is never set; `shipment_id` / `manifest_url` / `pickup_scheduled_at` columns are absent.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `lib/delivery/shiprocket.ts` | Add assign AWB, generate pickup, generate label APIs |
| `lib/ops/jobs.ts` (`bookShipment`) | Orchestrate full pipeline; persist new fields |
| New migration | Add `shipment_id`, `manifest_url`, `pickup_scheduled_at` on `shipments`; ensure `label_url` written |

#### Scope

- Pipeline: `/orders/create/adhoc` → `/courier/assign/awb` → `/courier/generate/pickup` → `/courier/generate/label` (use token cache from **4B.1**).
- Migration adding `shipment_id`, `manifest_url`, `pickup_scheduled_at` to `shipments`; persist `label_url` from label API.
- **Never** expose `label_url` / manifest to customers (account tracking stays AWB/courier/status only via existing owner shipment RPC).
- Keep AWB short-circuit idempotency (`existingShipmentAwb`) so retries do not double-create.

#### Acceptance criteria

- [ ] Successful book persists AWB + `shipment_id` + `label_url` (+ pickup timestamp when returned).
- [ ] Retry with existing AWB does not call create/adhoc again.
- [ ] Customer account APIs do not return `label_url`.
- [ ] Docs: DATABASE_SCHEMA, OPERATIONS, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Pipeline success persists fields; AWB short-circuit; failure marks job retry/failed without partial double-book; customer select excludes label.

#### Business rules touched

- Paid-only booking; phone ≥10 digits; currency INR—unchanged.

#### Infra needed

- **1 new migration**. Depends on **4B.1**.

#### Risk / blast radius

- **High** (courier side effects). Idempotency is mandatory.

---

### PR 4B.3 — Admin shipping label PDF + printable GST/tax invoice + `gstin`

**Branch:** `dev/p4-4b3-label-gst-invoice`

**Priority:** P1

#### Problem and value

Operators cannot download the Shiprocket label from the desk, and there is no printable GST/tax invoice. `store_settings` has no `gstin`.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/admin/orders/[id]/page.tsx` | Label download + invoice print |
| `app/admin/orders/detail.ts` | Select `label_url` / invoice fields (admin only) |
| `app/admin/settings` + `saveSettings` / `settingsFormSchema` | Optional GSTIN editor |
| New migration | `store_settings.gstin` nullable **(new)** |
| Pack slip print styles | Extend existing print stylesheet from Phase 2 PR4 |

#### Scope

- Admin-only control to download/open shipping label PDF via `label_url` (or proxy download if remote URL requires auth—never expose to customers).
- Printable **GST/tax invoice** on order detail (order lines, tax_cents, seller GSTIN when set).
- Nullable `store_settings.gstin` column + settings field (Owner decision 3). Empty GSTIN still allows invoice print with GSTIN omitted.
- `currency` remains non-writable.

#### Acceptance criteria

- [ ] Admin can download label when `label_url` present; customer cannot.
- [ ] Invoice print includes line items + tax; shows GSTIN when configured.
- [ ] Docs: PAGE_INVENTORY, DATABASE_SCHEMA, BUSINESS_LOGIC, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Admin label/invoice visible; non-admin denied; gstin null vs set rendering.

#### Business rules touched

- Owner decision 3. Dummy prices untouched; invoice uses order snapshot amounts.

#### Infra needed

- **1 new migration** (`gstin`). Depends on **4B.2** for `label_url` population.

#### Risk / blast radius

- **Low–medium** (PII on invoice—admin/print only).

---

### PR 4B.4 — Shiprocket cancel/void + RTO desk alert banner

**Branch:** `dev/p4-4b4-shiprocket-cancel-rto`

**Priority:** P1

#### Problem and value

Admin/customer cancel does not void the Shiprocket shipment via HTTP. RTO only flips `shipments.status='returned'` in `syncTracking` / `shipmentStatus` with no desk banner; stock still correctly waits on `mark_order_returned` (**3A.4**).

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `lib/delivery/shiprocket.ts` | Cancel/void API |
| `app/admin/actions.ts` (`cancelOrderAction`) | After successful `cancel_order`, best-effort provider cancel |
| `lib/ops/jobs.ts` (`shipmentStatus` / `syncTracking`) | RTO detection (already maps return/RTO → `returned`) |
| `app/admin/orders/page.tsx` / `app/admin/operations/page.tsx` | RTO alert banner |
| `mark_order_returned` | Unchanged confirmation gate |

#### Scope

- On admin cancel of an order that has a Shiprocket `provider_order_id` / AWB, call cancel/void HTTP API (best-effort; never unblock local cancel success if provider fails—record `last_error`).
- RTO banner on `/admin/orders` and `/admin/operations` listing shipments in `returned` awaiting `orders.returned_at` null confirmation.
- **Keep** admin confirmation via `mark_order_returned` before stock restore (Phase 3 rule)—banner alerts only.

#### Acceptance criteria

- [ ] Cancel with AWB attempts provider void; local cancel RPC rules unchanged (paid cancel still refused).
- [ ] RTO banner lists returned-not-confirmed orders; confirming return clears them from the banner.
- [ ] Docs: OPERATIONS, PAGE_INVENTORY, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Provider cancel invoked once; paid cancel still refused; banner fixture; `mark_order_returned` still required for stock.

#### Business rules touched

- RTO stock restore only after `mark_order_returned` (Phase 3 Owner decision 5)—unchanged.

#### Infra needed

- Depends on **4B.1**/**4B.2**. No required migration if banner is query-only.

#### Risk / blast radius

- **Medium** (provider cancel misfire). Local source of truth remains Postgres RPCs.

---

### PR 4B.5 — Shiprocket webhook + `out_for_delivery` + customer emails

**Branch:** `dev/p4-4b5-shiprocket-webhook-emails`

**Priority:** P1

#### Problem and value

Tracking relies on polled `sync_tracking` jobs only. There is no Shiprocket webhook, no `out_for_delivery` status, and no OFD/delivered customer emails.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/api/shiprocket/webhook/route.ts` | **(new)** |
| New migration | Expand `shipments.status` CHECK with `out_for_delivery` |
| `lib/ops/jobs.ts` (`shipmentStatus`) | Map OFD |
| `lib/email/hooks.ts` + `templates.ts` | `order_out_for_delivery`, `order_delivered` via `email_outbox` |
| `.env.example` / SUPABASE_CONFIGURATION | Env **name** `SHIPROCKET_WEBHOOK_SECRET` |

#### Scope

- `POST /api/shiprocket/webhook` verified via `SHIPROCKET_WEBHOOK_SECRET` (HMAC or shared-secret header—document exact scheme in PR; constant-time compare).
- Expand status CHECK to include `out_for_delivery`; update mapper.
- Enqueue `order_out_for_delivery` and `order_delivered` through existing `email_outbox` (idempotency keys `order:{id}:out_for_delivery` / `order:{id}:delivered`); best-effort; never break webhook 200 after durable status write.
- RTO via webhook still only sets `returned`—stock restore still needs `mark_order_returned`.

#### Acceptance criteria

- [ ] Bad secret → 401/400; good webhook updates status once (idempotent).
- [ ] OFD/delivered each enqueue ≤1 email; admin-only shipment columns unchanged for customers.
- [ ] Docs: OPERATIONS, APPLICATION_WORKFLOWS, FEATURE_MAP, CHANGELOG; env **name** `SHIPROCKET_WEBHOOK_SECRET`.

#### Expected behavior (tests)

- Auth failure; status transitions including `out_for_delivery`; email idempotency; RTO does not restore stock.

#### Business rules touched

- Email pipeline reuse (Phase 3B). Customer never sees `label_url`.

#### Infra needed

- **1 new migration** (CHECK expand). New env **name**: `SHIPROCKET_WEBHOOK_SECRET`.

#### Risk / blast radius

- **Medium** (spoofed webhooks if secret weak—require secret; no paid writes here).

---

## Wave 4C — Crons, Queues & Ops Reliability (PRs 11–15)

### PR 4C.1 — `reap_stuck_queues()` + `sweep_paid_without_shipment()`

**Branch:** `dev/p4-4c1-reap-sweep`

**Priority:** P0

#### Problem and value

`ops_jobs` rows can sit `running` with stale `locked_at`, and `email_outbox` can sit `processing`, forever if a worker dies mid-batch. Paid-without-shipment can also linger if webhook recovery (**4A.1**) was missed before deploy.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| New migration | `reap_stuck_queues()`, `sweep_paid_without_shipment()`, pg_cron schedules |
| `lib/ops/jobs.ts` / `lib/email/outbox.ts` | Optional TS wrappers / HTTP triggers if needed |
| `app/api/ops/**` | Optional bearer endpoints if sweep is HTTP-driven |

#### Scope

- `reap_stuck_queues()`: re-queue `ops_jobs.status='running'` and `email_outbox.status='processing'` with `locked_at`/claim age **&gt;5 minutes** back to `queued` with safe `run_after` (do not increment attempts past cap incorrectly—document contract).
- `sweep_paid_without_shipment()`: find `payment_status='paid'` + `status='placed'` lacking AWB / lacking active `book_shipment`, call `enqueueShipment` idempotently.
- Schedule both via `pg_cron` every **5 minutes** (SQL-direct and/or HTTP—match existing vault secret **names**; 30s timeout if HTTP).

#### Acceptance criteria

- [ ] Stuck running/processing &gt;5m becomes claimable again.
- [ ] Paid-without-shipment sweep enqueues at most one active `book_shipment` per order (AWB short-circuit respected).
- [ ] Docs: OPERATIONS, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

**test:db:** reaper restores claimable rows; sweep idempotent with existing AWB.

#### Business rules touched

- Complements **4A.1** recovery; does not write `paid`.

#### Infra needed

- **1 new migration** + cron job **names** (e.g. `earthhitta-reap-stuck-queues`, `earthhitta-sweep-paid-without-shipment`).

#### Risk / blast radius

- **Medium** (double-claim if reaper too aggressive—5m threshold + SKIP LOCKED patterns).

---

### PR 4C.2 — Exponential backoff + Hobby-safe batch cap

**Branch:** `dev/p4-4c2-exponential-backoff`

**Priority:** P0

#### Problem and value

`ops_jobs` and `email_outbox` use a flat **60s** retry (`runOpsJobs` / `EMAIL_OUTBOX_RETRY_MS`). Under provider outages this thrashes; under load, batch 10 may exceed Hobby time.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `lib/ops/jobs.ts` (`runOpsJobs`) | Flat `60_000` backoff |
| `lib/email/outbox.ts` (`EMAIL_OUTBOX_RETRY_MS`, `nextEmailOutboxAfterFailure`) | Flat 60s |
| Claim RPCs / runners | Batch defaults |
| Tests | `tests/features/email-outbox-*.test.ts`, ops job tests |

#### Scope

- Replace flat 60s with exponential backoff **`1m, 2m, 4m, 8m, 16m`** based on attempts (cap at 16m); still fail at 5 attempts.
- Hobby-safe batch cap: **default 5**, **max 10**, with a **20s** execution budget inside the **30s** `pg_cron` HTTP timeout (stop claiming/processing when budget exhausted).
- Keep AWB short-circuit and email attempt increment contracts intact.

#### Acceptance criteria

- [ ] Attempt 1 failure schedules ~1m; attempt 4 → ~8m; attempt 5 → `failed`.
- [ ] Runner stops within ~20s budget even if more queued work remains.
- [ ] Docs: OPERATIONS, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Backoff schedule unit tests; batch default 5 / max 10; budget short-circuit.

#### Business rules touched

- Retry semantics only; no commerce rule changes.

#### Infra needed

- None required (code + possibly claim RPC tweak). No new secrets.

#### Risk / blast radius

- **Low–medium** (slower retries during outages—intentional).

---

### PR 4C.3 — `cron_heartbeats` + staleness alert strip

**Branch:** `dev/p4-4c3-cron-heartbeats`

**Priority:** P1

#### Problem and value

Operators cannot see whether `earthhitta-ops-jobs`, `earthhitta-email-outbox`, `earthhitta-expire-stale-orders`, or Phase 4 crons last succeeded.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| New migration | `cron_heartbeats` **(new)** |
| `app/api/ops/jobs/route.ts`, `app/api/ops/email/route.ts`, reconcile/sweep runners | Upsert heartbeat |
| `expire_stale_orders` path | Heartbeat from SQL or wrapper |
| `app/admin/operations/page.tsx` | Staleness alert strip |

#### Scope

- Table `cron_heartbeats(job_name primary key, last_started_at, last_finished_at, last_status, last_duration_ms, last_error, meta jsonb)`. Admin-select RLS; service-role writes.
- Record heartbeats for: `earthhitta-ops-jobs`, `earthhitta-email-outbox`, `earthhitta-expire-stale-orders`, plus Phase 4 crons (`earthhitta-reconcile-payments`, reap/sweep jobs).
- Staleness alert strip on `/admin/operations` when last success older than job-specific SLO (document: e.g. ops/email &gt;3m, expire &gt;20m, reconcile &gt;10m).

#### Acceptance criteria

- [ ] Each listed cron updates heartbeat on run; strip shows stale jobs without secrets.
- [ ] Anon/customer cannot select heartbeats.
- [ ] Docs: PAGE_INVENTORY, OPERATIONS, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Heartbeat upsert; RLS denials; staleness fixture true/false.

#### Business rules touched

- None.

#### Infra needed

- **1 new migration**.

#### Risk / blast radius

- **Low**.

---

### PR 4C.4 — Dead-letter pagination/filter + bulk retry (AWB short-circuit)

**Branch:** `dev/p4-4c4-dlq-pagination`

**Priority:** P1

#### Problem and value

`/admin/operations` lists only the latest 12 jobs with single-row Retry. Failed floods are hard to triage; bulk retry must not double-create Shiprocket bookings.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/admin/operations/page.tsx` | Pagination + filters |
| `app/admin/operations/job-actions.ts` | Bulk retry |
| `lib/ops/jobs.ts` (`retryFailedOpsJob`) | Reuse AWB short-circuit (`skipped_awb`) |

#### Scope

- Paginate/filter dead-letter (`status=failed`) by kind / time / order id query.
- Bulk retry selected failed jobs; each row uses existing `retryFailedOpsJob` so **AWB short-circuit** marks `done` without re-book.
- Preserve 3A.1 single Retry / Run-now behaviors.

#### Acceptance criteria

- [ ] Filter+page works; bulk retry requeues failed rows; rows with AWB skip re-book.
- [ ] Non-admin denied.
- [ ] Docs: PAGE_INVENTORY, FEATURE_MAP, CHANGELOG.

#### Expected behavior (tests)

- Pagination helpers; bulk retry with/without AWB; non-admin denied.

#### Business rules touched

- AWB idempotency (Phase 3A.1)—unchanged contract.

#### Infra needed

- None.

#### Risk / blast radius

- **Medium** if AWB guard skipped—must reuse `retryFailedOpsJob`.

---

### PR 4C.5 — Daily `prune_completed_queues()` + `v3.0.0` docs parity

**Branch:** `dev/p4-4c5-prune-docs-parity`

**Priority:** P2

#### Problem and value

`ops_jobs` / `email_outbox` `done`/`sent` rows grow without bound on Hobby-adjacent Postgres. Release docs must match shipped Phase 4 before tagging `v3.0.0`.

#### Affected code paths (real)

| Path | Role |
| --- | --- |
| New migration | `prune_completed_queues()` + daily pg_cron |
| `docs/phases/phase-4.md` | Record final shipped decisions |
| `docs/features/FEATURE_MAP.md` | Blocks for new Phase 4 features (owned by shipping PRs / this parity PR) |
| `docs/audit/CHANGELOG.md` / OPERATIONS / DATABASE_SCHEMA | Parity |
| `tests/check-feature-map.mjs` | Zero drift |

#### Scope

- Daily prune of `ops_jobs` rows in `done` and `email_outbox` rows in `sent` older than **30 days**.
- **Preserve** `failed` rows, `order_refunds`, `payment_disputes`, `razorpay_events`, `cron_heartbeats`, refund notes, and other audit records.
- Docs parity pass for `v3.0.0` (no secrets); `pnpm test:features` green.

#### Acceptance criteria

- [ ] Prune deletes only eligible done/sent &gt;30d; failed/refunds/disputes untouched.
- [ ] FEATURE_MAP + phase doc reflect shipped code; `pnpm test:features` green.
- [ ] Docs: CHANGELOG / OPERATIONS / DATABASE_SCHEMA as touched.

#### Expected behavior (tests)

**test:db:** prune keeps failed + refunds; deletes old sent/done.

**test:features:** feature-map check zero drift.

#### Business rules touched

- Retention only; no checkout changes.

#### Infra needed

- **1 new migration** + cron **name** (e.g. `earthhitta-prune-completed-queues` daily).

#### Risk / blast radius

- **Low** if preserve filters are correct; **high** if prune is too broad—write tests first.

---

## Build order

1. **Wave 4A** after Phase 3 wrap — 4A.1 → 4A.2; 4A.3 → 4A.4; 4A.5 after 4A.1.
2. **Wave 4B** after auditor gates 4A — 4B.1 → 4B.2 → 4B.3/4B.4/4B.5.
3. **Wave 4C** — 4C.1 + 4C.2 early; 4C.3 after new crons exist; 4C.4 after backoff; 4C.5 last for `v3.0.0` parity.

Each Phase 4 PR branches off `shop-on-supabase` as `dev/p4-<wave><n>-...`. Sequential merges inside a wave. Do not open parallel merges that edit the same RPC/webhook without rebasing onto the previous merged PR.

---

## Testing note (CI triggers)

`.github/workflows/ci.yml` runs on pull requests and on pushes to `main`, `shop-on-supabase`, and `release/**`. Phase 4 Dev PRs should target `shop-on-supabase` so `lint`, `typecheck`, `build`, `test-features`, `migrations`, and `test-db` all run. Commerce/payment PRs (**4A.1–4A.4**, **4B.2**, **4C.1**) are blocked on green `test-db` where schema/RPC changes land.

---

## Merge gate

Phase 4 does **not** merge to `main` / cut `v3.0.0` until all of the following are true:

| Gate | Requirement |
| --- | --- |
| Owner approval | Status is **Approved (owner sign-off 2026-12-24)** for all 15 PRs; Locked Owner Decisions above. |
| Phase 3 prerequisite | Phase 3 wrap complete per [phase-3.md](phase-3.md) merge gate. |
| Hosted migrations | Every Phase 4 migration applied on **hosted** Supabase; **devops confirms**. |
| Owner yes for prod | Owner explicitly yes’s production cutover / `main` merge / `v3.0.0` tag. |
| CI green per PR | Per [TESTING_STRATEGY.md](../TESTING_STRATEGY.md) / `.github/workflows/ci.yml`. |
| Wave gating | `earthhitta auditor` signed each 5-PR wave. |
| Spec compliance | Diff matches this phase doc’s scope for that PR id; non-goals absent. |
| Docs | FEATURE_MAP / workflows / page inventory / DATABASE_SCHEMA / BUSINESS_LOGIC / OPERATIONS / CHANGELOG as touched. |
| Security | No weakened RLS; no secrets in docs/commits; paid writers remain webhook + reconcile only. |
| Business rules | 19900 paise minimum; dummy prices untouched; no browser `paid` write; no auto late-capture refund; RTO still needs `mark_order_returned`. |

---

## Path legend (repo vs draft names)

| Draft / roadmap name | Actual on `shop-on-supabase` |
| --- | --- |
| `app/admin/orders/[id]/detail.ts` | Helpers live in **`app/admin/orders/detail.ts`** (imported by `[id]/page.tsx`) |
| Razorpay order HTTP route | **Does not exist** — create/resume via `app/checkout/actions.ts` + `lib/payments/{razorpay,pay-again,open-checkout}.ts` |
| Shiprocket token helper | `token()` private in `lib/delivery/shiprocket.ts` (per-call login today) |
| Ops desk actions | `app/admin/operations/actions.ts` + `app/admin/operations/job-actions.ts` |
| Refund notes vs API refunds | `order_refund_notes` (3A.3 manual) vs `order_refunds` (4A.3 API) |
| Label column | `shipments.label_url` already exists; population is **4B.2** |

---

## References

- [phase-3.md](phase-3.md) (prerequisite; zero-overlap surfaces)
- [phase-5.md](phase-5.md) (full-repo security audit after this phase)
- [OPERATIONS.md](../OPERATIONS.md) (payments, shipments, expiry, crons)
- [BUSINESS_LOGIC.md](../BUSINESS_LOGIC.md)
- [DATABASE_SCHEMA.md](../DATABASE_SCHEMA.md)
- [FEATURE_MAP.md](../features/FEATURE_MAP.md)
- [TESTING_STRATEGY.md](../TESTING_STRATEGY.md)
- [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md)
- [ADMIN_ROADMAP.md](../audit/ADMIN_ROADMAP.md)
