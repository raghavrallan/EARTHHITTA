# Phase 1 — Admin desk enhancements

**Status:** Spec (docs only). Dev builds five PRs against this document. The auditor reviews each PR against it. The test monitor turns the expected-behavior lists into tests.

**Base branch:** `shop-on-supabase`

**Source of scope:** [docs/audit/ADMIN_ROADMAP.md](../audit/ADMIN_ROADMAP.md) (bugs B1–B10 and enhancements 3.1, 3.2, 3.4, 3.13). Current behavior was confirmed against `app/admin/**`, `lib/**`, and `supabase/migrations/**` on `shop-on-supabase`.

**Owner ask (approved):** Docs writes `phase-1.md`, then Dev builds the five PRs listed below.

---

## Scope

Phase 1 is exactly five PRs into `shop-on-supabase`:

| PR | Title | Roadmap items |
| --- | --- | --- |
| 1 | P0 admin bugs B1–B5 | ADMIN_ROADMAP bugs table B1–B5; sections 1.1–1.5 |
| 2 | P1 admin bugs B6–B10 | ADMIN_ROADMAP bugs table B6–B10; sections 1.6–1.10 |
| 3 | Low-stock alert + order search + CSV export | sections 3.1, 3.2 (and the `?stock=low` link from 2.2) |
| 4 | Review moderation | section 3.4 |
| 5 | Product image upload to Supabase Storage | section 3.13 |

Hard constraints for every PR in this phase:

- Do not weaken RLS. Prefer existing RPCs (`fulfill_order`, `cancel_order`, `delete_review`, `set_customer_role`, `enqueue_ops_job`) over new direct table writes that bypass them.
- Admin-only mutations stay behind `requireAdmin()` in server actions and `is_admin()` in SQL.
- Minimum order remains `store_settings.minimum_order_cents` with migration default **19900** paise (₹199). This phase does not change checkout math.
- Stock reservation on `place_order`, restore on `cancel_order` / `expire_stale_orders`, and paid-order refund refusal stay as the SQL already encodes them unless a PR below explicitly changes a desk or RPC edge (PR1 B3 only).
- Cron continues via Supabase `pg_cron` (Vercel Hobby has no reliable long-running cron). Env var **names** only in docs and code comments—never values or secrets.
- Catalog prices stay seed placeholders. No price redesign in Phase 1.

## Out of scope

Anything in ADMIN_ROADMAP that is not in the five PRs above is out of Phase 1, including:

- P1 flow items beyond B10: filter retention / Expired filter (1.11), phone layout (1.12), unlabeled controls (1.13), jobs retry (1.16)
- P2 items: Asia/Kolkata reporting window (1.14), admin error boundary (1.15), settings sanctuary copy (2.3), customer→orders link (2.4), image preview-only (2.5), journal/SEO date columns (2.6), delivery status vocabulary (2.7)
- New features not listed: pack-slip order page (2.1 / 3.5), manual refund notes (3.3), newsletter list (3.6), customer notes (3.7), stock ledger (3.8), returns (3.9), bulk edit (3.10), discount codes (3.11), home content editors (3.12)
- Razorpay refund API, Shiprocket contract changes, pricing / INR seed amount decisions ([PRICING_FINDINGS.md](../PRICING_FINDINGS.md))

---

## Current behavior anchors (do not guess)

| Concern | Code today |
| --- | --- |
| Orders list columns | `app/admin/orders/page.tsx` selects `id, email, full_name, phone, city, status, payment_status, total_cents, created_at` and does **not** render `email`. No `line1` / `region` / `postal_code`. |
| Fulfill / Cancel UI | Same page: when `orderIsPlaced(order.status)` (`lib/account.ts`), both buttons render. Confirm copy does not name the customer. |
| Fulfill / Cancel actions | `fulfillOrderAction` / `cancelOrderAction` in `app/admin/actions.ts` call RPCs and on failure `notice("/admin/orders", error.message)` (raw Postgres text). |
| `fulfill_order` | `supabase/migrations/20261210020000_admin_security_fixes.sql`: admin only; status must be `placed`; `payment_status` must be `paid`. |
| `cancel_order` | `supabase/migrations/20261209180000_checkout_hardening.sql`: owner or admin; status `placed`; refuses `payment_status = paid`; refuses if any `shipments` row exists; restores stock then sets `cancelled`. |
| Queue shipment | `app/admin/operations/page.tsx` loads latest 12 orders of any status; `queueShipment` in `app/admin/operations/actions.ts` updates phone via service client, then `enqueueShipment` in `lib/ops/jobs.ts` upserts `shipments` with `status: queued` **before** booking. |
| Dashboard figures | `dashboardFigures`, `unitsSold`, `customerOrderStats` in `app/admin/desk.ts` treat “active” as `status !== "cancelled"` (includes unpaid, failed, expired). |
| Journal `published_at` | `saveJournal` in `app/admin/actions.ts` sets `published_at: parsed.data.published ? new Date().toISOString() : null` on every save. Public lists order by `published_at` (`lib/queries/content.ts`, `lib/queries/home.ts`). |
| SEO save | `saveSeo` upserts on submitted `path` only; no original-path key; no delete action. |
| Product / essay validation errors | Zod failures → generic “Check the formulation/essay fields.”; product DB errors → “slug may already exist.” `notice()` strips query params (`q`, `edit`, draft). |
| Role change | UI: `setRole` + `roleChangeAllowed` (hides self). RPC: `set_customer_role` in `20261210030000_admin_audit_complete.sql` blocks all self changes and last-admin demotion. No confirm dialog. |
| Desk search / lists | In-memory `matchesQuery` after full fetch. Order `qFields` omit order `id`. `supabase/config.jsonc` `api.max_rows` is 1000. |
| Sign out | `signOut` in `app/auth/actions.ts`. `app/admin/desk-chrome.tsx` shows name/email only—no sign-out control. |
| Reviews | Table `product_reviews`; `delete_review` / `list_reviews` in `20261206180000_earthhitta.sql`. No `/admin/reviews` route ([PAGE_INVENTORY.md](../PAGE_INVENTORY.md)). |
| Images | URL paste; `validateImageUrl` in `lib/validation.ts` requires HTTPS and host in `{ lh3.googleusercontent.com }` ∪ hostname of `NEXT_PUBLIC_SUPABASE_URL`. `next.config.ts` allows `/storage/v1/object/public/**`. No bucket is created in migrations; `supabase/config.jsonc` storage buckets remain commented. |
| Minimum order | Column default / seed **19900** paise in `20261210000000_minimum_order_value.sql`; enforced inside `place_order`; editable via `/admin/settings` → `saveSettings`. |
| Expiry cron | `expire_stale_orders` + schedules in `20261209200000_idempotency_expiry_rate_limit.sql` and `20261210050000_schedule_ops_crons.sql` (`earthhitta-expire-stale-orders`, `earthhitta-ops-jobs`). |

---

## PR 1 — P0 admin bugs B1–B5

**Priority:** P0

### Problem

Daily packing and reporting are wrong or blocked: the packer cannot see the address; Fulfill and Cancel are offered when the RPCs will reject; Queue shipment creates a shipment row that then blocks cancel; revenue includes unpaid and expired orders; editing a published essay rewrites `published_at` and reorders the public journal.

### Affected code paths (real)

| Bug | Paths |
| --- | --- |
| B1 | `app/admin/orders/page.tsx` (select + table); account pack layout reference `app/account/orders/[id]/page.tsx` |
| B2 | `app/admin/orders/page.tsx`; `fulfillOrderAction` / `cancelOrderAction` in `app/admin/actions.ts`; RPCs `fulfill_order`, `cancel_order` (leave SQL guards in place); success redirect via `notice()` |
| B3 | `app/admin/operations/page.tsx`; `queueShipment` in `app/admin/operations/actions.ts`; `enqueueShipment` / `bookShipment` in `lib/ops/jobs.ts`; Razorpay webhook caller `app/api/razorpay/webhook/route.ts` (after marking paid, calls `enqueueShipment`); `cancel_order` shipment existence check |
| B4 | `app/admin/page.tsx`; `dashboardFigures`, `unitsSold`, `customerOrderStats` in `app/admin/desk.ts`; copy that says “Excludes cancelled” |
| B5 | `saveJournal` in `app/admin/actions.ts`; readers `lib/queries/content.ts`, `lib/queries/home.ts` |

### Scope

- **B1:** Show street (`line1`), region, postal code, and email on the orders desk (widen the select; render columns or a compact address cell). Show shipment status so a `queued` row is not labeled airway bill **None** as if nothing happened. Prefer extending the list in this PR; a dedicated `/admin/orders/[id]` pack page is out of Phase 1 (roadmap 2.1).
- **B2:** Hide Fulfill unless `payment_status === "paid"` and status is `placed`. Hide Cancel when payment is `paid` **or** a **blocking shipment** exists (definition below—must stay aligned with the chosen B3 option so the desk and `cancel_order` agree). Put customer name (and short order id if shown) in confirm copy. Map known RPC exception text to short desk sentences; never show raw `error.message` for those paths. After a successful fulfill or cancel, the orders list must show the new status and a success notice **without a second manual reload** (ADMIN_ROADMAP 1.2: paid fulfill committed while the immediate response still looked Placed with both buttons).
- **B3:** Offer Queue shipment only for orders that are `placed` and `paid`. Require confirm. Fix the cancel-blocker with one owner-chosen approach (Open question 1). Both options must keep the paid-cancel / refund rule (`cancel_order` refuses `payment_status = 'paid'` first—`20261209180000_checkout_hardening.sql`):
  - **(a)** Delay the `shipments` upsert until Shiprocket booking succeeds inside `bookShipment` / `enqueueShipment`. Still enqueue the `book_shipment` job from both the desk `queueShipment` path and the Razorpay webhook (`app/api/razorpay/webhook/route.ts`); option (a) must **not** stop the webhook from queueing that job after payment capture. Until a row exists, cancel is not shipment-blocked. **Existing pre-booking rows:** today’s `enqueueShipment` already upserts `status: queued` with no `awb` before booking (`lib/ops/jobs.ts`). Those rows (and any that later become `failed` with null `awb` after `job.attempts >= 5` in `runOpsJobs`) still block today’s `cancel_order`. Expected behavior under option (a): either (a1) treat those existing unpaid `queued`/`failed` + null-`awb` rows as **non-blocking** under the same definition as option (b) until a real booking row appears, or (a2) a one-off data cleanup that removes unpaid `queued`/`failed` + null-`awb` shipment rows. **Do not invent a migration in this docs PR.** Any hosted cleanup (a2) needs the owner’s explicit yes before Dev runs it on hosted. Paid shipment rows stay.
  - **(b)** Teach `cancel_order` to allow cancel only when **all** of: status is `placed`, `payment_status <> 'paid'`, and the only shipment (if any) has `awb is null` and `status in ('queued', 'failed')`. Include `failed` because after the max booking attempts (`job.attempts >= 5` in `runOpsJobs`, `lib/ops/jobs.ts`) the shipment is set to `status = 'failed'` (awb usually still null), and `bookShipment` rejects unpaid orders—so a mistaken unpaid queue can end `failed`+null `awb` and would otherwise re-block cancel. Paid orders must still be refused even when their shipment is `queued`/`failed` + null `awb` (post-webhook waiting state is `queued` + null `awb` after `enqueueShipment`).
  - Do not weaken payment checks inside `bookShipment`.
- **Blocking shipment (desk UI + tests):** `public.shipments` columns from `20261207233000_operations.sql`: `status` ∈ `queued` | `booked` | `in_transit` | `delivered` | `returned` | `cancelled` | `failed`; `awb` nullable. Attempt limit that produces `failed`: five (`attempts >= 5` in `runOpsJobs`).
  - **If B3 option (a):** going forward, any new post-booking `shipments` row is blocking. For rows that already exist from the old pre-booking upsert, apply (a1) or (a2) above so unpaid `queued`/`failed` + null `awb` no longer blocks cancel; paid rows remain blocking.
  - **If B3 option (b):** a shipment is **non-blocking** only when `awb is null` and `status in ('queued', 'failed')`. It is **blocking** when `awb is not null` or `status` is any of `booked` | `in_transit` | `delivered` | `returned` | `cancelled`. Only unpaid orders may cancel under the non-blocking exception.
- **B4:** Money and units-sold figures count only orders with `payment_status = 'paid'` and `status <> 'cancelled'` (and not `expired` as revenue—expired rows are unpaid by construction after `expire_stale_orders`). Keep a separate “awaiting payment” / unpaid-placed count. Align card copy with the new definition. Update `tests/features/admin-desk.test.ts` and FEATURE_MAP assertion in the same PR.
- **B5:** Set `published_at` only when an essay transitions from unpublished to published. Edits to an already-published essay keep the existing timestamp. Unpublishing clears or nulls `published_at` consistently with insert/update paths.

### Acceptance criteria

- [ ] Orders desk shows address fields and email for each row loaded.
- [ ] Fulfill is absent for unpaid / non-placed rows; Cancel is absent for paid rows and rows with a blocking shipment (per definition above).
- [ ] After fulfill or cancel succeeds, the same response/navigation shows a success notice and the row’s new status (no second manual reload to trust the list).
- [ ] Unpaid fulfill and illegal cancel never surface raw Postgres exceptions in the notice banner.
- [ ] Queue shipment is not offered on unpaid, cancelled, expired, or fulfilled orders.
- [ ] After the chosen B3 fix, an **unpaid** order that only had a mistaken desk queue (`queued` or `failed`, null `awb`) can still be cancelled from the desk; a **paid** order with the same shipment shape cannot. Under option (a), that outcome comes from (a1) non-blocking treatment or (a2) owner-approved hosted cleanup—not from silently deleting hosted rows.
- [ ] Dashboard revenue / average / units sold / customer spend exclude unpaid and expired totals; cancelled remain excluded.
- [ ] Saving a published essay without changing publish state does not change `published_at`.
- [ ] Docs updated: `docs/BUGS.md` (mark fixed), `docs/audit/ISSUES_AND_RESOLUTIONS.md`, `docs/APPLICATION_WORKFLOWS.md` / `docs/BUSINESS_LOGIC.md` / `docs/features/FEATURE_MAP.md` for the new revenue and cancel/fulfill UI rules, `docs/audit/CHANGELOG.md`.

### Expected behavior (tests)

Turn each bullet into an assertion. Prefer **`pnpm test:features`** (`tests/features/admin-desk.test.ts`, and journal tests if publish helpers are extracted) for pure helpers; use **`pnpm test:db`** (`tests/commerce.mjs`) when the assertion needs RPC + stock + shipment rows.

**test:features**

- `dashboardFigures` with mixed unpaid placed, paid fulfilled, cancelled, and expired: revenue and active money counts include only paid non-cancelled; unpaid and expired contribute 0 to revenue.
- `unitsSold` ignores lines on unpaid/expired/cancelled orders under the new rule.
- `customerOrderStats.spentCents` / `orderCount` follow the same paid rule (or document the chosen split if count stays “non-cancelled” while spend is paid-only—see Open questions).
- Journal helper (if extracted): first publish sets `published_at`; second save with `published: true` preserves prior ISO timestamp; unpublish → null.
- Cancel-visibility helper (if extracted): unpaid + no shipment → show Cancel; unpaid + blocking shipment → hide; unpaid + non-blocking (`queued` or `failed` + null `awb`) under option (b) → show; paid (any shipment) → hide.
- After a successful fulfill/cancel action path, the redirected orders URL includes a success `notice` and the rendered status is no longer `placed` for that order id (no stale Placed + both buttons).

**test:db**

- `fulfill_order` still rejects unpaid (regression).
- `cancel_order` still rejects paid orders (regression), including **paid + `shipments.status = 'queued'` + `awb` null**: refused, stock unchanged.
- Under B3 option (a): unpaid order with no `shipments` row can cancel; once a post-booking shipment row exists, cancel is refused. For a pre-existing unpaid `queued`/`failed` + null-`awb` row, cancel succeeds after (a1) or (a2); paid shipment rows stay blocking / untouched by cleanup.
- Under B3 option (b): unpaid + only `queued` + null `awb` → cancel succeeds, stock restored, order not left `placed`; unpaid + only `failed` + null `awb` (the shape after `attempts >= 5`) → same success path; unpaid + `booked` (or any non-null `awb`) → cancel refused; paid + `queued` + null `awb` → still refused, stock unchanged; paid + `failed` + null `awb` → still refused, stock unchanged.
- Option (a) regression: webhook/`enqueueShipment` still creates a `book_shipment` job after payment without requiring a cancel-blocking row before booking succeeds (assert job kind / payload `orderId`).

### Business rules touched

- Order state transitions: UI must match `fulfill_order` / `cancel_order` (placed → fulfilled only when paid; placed → cancelled restores stock; paid cancel refused; refunds remain out of band).
- Stock reservation/release unchanged except cancel path if B3 option (b) allows unpaid cancel past a non-blocking `queued`/`failed` + null-`awb` row (paid cancel / refund rule stays).
- Admin-only: fulfill remains `is_admin()`; queue shipment remains `requireAdmin()` + service client for phone/jobs; webhook still service-role after capture.
- **B3 risk note:** option (b) without the unpaid gate would cancel paid post-webhook orders (`queued`, null `awb`); the unpaid restriction is mandatory. Omitting `failed` from the non-blocking set would leave unpaid mistaken queues stuck after `runOpsJobs` marks the shipment failed.
- ₹199 minimum (19900 paise): not changed in this PR.
- RLS: no policy changes expected.

### Infra needed

- Option (b): a **new** migration that replaces `cancel_order` (never edit old migration files; new file under `supabase/migrations/`). Option (a): code change to delay the pre-booking upsert; if Raghav picks **(a1)**, a **new** migration that replaces `cancel_order` with the same unpaid + null-`awb` + `status in ('queued','failed')` predicate as option (b); if **(a2)**, optional hosted data cleanup only after Raghav approves—this docs PR does not write those migrations. Raghav picks (a) vs (b) and, when (a), (a1) vs (a2) in Open question 1 before Dev starts PR1.
- No new env vars. No new storage. Cron unchanged (`pg_cron` jobs already scheduled).

### Risk / blast radius

- **B3** is Commerce: wrong cancel/shipment interaction can strand stock or allow cancel after courier booking. Keep `bookShipment` paid+placed guards.
- **B4** changes numbers operators already saw; FEATURE_MAP and admin-desk tests will fail until updated—update them in the same PR.
- **B1–B2, B5** are Read / Content with low blast radius if RPC guards stay.

---

## PR 2 — P1 admin bugs B6–B10

**Priority:** P1

### Problem

SEO renames duplicate paths; formulation/essay failures hide the real reason and drop the draft; promoting an admin is one click; desk lists silently truncate at PostgREST `max_rows` and order search cannot find an order id; the desk has no Sign out.

### Affected code paths (real)

| Bug | Paths |
| --- | --- |
| B6 | `saveSeo` in `app/admin/actions.ts`; `app/admin/seo/page.tsx`; table `seo_entries` |
| B7 | `saveProduct` / `saveJournal` in `app/admin/actions.ts`; schemas in `lib/validation.ts`; `notice()` redirect behavior; archive via `setProductListed` |
| B8 | `app/admin/customers/page.tsx`; `setRole`; `set_customer_role` RPC (do not weaken) |
| B9 | `app/admin/products/page.tsx`, `orders/page.tsx`, `customers/page.tsx`, `page.tsx` (dashboard); `matchesQuery` / `qFields` in `app/admin/desk.ts` + orders page; `supabase/config.jsonc` `api.max_rows` |
| B10 | `app/admin/desk-chrome.tsx`; reuse `signOut` from `app/auth/actions.ts` |

### Scope

- **B6:** Update by original path (hidden field or delete-old+insert). Add delete with confirm. Do not leave stale paths after rename.
- **B7:** Surface first Zod issue message. Map unique-violation on `products.slug` to the slug sentence; other DB errors → generic save failure (not the slug sentence). Reopen dialog / preserve submitted values (query params or equivalent). Confirm before archive (`setProductListed` with `published: false`). Keep `validateImageUrl` host allow-list.
- **B8:** Confirm dialog naming the person and the target role. Keep `roleChangeAllowed` and RPC self / last-admin guards.
- **B9:** Page desk lists (or query with range) so results are not silently truncated at 1000. Filter `q` in the query where practical. Add order `id` to order search fields. Empty state must say when a filter/search is active. Aggregating units sold in SQL is in scope for this bug if the products page still loads every `order_items` row.
- **B10:** Sign out control in desk chrome calling existing `signOut`.

Overlap note: PR3 also ships CSV / richer order search UX. This PR must at least make order id searchable and stop silent truncation; PR3 builds CSV and low-stock alert on top.

### Acceptance criteria

- [ ] Renaming an SEO path does not leave the old path row.
- [ ] SEO delete removes the row after confirm.
- [ ] Invalid formulation image host returns the Zod host message (or first Zod message), not only “Check the formulation fields.”
- [ ] Duplicate slug still gets the slug-specific sentence; other DB failures do not.
- [ ] Failed save does not permanently discard the typed draft.
- [ ] Archive asks for confirmation.
- [ ] Role change asks for confirmation naming the customer.
- [ ] Order search by full or partial uuid/id finds the row.
- [ ] Lists that would exceed `max_rows` either page or show an explicit “more rows” / incomplete warning—never silent omission.
- [ ] Desk header can sign the admin out.
- [ ] Docs: BUGS / ISSUES_AND_RESOLUTIONS / PAGE_INVENTORY / APPLICATION_WORKFLOWS / CHANGELOG as touched.

### Expected behavior (tests)

**test:features** (`tests/features/admin-desk.test.ts`, `formulations-dialog.test.ts`, `validation.test.ts`, seo schema tests)

- `matchesQuery` / order field helper includes order id.
- `orderStatusParam` unchanged unless this PR also touches it (it should not add `expired`—that is 1.11, out of Phase 1).
- `seoFormSchema` still requires path starting with `/`.
- Product image Zod message still rejects non-allow-listed hosts.
- `roleChangeAllowed` still false for self.

**test:db**

- Admin can update/delete `seo_entries` under RLS; customer cannot (if not already covered, add).
- `set_customer_role` still rejects self-change and last-admin demotion (regression).

### Business rules touched

- Admin-only SEO writes (existing RLS).
- Admin role changes: UI confirm only; SQL guards unchanged.
- Auth session: sign out clears desk session cookie the same way as the shop account menu.
- RLS never weakened.

### Infra needed

- No migration required unless pagination forces a SQL aggregate for units sold (optional RPC or view—owner/dev choice; list under Open questions if introducing a new function).
- Env: none new.
- Cron: none.

### Risk / blast radius

- **B9** Read risk: a bad page filter can hide orders—empty states must mention active filters.
- **B6** Content: stale SEO paths confuse public metadata until deleted.
- **B10** Auth session only.

---

## PR 3 — Low-stock alert + order search + CSV export

**Priority:** P1

### Problem

Low stock is visible on the dashboard then disappears when the operator leaves. Order support quotes the order id from the account page; the desk search and export story is incomplete for the accountant.

### Affected code paths (real)

- Low stock today: `store_settings.low_stock_threshold`; `atOrUnderStock` in `app/admin/desk.ts`; Low mark in `app/admin/desk-ui.tsx`; dashboard list in `app/admin/page.tsx` linking to `/admin/products` without a stock filter; formulations table in `app/admin/products/page.tsx`.
- Orders search / filter: `app/admin/orders/page.tsx`, `matchesQuery`, `orderStatusParam`.
- Settings threshold editor: `app/admin/settings/page.tsx`, `saveSettings`.
- Nav badge pattern: `app/admin/layout.tsx` + `DeskFrame` in `app/admin/desk-chrome.tsx`.

### Scope

- **Low-stock alert (roadmap 3.1 + 2.2):** Badge on Formulations when `atOrUnderStock` is non-empty. Dashboard low-stock links use `/admin/products?stock=low` (or equivalent) filtered with `atOrUnderStock`, not `?q=`.
- **Order search + CSV (roadmap 3.2):** Ensure id search works (if PR2 already added id to `qFields`, verify and extend). **Required** date filter on `/admin/orders` using `from` / `to` (`YYYY-MM-DD`; dashboard already has dates). Each blank (or invalid) end is open on its own side—not `dashboardRange`’s 30-day default (Open question 9, resolved 2026-12-10): both blank/invalid → no date limit (full packing list); `from` set and `to` blank → from that day onward (no upper bound); `to` set and `from` blank → up to and including that day (no lower bound); both set and valid → reuse `windowBounds` and limit `created_at`. An invalid day string counts as blank for that end only. Same rule in the UI, CSV export, and tests. **Known code gap (not the spec):** #23 at `213cf4a` currently returns `null` from `ordersDateWindow` (`app/admin/desk.ts:80-84`) when either end is blank, so it drops a one-sided date; that is being fixed in #23. CSV download of the **currently filtered** on-screen rows (status + `q` + date bounds when set) with pack-relevant columns (date, name, email, phone, address fields, items, total, payment, status, airway bill). Read-only; `requireAdmin()`.

### Acceptance criteria

- [ ] Formulations nav (or section chrome) shows a low-stock badge when any product stock ≤ threshold.
- [ ] `/admin/products?stock=low` shows only at-or-under-threshold rows.
- [ ] Orders can be found by id (regression if PR2 shipped first).
- [ ] Orders page accepts `from` / `to`; each blank/invalid end is open on its own side (both blank → no date limit; only `from` → onward; only `to` → through that day; both valid → `windowBounds`); invalid day strings count as blank for that end only—same rule in UI, CSV, and tests.
- [ ] CSV export matches the filtered set (including the date window when set) and includes the columns above.
- [ ] Export and badge remain admin-gated.
- [ ] Docs: PAGE_INVENTORY, APPLICATION_WORKFLOWS, FEATURE_MAP, CHANGELOG.

### Expected behavior (tests)

**test:features**

- `atOrUnderStock` includes stock equal to threshold (already true—keep).
- Helper that builds CSV rows: given fixture orders, output contains header + escaped fields; unpaid rows appear only if they are in the filtered input set.
- Query helper: `stock=low` filter predicate.
- Date window helper (each blank/invalid end open on its own side; AC and tests stay aligned):
  - both `from` and `to` blank or invalid → no date limit (all fixture rows remain).
  - `from` set, `to` blank/invalid → rows from that day onward (no upper bound).
  - `to` set, `from` blank/invalid → rows up to and including that day (no lower bound).
  - both set and valid covering one day among fixtures spanning two days → only in-window rows remain (reuse `windowBounds`); swap if `from` > `to`.
  - an invalid day string on one end alone behaves like blank for that end only.

**test:db**

- Usually not required unless CSV generation moves into an RPC. Prefer features tests.

### Business rules touched

- Low-stock threshold remains settings-driven; default seed behavior unchanged.
- No stock mutation in this PR.
- Admin-only read of PII in CSV (email, phone, address).

### Infra needed

- None required (no migration, no bucket, no new env vars).
- Do not add Vercel cron for alerts; badge is request-time only. Email alerts are explicitly out of scope (no mailer in repo).

### Risk / blast radius

- Read / PII: CSV is personal data—keep behind admin session; no public route.
- Badge count queries must use the admin client and must not bypass RLS.

---

## PR 4 — Review moderation

**Priority:** P1

### Problem

Reviews appear on product pages and home reflections via `list_reviews`. The only admin removal path today is SQL / RPC from a client that is not exposed on the desk.

### Affected code paths (real)

- Schema / RPC: `product_reviews`, `submit_review`, `delete_review`, `list_reviews` in `supabase/migrations/20261206180000_earthhitta.sql`
- RLS: `reviews_select_own` (owner or admin select); DML via RPC grants to `authenticated`
- Storefront: `components/storefront/review-form.tsx`, product page, `lib/queries/home.ts` (`list_reviews`)
- Desk: **no** reviews screen in `app/admin/**` or PAGE_INVENTORY

### Scope

- New admin page (suggested `/admin/reviews`) listing recent reviews: product name, rating, body/excerpt, reviewer, created_at.
- Delete action calls **`delete_review`** RPC only (admin session). Confirm dialog naming product/reviewer.
- Link from desk nav (`desk-chrome.tsx` groups).
- Do not add a direct `from("product_reviews").delete()` that skips the RPC.
- Do not change who may submit reviews.

### Acceptance criteria

- [ ] Admin can list reviews on the desk.
- [ ] Admin can delete a review after confirm; it disappears from `list_reviews` / product page.
- [ ] Non-admin cannot use the desk action (`requireAdmin()`).
- [ ] Customer-authored delete rules unchanged.
- [ ] Docs: PAGE_INVENTORY, APPLICATION_WORKFLOWS, FEATURE_MAP (new or extended feature block), AUTH if nav/auth notes need it, BUGS if tracked, CHANGELOG.

### Expected behavior (tests)

**test:features**

- Validation of any new form schema (review id required).
- Nav/path helpers if added.

**test:db** (`tests/commerce.mjs` or a focused admin RPC section)

- As admin: `delete_review` removes row.
- As other customer: cannot delete someone else’s review (existing RPC behavior).
- After delete, `list_reviews` no longer returns that id.

### Business rules touched

- Review visibility: public list still from `list_reviews`; moderation is delete, not a new “hidden” flag (unless owner chooses a soft-hide—see Open questions).
- Admin-only desk UI; RPC already allows author **or** admin.
- RLS never weakened; no new anon grants.

### Infra needed

- No migration if using existing `delete_review`. Soft-hide would need a column + migration—owner call.
- Env: none.
- Cron: none.

### Risk / blast radius

- Low. Wrong UI delete that skips RPC would be the failure mode—forbid it in review.
- Home reflections and product pages revalidate after delete (`revalidatePath`).

---

## PR 5 — Product image upload to Supabase Storage

**Priority:** P2 in roadmap; Phase 1 still ships it as the fifth PR after the desk bugs and moderation.

### Problem

Formulation (and essay) images are URL paste only. Seed data uses Google hosts. Operators need upload into project storage with an HTTPS public URL that still passes `validateImageUrl`.

### Affected code paths (real)

- `components/admin/formulation-dialog.tsx` (and journal editor image fields)
- `saveProduct` / `saveJournal` + `validateImageUrl` / `getAllowedImageHosts` in `lib/validation.ts`
- `next.config.ts` `images.remotePatterns` for `/storage/v1/object/public/**`
- `docs/APPLICATION_ARCHITECTURE.md` currently says there is no storage bucket; `supabase/config.jsonc` storage `buckets` are commented; no migration creates a bucket

### Scope

- Create / document a Storage bucket (name and public flag are owner decisions).
- Admin-only upload action writing an object and returning the public HTTPS URL into `image_url`.
- Uploaded URL must pass existing `validateImageUrl` (HTTPS + allow-listed host).
- Do not widen allow-list to arbitrary hosts.
- Policies: only admin (or service role used after `requireAdmin()`) may upload; public read only if the bucket is public—never allow anon write.
- Local + hosted: configure bucket in migrations or checked-in storage setup so `supabase db reset` and CI stay reproducible.

### Acceptance criteria

- [ ] Admin can upload an image from the formulation dialog and save the product with the returned URL.
- [ ] Non-admin cannot upload.
- [ ] `validateImageUrl` still rejects evil hosts.
- [ ] Shop `next/image` can render the stored HTTPS URL when `NEXT_PUBLIC_SUPABASE_URL` host matches.
- [ ] Docs: APPLICATION_ARCHITECTURE (remove or revise “No storage bucket”), SUPABASE_CONFIGURATION (bucket + policy summary, env **names** only), DEPLOYMENT_GUIDE if needed, CHANGELOG, FEATURE_MAP.

### Expected behavior (tests)

**test:features**

- `validateImageUrl` accepts `https://<supabase-host>/storage/v1/object/public/<bucket>/...` when `NEXT_PUBLIC_SUPABASE_URL` is set in the test env; rejects `http://` and foreign hosts.

**test:db** / integration

- Prefer a feature or scripted admin upload test against local Supabase storage if CI can create the bucket; otherwise document a manual auditor screenshot checklist and keep policy SQL reviewed in the migrations job.

### Business rules touched

- Image host allow-list unchanged in spirit (Google seed host + this project’s Supabase host).
- Admin-only catalog writes.
- RLS / Storage policies must not grant public write.

### Infra needed

- **Storage bucket** + policies (migration or Supabase storage config—owner picks shape).
- Env var **names** already in play: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server upload only if required). No new secret names unless upload needs a dedicated bucket key—prefer existing service role after `requireAdmin()`.
- No Vercel cron. No `pg_cron` change.

### Risk / blast radius

- Storage policy mistakes can expose write access—review policies carefully.
- Public bucket means object URLs are world-readable by design; do not upload PII.
- Architecture docs currently deny buckets exist—update in the same PR as the code.

---

## Merge order

Merge into `shop-on-supabase` strictly in order:

1. **PR1** (P0 B1–B5) — unblocks packing and honest revenue; may ship a `cancel_order` migration.
2. **PR2** (P1 B6–B10) — desk hygiene; order id search + pagination foundations.
3. **PR3** (low-stock + CSV) — depends on id search / list behavior from PR2; badge independent but ship after P0 numbers are fixed so low-stock and revenue stories do not collide in QA.
4. **PR4** (reviews) — independent of PR3 but after P0/P1 desk chrome patterns exist for nav + confirm.
5. **PR5** (storage upload) — last; needs bucket decision and doc conflict resolution with APPLICATION_ARCHITECTURE.

Do not open parallel merges that edit the same desk helpers (`app/admin/desk.ts`, `actions.ts`) without rebasing onto the previous merged PR.

---

## Auditor gate

Each of the five PRs is blocked on merge until:

| Gate | Requirement |
| --- | --- |
| CI green | Per [TESTING_STRATEGY.md](../TESTING_STRATEGY.md) / `.github/workflows/ci.yml`: `lint`, `typecheck`, `build`, `test-features`, `migrations`, `test-db` (aggregate `status-check`) |
| Spec compliance | Diff matches this phase doc’s scope for that PR number; out-of-scope roadmap items are absent |
| UI proof | Screenshots (or walkthrough artifacts) for changed desk screens: orders actions, dashboard figures, journal date behavior, SEO rename, sign out, low-stock badge, reviews list, upload dialog as applicable |
| Docs | `docs/BUGS.md` updated for fixed items; `docs/audit/ISSUES_AND_RESOLUTIONS.md` row when a bug closes; FEATURE_MAP / workflows / page inventory / architecture / supabase config as touched; `docs/audit/CHANGELOG.md` entry |
| Security | No weakened RLS; no secrets or `.env` values in docs or commits; admin actions still `requireAdmin()` |
| Business rules | Order transitions, 19900 paise minimum, stock reserve/release, paid cancel refusal, review delete via RPC—honored unless this spec explicitly changes them |

---

## Open questions (owner calls)

1. **B3 cancel vs shipment (Raghav before PR1):** Prefer (a) delay `shipments` insert until Shiprocket booking succeeds (still enqueue `book_shipment` from desk and from `app/api/razorpay/webhook/route.ts`), or (b) allow `cancel_order` only for **unpaid** orders whose only shipment has null `awb` and `status in ('queued', 'failed')`? If (a), also pick **(a1)** non-blocking treatment via a **new** `cancel_order` migration (same predicate as (b); never edit old migration files) vs **(a2)** owner-approved hosted cleanup of unpaid pre-booking rows. Paid + queued/failed + null awb must remain non-cancellable under every choice.
2. **Revenue vs order count (B4):** Should customer `orderCount` and dashboard `activeCount` become paid-only, or only money/`unitsSold`/`spentCents` while counts still mean “non-cancelled checkouts”?
3. **B1 presentation:** Extra columns on `/admin/orders` vs a read-only detail route deferred to a later phase (Phase 1 assumes columns on the list).
4. **Review moderation model:** Hard delete via `delete_review` (default in this spec) vs soft-hide column for audit trail?
5. **Storage bucket:** Name (e.g. `product-images` vs `images`), public vs signed URLs, max size / MIME allow-list, and whether journal uploads share the bucket.
6. **PR5 local config:** Declare the bucket in `supabase/config.jsonc` `storage.buckets`, in a SQL migration on `storage.buckets`, or both?
7. **Units-sold aggregate (B9):** Keep client aggregation with pagination warnings, or add a SQL helper/view in the same PR?
8. **OWNER_DECISIONS.md** still describes unpaid stock hold as open with no expiry, while migrations implement `expire_stale_orders`—should that decision be marked resolved when docs are next edited?
9. **PR3 blank date params:** ADMIN_ROADMAP 3.2 requires a date filter on `/admin/orders` but does not define blank `from`/`to`. Prefer (i) no date limit (full packing list) or (ii) the dashboard `dashboardRange` 30-day default? AC and tests must follow the chosen rule. **Resolved (2026-12-10):** each blank (or invalid) end is open on its own side—not the dashboard 30-day default. Both blank/invalid → no date limit (full packing list); only `from` → that day onward; only `to` → through that day; both valid → that window (`windowBounds`). Same rule in UI, CSV, and tests.

Schema shape and visual design direction for new screens (reviews table, upload control) are owner/design calls; Dev should reuse `desk-ui` / `ConfirmSubmit` patterns rather than invent a second desk language.

---

## Code vs docs conflicts

Do **not** resolve these in this docs-only PR beyond listing them. Dev/docs follow-up must reconcile deliberately.

| Topic | Code today | Docs today |
| --- | --- | --- |
| Cancel a `placed` order | `cancel_order` refuses when `payment_status = 'paid'` or any `shipments` row exists (`20261209180000_checkout_hardening.sql`) | [BUSINESS_LOGIC.md](../BUSINESS_LOGIC.md) and [APPLICATION_WORKFLOWS.md](../APPLICATION_WORKFLOWS.md) say the buyer or an admin can cancel a `placed` order (stock returns) without those refusals |
| Fulfill a `placed` order | `fulfill_order` requires `payment_status = 'paid'` (`20261210020000_admin_security_fixes.sql`) | Same docs say an admin can fulfill a `placed` order with no payment clause |
| Dashboard revenue definition | `dashboardFigures` / `unitsSold` / `customerOrderStats` sum non-cancelled rows, including unpaid and expired (`app/admin/desk.ts`); FEATURE_MAP `admin-desk` assertion matches that | BUSINESS_LOGIC and APPLICATION_WORKFLOWS describe revenue as non-cancelled; ADMIN_ROADMAP B4 / Phase 1 PR1 require paid-only—**docs agree with current code**, and both disagree with the intended Phase 1 fix |
| Storage bucket | No bucket created in `supabase/migrations/**`; `supabase/config.jsonc` sample `buckets` commented; yet `next.config.ts` and `validateImageUrl` already allow the Supabase storage host path | [APPLICATION_ARCHITECTURE.md](../APPLICATION_ARCHITECTURE.md): “No storage bucket.” [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md) documents serving `/storage/v1/object/public/**` |
| Minimum order in settings narrative | `saveSettings` writes `minimum_order_cents` (`app/admin/actions.ts`, `lib/validation.ts`) | APPLICATION_WORKFLOWS / BUSINESS_LOGIC / PAGE_INVENTORY settings blurbs often omit minimum order; API_AND_SERVICE_DOCUMENTATION `saveSettings` row also omits it |
| Unpaid stock hold decision | `expire_stale_orders` + `pg_cron` job `earthhitta-expire-stale-orders` exist | [OWNER_DECISIONS.md](../OWNER_DECISIONS.md) §1 still says no expiry mechanism and awaits decision; [BUGS.md](../BUGS.md) marks the indefinite-hold item fixed |

When PR1 changes revenue to paid-only, update BUSINESS_LOGIC, APPLICATION_WORKFLOWS, FEATURE_MAP, and `tests/features/admin-desk.test.ts` in that same code PR so the intentional fix does not leave docs describing the old code.

---

## References

- [ADMIN_ROADMAP.md](../audit/ADMIN_ROADMAP.md)
- [BUGS.md](../BUGS.md) (open admin desk walk item)
- [FEATURE_MAP.md](../features/FEATURE_MAP.md) (`admin-desk`, `journal`, `reviews`, `settings`)
- [TESTING_STRATEGY.md](../TESTING_STRATEGY.md)
- [OPERATIONS.md](../OPERATIONS.md) (payments, shipments, expiry)
