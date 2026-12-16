# Phase 2 — Security, customer tracking, stock release, admin pack page, SEO

**Status:** Approved for PR1; PR2–PR5 calls use the recommended defaults, pending owner confirmation. Spec (docs only). Dev builds five PRs against this document (PR1 may proceed; PR2–PR5 follow the recommended defaults below until the owner confirms). The auditor reviews each PR against it. The test monitor turns the expected-behavior lists into tests. Auditor approval of the draft text is separate from owner confirmation of the PR2–PR5 calls.

**Base branch:** `shop-on-supabase`

**Source of scope:** Open items in [docs/BUGS.md](../BUGS.md) (anon-key service-role fallback; hosted `SUPABASE_SERVICE_ROLE_KEY` unset); customer shipment gap vs `shipments_admin` in `supabase/migrations/20261207233000_operations.sql`; failed-payment stock hold vs `expire_stale_orders` in `20261209200000_idempotency_expiry_rate_limit.sql`; [docs/audit/ADMIN_ROADMAP.md](../audit/ADMIN_ROADMAP.md) §2.1 / §3.5 (order pack page + print); missing `app/sitemap.ts` / `app/robots.ts` and root metadata. Current behavior was confirmed against `lib/**`, `proxy.ts`, `app/account/**`, `app/admin/**`, `app/api/razorpay/**`, `app/checkout/**`, `app/layout.tsx`, and `supabase/migrations/**` on `shop-on-supabase`.

**Owner ask:** Docs wrote `phase-2.md`. PR1 is approved to build. PR2–PR5 use the recommended defaults recorded under [Owner decisions](#owner-decisions-recommended-defaults) until the owner confirms; each Dev PR branches off `shop-on-supabase` as `dev/p2-prN-...`.

---

## Scope

Phase 2 is exactly five PRs into `shop-on-supabase`:

| PR | Branch | Priority | Title |
| --- | --- | --- | --- |
| 1 | `dev/p2-pr1-no-service-role-fallback` | P0 | Never fall back to the service role for anon/publishable key |
| 2 | `dev/p2-pr2-customer-order-tracking` | P1 | Customer shipment visibility + Expired/Failed labels + Cancel only when it can succeed |
| 3 | `dev/p2-pr3-release-failed-payment-stock` | P1 | Expire failed/unpaid placed orders and restore stock once |
| 4 | `dev/p2-pr4-admin-order-detail` | P1 | Read-only `/admin/orders/[id]` pack slip + print stylesheet |
| 5 | `dev/p2-pr5-seo-foundations` | P2 | Sitemap, robots, canonical/OG, Product JSON-LD, noindex on private pages |

Hard constraints for every PR in this phase:

- Do not weaken RLS. Prefer a narrow `SECURITY DEFINER` RPC (fixed `search_path`, `PUBLIC` execute revoked) over broadening table select policies when column hiding matters.
- Admin-only mutations stay behind `requireAdmin()` in server actions and `is_admin()` in SQL.
- Minimum order remains `store_settings.minimum_order_cents` with migration default **19900** paise (₹199). This phase does not change checkout math.
- Catalog prices stay seed placeholders. No price redesign in Phase 2.
- Cron continues via Supabase `pg_cron` (Vercel Hobby has no reliable long-running cron). Env var **names** only in docs and code comments—never values or secrets.
- Paid orders are never expired or cancelled by Phase 2 expiry work. Late `payment.captured` on an expired order stays refused and flagged for manual refund (already in the webhook).
- Phase 1’s cancel / fulfill / shipment desk rules (once merged) remain the source of truth for when Cancel may succeed; Phase 2 customer Cancel UI must match that RPC.

## Out of scope (deferred to Phase 3)

Anything not in the five PRs above is out of Phase 2, including:

- Jobs retry / order link / “run now” on Delivery (ADMIN_ROADMAP 1.16)
- Desk phone layout and a11y labels (1.12, 1.13)
- Keeping filters after an admin action, and an Expired status filter on `/admin/orders` (1.11)
- Transactional email (no mailer in repo)
- Returns via `shipments.status = returned` (3.9)
- Manual refund notes / Razorpay refund API (roadmap 3.3 — needs schema; see Owner decisions, PR4)
- Newsletter list, customer notes, stock ledger, bulk edit, discount codes, home content editors (3.6–3.12)
- Asia/Kolkata reporting window, admin error boundary, settings sanctuary copy, customer→orders link (1.14–1.15, 2.3–2.4)

---

## Current behavior anchors (do not guess)

| Concern | Code today |
| --- | --- |
| Anon key fallback | `supabaseAnonKey()` in `lib/env.ts` (lines 13–23): uses `NEXT_PUBLIC_SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; if both empty on the server, returns `SUPABASE_SERVICE_ROLE_KEY`. Open in [BUGS.md](../BUGS.md). |
| Proxy key fallback | `proxy.ts` line 7: `NEXT_PUBLIC_SUPABASE_ANON_KEY \|\| SUPABASE_SERVICE_ROLE_KEY`. Does **not** read `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. If url or key is missing, returns `NextResponse.next()` (does not throw). DevOps: Vercel has only URL + anon (no publishable, no service-role). |
| Public catalog client | `createPublicClient` in `lib/supabase/public.ts` calls `supabaseAnonKey()` / `supabaseUrl()`. Catalog queries filter `.eq("published", true)` in `lib/queries/catalog.ts` (defense when the service key is used). |
| Account order detail | `app/account/orders/[id]/page.tsx`: address, lines, totals, `statusLabel` ∪ `paymentLabel`; no shipment fields. Cancel when `orderIsPlaced(order.status)` only (`lib/account.ts`)—does not check `payment_status` or shipments. |
| Account order card | `components/account/order-card.tsx`: `statusLabel` = placed / fulfilled / cancelled only. No `paymentLabel`, no **Expired**. |
| Account order type | `lib/queries/account.ts`: `AccountOrder.status` is `"placed" \| "fulfilled" \| "cancelled"` (omits `expired`). Select has no `shipments` join. DB allows `expired` via `orders_status_check` in `20261209200000_idempotency_expiry_rate_limit.sql`. |
| Failed / Expired labels | **Failed** comes from `paymentLabel` in `lib/account.ts` (`paymentStatus === "failed"`)—already shown on the account order **detail** page beside `statusLabel`. The order **card** and both `statusLabel` maps have **no Expired** yet (and the card does not call `paymentLabel`). |
| Shipments RLS | `shipments_admin` in `20261207233000_operations.sql`: `for select to authenticated using (is_admin())`. Columns include `status`, `courier`, `awb`, `label_url`, `last_error`. No owner select policy. |
| `cancel_order` | `20261209180000_checkout_hardening.sql`: owner or admin; status must be `placed`; refuses `payment_status = 'paid'`; refuses if any `shipments` row exists; restores stock then sets `cancelled`. Phase 1 may narrow the shipment gate—customer Cancel UI must follow the RPC that is live when PR2 ships. |
| `expire_stale_orders` | `20261209200000_idempotency_expiry_rate_limit.sql`: expires `status = 'placed'` **and** `payment_status = 'unpaid'` older than 30 minutes; restores stock; idempotent (`expired_at is null`). Does **not** expire `payment_status = 'failed'`. |
| Expiry cron | `earthhitta-expire-stale-orders` every 15 minutes (`*/15 * * * *`) in `20261210050000_schedule_ops_crons.sql`. |
| `payment.failed` webhook | `app/api/razorpay/webhook/route.ts` lines 73–80: sets `payment_status = 'failed'` on unpaid match; leaves `status` as `placed`; does not restore stock. |
| `markPaymentFailed` | `app/checkout/actions.ts`: same—updates own unpaid order to `payment_status = 'failed'` only. |
| Late capture on expired | Same webhook on `payment.captured`: if `order.status === "expired"`, returns 400 and logs refund required (lines 39–41). |
| Admin order detail | No `app/admin/orders/[id]/page.tsx`. Only `app/admin/orders/page.tsx`. ADMIN_ROADMAP §2.1 / §3.5. |
| Dashboard recent orders | `app/admin/page.tsx`: links to `withQuery("/admin/orders", { q: order.full_name })`. |
| SEO root | `app/layout.tsx` metadata: title + description only. No `metadataBase`, canonical, or Open Graph. |
| Sitemap / robots | No `app/sitemap.ts`, no `app/robots.ts`. No `robots` / `noindex` / JSON-LD usage under `app/`. |
| `seo_entries` | `getSeo(path)` in `lib/queries/home.ts`. Used by home, shop index, story, ingredients, journal index, search, cart, checkout. **Not** used by `app/products/[slug]/page.tsx`, `app/shop/[slug]/page.tsx` (collections), or `app/journal/[slug]/page.tsx`—those build title/description from the row. |
| Site URL env | `NEXT_PUBLIC_SITE_URL` is **unset** in Vercel. The only prod hostname today is `earthhitta.vercel.app` (devops). |
| Minimum order | **19900** paise default; enforced in `place_order`. |

---

## PR 1 — Never fall back to the service role for anon/publishable key

**Branch:** `dev/p2-pr1-no-service-role-fallback`

**Priority:** P0

### Problem and value

`lib/env.ts` and `proxy.ts` fall back to `SUPABASE_SERVICE_ROLE_KEY` when the public anon/publishable key is empty. `createPublicClient` then reads the catalog (and any other public query) **without RLS**. That is the open Supabase-keys bug in [BUGS.md](../BUGS.md). Fixing it fails closed: misconfigured deploys stop bypassing RLS instead of silently elevating.

### Affected code paths (real)

| Path | Role |
| --- | --- |
| `lib/env.ts` (`supabaseAnonKey`, lines 13–23) | Returns service role when anon and publishable are empty on the server |
| `proxy.ts` (line 7) | Today: `NEXT_PUBLIC_SUPABASE_ANON_KEY \|\| SUPABASE_SERVICE_ROLE_KEY`—ignores publishable; if url/key missing, `NextResponse.next()` |
| `lib/supabase/public.ts` (`createPublicClient`) | Catalog / content reads via `supabaseAnonKey()` |
| Callers of public client | e.g. `lib/queries/catalog.ts`, `lib/queries/home.ts`, `lib/queries/content.ts` |
| Docs | [BUGS.md](../BUGS.md) open row; [SUPABASE_CONFIGURATION.md](../SUPABASE_CONFIGURATION.md) / [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md) if they describe the fallback |

### Scope

- `supabaseAnonKey()` must **never** return the service role key. If neither `NEXT_PUBLIC_SUPABASE_ANON_KEY` nor `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is set, throw a clear config error that names `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable remains an accepted alternate when present).
- **`proxy.ts` (cite line 7 today):** stop the service-role fallback. Accept the public key the **same way as `lib/env.ts`**: `NEXT_PUBLIC_SUPABASE_ANON_KEY` **or** `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (anon first, then publishable). **Fail closed only when** `NEXT_PUBLIC_SUPABASE_URL` is missing **or neither** public key is set—**do not** call `NextResponse.next()` in those cases (today’s missing-key path at `proxy.ts:7`–9). Having only the anon key (no publishable var) is a valid deploy shape and must not fail closed.
- **Fail-closed UX:** when proxy/env fail closed, the user-facing response is a **generic HTTP 500** (or Next.js error page) with **no stack trace, no env var names, and no key material** in the body. Log the config error **server-side only**.
- Do not put the service role into any `NEXT_PUBLIC_*` variable.
- Keep service-role usage only in intentional server modules (`createServiceClient` and ops/webhook paths).
- **Webhook + missing service-role key (current code):** `app/api/razorpay/webhook/route.ts` calls `createServiceClient()` at lines **18** (`payment.captured`) and **74** (`payment.failed`) with **no** `try/catch` around those calls. When `SUPABASE_SERVICE_ROLE_KEY` is unset, `createServiceClient` throws (`lib/supabase/service.ts:6-8`) and the throw propagates out of `POST` **before** the success path at line **86** (`return NextResponse.json({ ok: true })`). Today that is an unhandled handler error (framework **5xx**), not an explicit `NextResponse` 500 and not a swallowed 2xx. **PR1 must keep this contract:** missing key → **5xx**, never **2xx**, and never catch-and-ack so Razorpay will retry and captured payments can be marked paid once the env **name** is set.
- **Checkout / desk + missing service-role key (current code):** `createServiceClient()` is also called with **no** surrounding `try/catch` at `app/checkout/actions.ts:119` (after `createRazorpayOrder` succeeds, before stamping `razorpay_order_id`), `:156` (`markPaymentFailed`—before any select/update), and `app/admin/operations/actions.ts:34` (`queueShipment`—before the phone update). Today those paths **throw unhandled** with message `Missing SUPABASE_SERVICE_ROLE_KEY.` (env **name** in the Error text). The stamp at `:119` never runs on throw, so the local order is not left with a partial `razorpay_order_id`; however the Razorpay order may already exist from the prior `createRazorpayOrder` call. **PR1 must change the user-facing contract:** catch the missing-key failure and return a **plain** error (checkout `CheckoutState` / desk `back(...)`) with **no stack trace and no env var names**; never leave an order half-stamped (`razorpay_order_id` only written when the service client succeeded). Webhook stays **5xx** as above.

### Acceptance criteria

- [ ] With only `SUPABASE_SERVICE_ROLE_KEY` set (anon and publishable empty), `supabaseAnonKey()` throws naming `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- [ ] `proxy.ts` accepts the anon key **or** the publishable key in the same order as `lib/env.ts`, and never constructs a Supabase client with the service role key.
- [ ] `proxy.ts` fails closed only when the URL is missing or neither public key is set—it does **not** call `NextResponse.next()` in those cases.
- [ ] Fail-closed path returns a generic 500 to the client; server logs hold the detail—no stack/env leakage in the response.
- [ ] With only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` set (no publishable var)—pages load; no fail-closed on that public-key shape. (Hosted payment/ops still need `SUPABASE_SERVICE_ROLE_KEY`—see Infra / BUGS.)
- [ ] When `SUPABASE_SERVICE_ROLE_KEY` is missing, the Razorpay webhook route returns **5xx** (never **2xx**) and does **not** swallow the error (no catch that returns `{ ok: true }` or another success status), so Razorpay retries and captured payments can be marked paid once the key is set.
- [ ] When `SUPABASE_SERVICE_ROLE_KEY` is missing, `app/checkout/actions.ts` (`razorpay_order_id` stamp at `:119`, `markPaymentFailed` at `:156`) and `queueShipment` in `app/admin/operations/actions.ts:34` return a **plain user-facing error** (no stack trace, no env var names) and **never** leave an order half-stamped; the webhook still returns **5xx** as above.
- [ ] Anonymous storefront requests cannot see unpublished products (RLS + published filter still apply under the anon key).
- [ ] Docs: mark the anon-key fallback open item fixed in `docs/BUGS.md` when PR1 ships; leave the hosted service-role gap open until the env **name** is set; `docs/audit/CHANGELOG.md`; env narrative in SUPABASE_CONFIGURATION / DEPLOYMENT if they still describe the fallback.

### Expected behavior (tests)

**test:features** (or a focused unit test of `supabaseAnonKey` / env helpers)

- With only the service role env name set and anon/publishable unset: calling the anon-key helper throws; message includes `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- With anon (or publishable) set: returns that value; never the service role string.
- Proxy key resolution: anon alone is enough; publishable alone is accepted; fail closed only when URL missing or both public keys unset (no `NextResponse.next()` on that path).
- Fail-closed response contract: client-visible body has no stack frames and no env **names** or secret substrings.
- Webhook missing-service-role contract: with `SUPABASE_SERVICE_ROLE_KEY` unset, a signed `payment.captured` (and `payment.failed`) request to the webhook handler rejects with **5xx** / thrown `createServiceClient` error—**not** HTTP 2xx and **not** `{ ok: true }`—so retries remain possible.
- Checkout missing-service-role contract: with the key unset, the place-order path that would stamp `razorpay_order_id` (`:119`) and `markPaymentFailed` (`:156`) surface a plain `CheckoutState` error (no env **names**, no stack); order row is not left with a half-written `razorpay_order_id`. (Today both throw unhandled—test the post-fix behavior.)

**Integration / storefront**

- Anonymous request against a DB that has an unpublished product: product does not appear in public catalog responses (regression after removing the service-role bypass).

### Business rules touched

- Auth / client privilege: public reads must use the publishable (anon) key so RLS applies.
- RLS never weakened.
- ₹199 minimum / stock / payments: untouched by the anon-key fix itself.

### Infra needed

- **DevOps (confirmed for public keys):** Vercel sets `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` for **production**, **preview**, and **development**. There is **no** `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` var today. Env **names** only—never values. Removing the anon→service-role fallback must not break that public-key deploy shape.
- **Prerequisite (commerce / ops):** `SUPABASE_SERVICE_ROLE_KEY` **must** be set in Vercel **production** and **preview** (env **name** only in docs) before any hosted payment testing. Today it is **unset**. `createServiceClient()` throws when missing (`lib/supabase/service.ts:6-8`). Call sites that then fail:
  - `app/api/razorpay/webhook/route.ts:18` — `payment.captured` (mark paid + enqueue shipment)
  - `app/api/razorpay/webhook/route.ts:74` — `payment.failed` (record failed)
  - `app/checkout/actions.ts:119` — stamp `razorpay_order_id` after creating the Razorpay order
  - `app/checkout/actions.ts:156` — `markPaymentFailed`
  - `app/admin/operations/actions.ts:34` — `queueShipment` phone update
  - `lib/ops/jobs.ts:26` — `bookShipment`
  - `lib/ops/jobs.ts:116` — `syncTracking`
  - `lib/ops/jobs.ts:147` — `runOpsJobs` (used by `app/api/ops/jobs/route.ts:31`)
  - `lib/ops/jobs.ts:182` — `enqueueShipment`
  - Scripts/tests that read the env **name** directly (not via `createServiceClient`): `scripts/create-admin.mjs`, `scripts/create-superadmin.mjs`, `tests/commerce.mjs` (local/CI only).
- Open in [BUGS.md](../BUGS.md): hosted Vercel missing `SUPABASE_SERVICE_ROLE_KEY` breaks webhook + checkout stamp + ops jobs. This is **commerce-critical**, not an ops-jobs footnote, and is separate from PR1’s anon-key fail-closed work.
- No migration. No cron change.

### Risk / blast radius

- **Medium (PR1 anon fail-closed).** The site fails loudly if the URL is missing or neither public key is set—intentional; generic 500 only. With URL + anon (confirmed), public pages keep loading.
- **High (hosted commerce without service-role key).** Until `SUPABASE_SERVICE_ROLE_KEY` is set in Vercel, captured payments cannot mark orders paid, failed payments cannot be recorded, Razorpay order ids cannot be stamped, and courier jobs cannot run.

---

## PR 2 — Customer order tracking (shipment + labels + Cancel gate)

**Branch:** `dev/p2-pr2-customer-order-tracking`

**Priority:** P1

### Problem and value

`app/account/orders/[id]` shows no shipment data. `shipments` is admin-select-only (`shipments_admin`). **Failed** already comes from `paymentLabel` on the detail page; the order **card** and both `statusLabel` maps have **no Expired** yet (account status union omits `expired`). Cancel is shown for every `placed` order even when `cancel_order` will refuse (paid, or blocking shipment). Customers need their own courier status, airway bill, and honest Cancel affordances.

### Affected code paths (real)

| Path | Role |
| --- | --- |
| `app/account/orders/[id]/page.tsx` | Detail UI; Cancel via `orderIsPlaced` only |
| `components/account/order-card.tsx` | List card `statusLabel` |
| `lib/queries/account.ts` | `AccountOrder` type + select (no shipments; no `expired` in status union) |
| `lib/account.ts` | `orderIsPlaced`, `paymentLabel` |
| `components/storefront/cancel-order.tsx` | Cancel button |
| `supabase/migrations/20261207233000_operations.sql` | `shipments` table + `shipments_admin` |
| `cancel_order` | `20261209180000_checkout_hardening.sql` (and any Phase 1 replacement) |
| Stitch | Account order screen in [STITCH_DESIGN_INVENTORY.md](../STITCH_DESIGN_INVENTORY.md) |

### Scope

- Show the signed-in customer **their own** shipment **status**, **courier**, and **awb** on the account order page (and on the card if it fits without clutter).
- **Recommended default (pending owner confirmation):** a `SECURITY DEFINER` RPC that returns only `status`, `courier`, and `awb` for an order the caller owns; fixed `search_path`; revoke execute from `PUBLIC`; grant only as needed to `authenticated`. Ownership is checked **inside** the function via `auth.uid()` (join/filter on the order’s `user_id`)—**never** trust a caller-supplied user id. When an order has more than one `shipments` row, return the **latest** by `created_at` (single row, not `SETOF`). Do **not** expose `last_error` or `label_url`. Leave `shipments_admin` unchanged. Not an owner-scoped RLS select policy (RLS cannot hide `last_error` / `label_url`). See [Owner decisions](#owner-decisions-recommended-defaults).
- Add **Expired** to both `statusLabel` maps (and extend `AccountOrder.status` to include `expired`)—card and status maps have no Expired yet. **Failed** stays from `paymentLabel` (already on the detail page); surface `paymentLabel` on the order card if it still hides payment state.
- Show **Cancel** only when the live `cancel_order` rules can succeed (follow Phase 1’s cancel/shipment rule once merged: unpaid / non-paid, placed, and non-blocking shipment definition). Hide Cancel for paid placed orders and for orders with a blocking shipment.
- Stitch checks parity on the account order page after UI changes.

### Acceptance criteria

- [ ] Customer sees own shipment status, courier, and awb when a row exists.
- [ ] Another customer’s shipment and anonymous reads cannot obtain those fields (`pnpm test:db`).
- [ ] An expired order shows the label **Expired**.
- [ ] A paid placed order has no Cancel control.
- [ ] `last_error` and `label_url` are not returned to the customer client.
- [ ] Admin shipments policy unchanged.
- [ ] Docs: PAGE_INVENTORY, APPLICATION_WORKFLOWS, AUTH / BUSINESS_LOGIC if cancel visibility changes, FEATURE_MAP, CHANGELOG; BUGS / ISSUES if tracked.

### Expected behavior (tests)

**test:db**

- Owner RPC: returns status/courier/awb for own order’s shipment (latest `created_at` if multiple).
- Authenticated non-owner: empty result (no row).
- Anon: permission denied (execute not granted to anon).
- Direct select of `shipments` as customer still fails under existing admin-only policy (RPC path; recommended default, pending owner confirmation).

**test:features**

- Status helper: `expired` → `Expired`.
- Cancel-visibility helper: unpaid placed + non-blocking → show; paid placed → hide; blocking shipment → hide (aligned with Phase 1 definition).

**UI / Stitch**

- Account order detail shows shipment block when present; Stitch parity checklist for `/account/orders/[id]`.

### Business rules touched

- Order visibility: customer may see limited shipment tracking for own orders only.
- Cancel UI must match `cancel_order` (paid refuse; shipment gate per live RPC).
- RLS: no broad shipments select; prefer column-limited RPC.
- ₹199 minimum unchanged.

### Infra needed

- **1 new migration** (RPC + grants/revokes—recommended default, pending owner confirmation; not an owner-scoped select policy). Never edit old migration files.
- No new env vars. Cron unchanged.

### Risk / blast radius

- **Medium (RLS / PII).** Wrong policy could leak courier errors or label URLs. Wrong Cancel UI re-teaches customers a failing action. Prefer the narrow RPC default.

---

## PR 3 — Release stock for failed-payment placed orders

**Branch:** `dev/p2-pr3-release-failed-payment-stock`

**Priority:** P1

### Problem and value

**Unpaid expiry is already fixed:** `expire_stale_orders` in `20261209200000_idempotency_expiry_rate_limit.sql` expires `status = 'placed'` **and** `payment_status = 'unpaid'` older than 30 minutes and restores stock ([BUGS.md](../BUGS.md) marks the indefinite unpaid-hold item fixed). The remaining gap is only orders that are still **`placed`** with **`payment_status = 'failed'`**: `payment.failed` (webhook lines 73–80) and `markPaymentFailed` flip payment to failed, leave status `placed`, and never restore stock—so that stock stays held. This PR extends expiry to those failed placed rows (keep unpaid behavior as a regression), without touching paid orders.

### Affected code paths (real)

| Path | Role |
| --- | --- |
| `expire_stale_orders` | `20261209200000_idempotency_expiry_rate_limit.sql` (unpaid path already correct; failed omitted) |
| Cron schedule | `20261210050000_schedule_ops_crons.sql` (`earthhitta-expire-stale-orders`, every 15 min) |
| `app/api/razorpay/webhook/route.ts` | `payment.failed` (73–80); `payment.captured` expired refuse (39–41) |
| `app/checkout/actions.ts` (`markPaymentFailed`) | Sets failed; does not restore stock |
| Opportunistic call sites | `place_order` path still calls `expire_stale_orders` before insert (existing) |
| Docs | [OPERATIONS.md](../OPERATIONS.md), [BUSINESS_LOGIC.md](../BUSINESS_LOGIC.md) |

### Scope

- New migration **replaces** `expire_stale_orders` so the function also expires **`placed` + `payment_status = 'failed'`** older than **30 minutes** and restores stock **exactly once** (`expired_at` / idempotent update). Keep the existing **unpaid** expiry path (already correct)—do not regress it.
- Migration shape (auditor-checked): `create or replace function` with the **identical signature** (no overload); re-state `set search_path = public` (or the same fixed path as today); re-assert `revoke execute ... from public` (and anon/authenticated as today) plus **service_role-only** execute grant in the **new** migration file. Never edit old migration files.
- Only orders still `placed` with `payment_status = 'failed'` are the new stock-hold case this PR closes; unpaid was already handled.
- **Paid** orders are never touched.
- Reuse the existing 15-minute `pg_cron` job; do not add Vercel cron.
- Do not change the **19900** paise minimum.
- Late `payment.captured` on an already-expired order remains refused and flagged for manual refund (existing webhook behavior—add/keep a regression test).
- **Retry before expiry:** a customer may pay again after `payment.failed`. The capture update (`app/api/razorpay/webhook/route.ts:52-58`: `.neq('payment_status','paid').eq('status','placed')`) can flip **failed → paid** while the order is still `placed` and under 30 minutes. That path must remain valid; such an order must **not** be expired and must still enqueue shipment after capture.
- **Race with expiry:** the replacement `expire_stale_orders` update must re-check `status = 'placed'` and `payment_status in ('unpaid','failed')` in its own `WHERE` / row lock so a concurrent capture that lands as `paid` cannot be expired afterward.
- **Webhook error bodies:** stop returning Postgres/`error.message` in JSON (`route.ts:28`, `:62`, `:82` today use `details: …message`). Return a generic error body; log details server-side only (same PR as the expiry work—payment-adjacent).
- Webhook / `markPaymentFailed` may keep only flipping `payment_status` on the happy path; expiry owns stock release after the 30-minute age gate on the existing `earthhitta-expire-stale-orders` cron (recommended default, pending owner confirmation—no separate retry-payment window). See [Owner decisions](#owner-decisions-recommended-defaults).

### Acceptance criteria

- [ ] **New:** `placed` + `payment_status = 'failed'` older than 30 minutes expires; stock restored once.
- [ ] Same failed order under 30 minutes: untouched (stock still held).
- [ ] **Regression:** `placed` + `unpaid` older than 30 minutes still expires (already fixed in `20261209200000_idempotency_expiry_rate_limit.sql`).
- [ ] Paid order never expires under this function.
- [ ] Second run is idempotent (no double stock restore).
- [ ] Late `payment.captured` on expired order refused + refund flag path unchanged.
- [ ] Failed → captured before 30 minutes ends `paid`, is never expired by the function, and still enqueues shipment.
- [ ] Expiry `WHERE` / lock cannot expire a row that a concurrent capture already marked `paid`.
- [ ] Webhook 500/error JSON has no raw DB `details` / `error.message`.
- [ ] New migration uses identical function signature (`create or replace`, no overload), restates fixed `search_path`, and re-asserts revoke-from-public + service_role-only execute.
- [ ] Minimum order 19900 paise unchanged.
- [ ] Docs: OPERATIONS, BUSINESS_LOGIC, BUGS if a new open item is filed then closed, CHANGELOG, FEATURE_MAP / TESTING_STRATEGY as needed.

### Expected behavior (tests)

**test:db**

- Seed **failed** + placed, `created_at` older than 30 minutes → after `expire_stale_orders`, status `expired`, stock increased by line qty; second call changes nothing.
- Failed + placed, younger than 30 minutes → unchanged (stock still held).
- **Regression:** unpaid + placed, older than 30 minutes → still expires (existing unpaid path).
- Paid + placed, older than 30 minutes → unchanged.
- Webhook-style: capture against expired order → refused / refund required (existing assertion extended if needed).
- **(a) Retry:** failed + placed, under 30 minutes, then capture update (same predicates as `route.ts:52-58`) → `payment_status = paid`, status stays `placed`, not expired; shipment enqueue path runs for that order id.
- **(b) Race:** expiry update’s `WHERE` requires `status = 'placed'` and `payment_status in ('unpaid','failed')` under row lock; a row already `paid` is not selected/expired.

### Business rules touched

- Stock reservation: release on expiry for **failed** placed orders after 30 minutes (unpaid already released by current `expire_stale_orders`).
- Payments: failed does not book courier (unchanged); expired cannot be captured (unchanged).
- ₹199 minimum unchanged.
- RLS: function stays security definer; execute remains service_role-only (re-asserted in the new migration).

### Infra needed

- **1 new migration** replacing `expire_stale_orders`.
- **DevOps (confirmed):** reuses the existing 15-minute `pg_cron` job `earthhitta-expire-stale-orders`—**no new schedule**.
- The replacement migration **must** be applied on **hosted** Supabase before the phase merges to `main` (see Merge gate; devops confirms).

### Risk / blast radius

- **High (stock and payments).** Double restore or expiring a paid order would corrupt inventory and money. Idempotency and the paid exclusion are mandatory. Auditor must review the SQL diff carefully.

---

## PR 4 — Admin order detail (pack slip + print)

**Branch:** `dev/p2-pr4-admin-order-detail`

**Priority:** P1

### Problem and value

There is no `/admin/orders/[id]` ([ADMIN_ROADMAP](../audit/ADMIN_ROADMAP.md) §2.1). Dashboard recent orders link to `?q=<full name>`, which matches several orders. Packers need one order: address, lines, money breakdown, payment + Razorpay ids, shipment status + awb, and a print stylesheet for the pack slip (§3.5)—no PDF library.

### Affected code paths (real)

| Path | Role |
| --- | --- |
| New `app/admin/orders/[id]/page.tsx` | Read-only detail + print CSS |
| `app/admin/orders/page.tsx` | List → link to detail |
| `app/admin/page.tsx` | Recent orders currently `q: order.full_name` |
| `app/account/orders/[id]/page.tsx` | Layout reference to reuse |
| `requireAdmin` | `lib/auth` (existing desk gate) |
| RLS | Existing admin order / shipment selects |

### Scope

- Read-only `app/admin/orders/[id]/page.tsx` with: address, items, subtotal, delivery, tax, total, payment status, Razorpay ids, shipment status and awb, plus a **print stylesheet** that hides desk chrome (no PDF library).
- Link from the orders list and from dashboard recent orders (prefer `/admin/orders/[id]`, not name search).
- Gate with `requireAdmin()`. Load data with the **cookie-session server client** (`createClient` from `lib/supabase/server`) so `is_admin()` RLS is a second layer on top of `requireAdmin()`. **No service-role client** on this page.
- Validate `[id]` with Zod `z.string().uuid()` **before** querying; malformed id and unknown uuid both go to `notFound()`.
- No new mutations. Refund notes (roadmap 3.3) **out of scope** for this phase (recommended default, pending owner confirmation—needs schema). See [Owner decisions](#owner-decisions-recommended-defaults).
- No Stitch admin order screen; reuse the account order layout patterns and have Stitch check the new desk page for structural parity with the account pack layout.

### Acceptance criteria

- [ ] Admin sees the full order detail fields listed above.
- [ ] Non-admin or signed-out user is redirected (same desk auth behavior as other `/admin` pages).
- [ ] Malformed id and unknown uuid both → 404 (uuid validated before query).
- [ ] Page uses cookie-session client + `requireAdmin()`; no service role.
- [ ] Print stylesheet hides desk chrome.
- [ ] List + dashboard link to the detail route.
- [ ] Docs: PAGE_INVENTORY, APPLICATION_WORKFLOWS, FEATURE_MAP, CHANGELOG.

### Expected behavior (tests)

**test:features** / route helpers if extracted

- Print CSS presence / class contract if tested at unit level.
- Id helper: non-uuid string → treat as not found; valid uuid format that misses the DB → not found.

**Manual / auditor / auth**

- Admin session: 200 with fields.
- Customer session and signed-out: redirect away from desk.
- Malformed id (not a uuid): 404.
- Unknown uuid: 404.

**Stitch**

- Structural check against account order pack layout.

### Business rules touched

- Admin-only read of PII and Razorpay ids.
- No cancel/fulfill/refund behavior changes in this PR (actions may link back to list rules from Phase 1).
- RLS never weakened; cookie session + `is_admin()` policies, not service role.

### Infra needed

- None (no migration, no new env vars, no cron).

### Risk / blast radius

- **Low (Read).** Wrong auth gate would leak PII—keep `requireAdmin()` plus the cookie-session server client (RLS as second layer). No service role. No commerce writes.

---

## PR 5 — SEO foundations

**Branch:** `dev/p2-pr5-seo-foundations`

**Priority:** P2

### Problem and value

There is no `app/sitemap.ts` or `app/robots.ts`. Root `layout.tsx` has no `metadataBase`, canonical, or OG. Product (`app/products/[slug]/page.tsx`) and collection (`app/shop/[slug]/page.tsx`—there is no `app/collections/**`) pages ignore `seo_entries`, and there is no Product JSON-LD. Search engines lack a trustworthy map of published catalog and private routes are not disallowed.

### Affected code paths (real)

| Path | Role |
| --- | --- |
| New `app/sitemap.ts`, `app/robots.ts` | Sitemap + robots |
| `app/layout.tsx` | Add `metadataBase` / default OG as needed |
| Public pages’ `generateMetadata` | Canonical + OG; `getSeo` where applicable |
| `app/products/[slug]/page.tsx`, `app/shop/[slug]/page.tsx` (collections; not `app/collections/**`) | Today ignore `seo_entries` |
| `lib/queries/home.ts` (`getSeo`) | Existing override helper |
| Private routes | `/admin`, `/account`, `/cart`, `/checkout`, `/api` |

### Scope

- Sitemap of **published** products, collections (`app/shop/[slug]` routes), journal posts, and static public pages.
- `robots`: disallow `/admin`, `/account`, `/cart`, `/checkout`, `/api`; point to the sitemap.
- Canonical and OG tags on public pages; Product JSON-LD that mirrors the **displayed** price; `noindex` on private pages (`/account`, `/cart`, and other private surfaces as listed).
- **JSON-LD safety:** serialize with `JSON.stringify(...).replace(/</g, "\\u003c")` before embedding in a `<script type="application/ld+json">` tag (Next.js JSON-LD guide pattern)—DB text must not break out of the script.
- **Preview hosts:** key noindex / robots disallow off `VERCEL_ENV !== "production"` (or origin ≠ production origin)—do **not** key off the `VERCEL_URL` hostname alone (branch aliases and custom preview domains differ from `VERCEL_URL`). Production keeps normal indexing.
- Existing `seo_entries` overrides on paths that already call `getSeo` still win. **Recommended default (pending owner confirmation):** `app/products/[slug]/page.tsx` and `app/shop/[slug]/page.tsx` honour `seo_entries` (path-keyed override wins over row title when present). See [Owner decisions](#owner-decisions-recommended-defaults).
- Absolute URLs / `metadataBase`: production origin / `NEXT_PUBLIC_SITE_URL` default is `https://earthhitta.vercel.app` (recommended default, pending owner confirmation; see Infra). No custom domain in this phase.

### Acceptance criteria

- [ ] Sitemap includes published products and excludes unpublished ones.
- [ ] Robots disallows `/admin` (and the other private prefixes) and references the sitemap.
- [ ] Product JSON-LD validates, matches displayed price, and is escaped with the `\\u003c` replace before the script tag.
- [ ] `/account` and `/cart` are noindex.
- [ ] Non-production (`VERCEL_ENV !== "production"`, or origin ≠ production origin) is fully noindex / disallow.
- [ ] Existing `seo_entries` overrides still win where already wired; product and collection pages honour `seo_entries` (recommended default, pending owner confirmation).
- [ ] Production `metadataBase` / sitemap origin defaults to `https://earthhitta.vercel.app` while `NEXT_PUBLIC_SITE_URL` is unset (recommended default, pending owner confirmation).
- [ ] Docs: PAGE_INVENTORY / APPLICATION_ARCHITECTURE / DEPLOYMENT if env name added, CHANGELOG, FEATURE_MAP.

### Expected behavior (tests)

**test:features** / route unit tests

- Sitemap builder fixture: published in, unpublished out.
- Robots output contains `Disallow: /admin` (and siblings) and sitemap URL.
- JSON-LD object price equals formatted/displayed cents for a fixture product; serializer escapes `<` to `\\u003c`.
- Metadata helper: private paths set `robots: { index: false }` (or equivalent).
- Preview-host helper: `VERCEL_ENV !== "production"` (and/or origin ≠ production origin) → noindex/disallow; production env → indexable public pages as designed.

### Business rules touched

- Public catalog visibility only (published).
- Prices remain seed placeholders; JSON-LD must not invent a different amount than the page shows.
- RLS never weakened; sitemap generation uses public/anon client patterns, not service role.

### Infra needed

- **DevOps (confirmed):** the only production domain today is `earthhitta.vercel.app`. `NEXT_PUBLIC_SITE_URL` is **unset**.
- **Default for this PR:** production `metadataBase` / sitemap origin = `https://earthhitta.vercel.app`. Preview deployments fall back to the platform `VERCEL_URL` env **name** (no `NEXT_PUBLIC_SITE_URL` required to ship).
- Optional later: set `NEXT_PUBLIC_SITE_URL` if the owner wants an override without a code change.
- No migration. No cron.

### Risk / blast radius

- **Low.** Wrong sitemap could omit pages or include drafts—filter on `published`. Canonicals use `https://earthhitta.vercel.app` until the owner confirms a different production origin.

---

## Build order

Build (and merge into `shop-on-supabase`) in this order:

1. **PR1** (P0 keys) — approved; unblocks honest RLS on public reads; devops already confirmed anon key + URL on Vercel prod/preview/development.
2. **PR3** (failed-payment expiry) — commerce; after PR1 so misconfigured keys are not compounding stock bugs in QA; hosted migration before `main`.
3. **PR5** (SEO) — default origin `https://earthhitta.vercel.app`; PR2–PR5 recommended defaults pending owner confirmation.
4. **PR2** (customer tracking) — shipments RPC migration; Cancel UI depends on Phase 1 cancel rules if those already merged.

**PR4** (admin order detail) waits until Phase 1 PR [#23](https://github.com/raghavrallan/EARTHHITTA/pull/23) merges—both touch the orders desk and `app/admin/desk.ts`. Each Phase 2 PR branches off `shop-on-supabase` as `dev/p2-prN-...`.

Do not open parallel merges that edit the same account query helpers or `expire_stale_orders` without rebasing onto the previous merged PR.

---

## Testing note (CI triggers)

`.github/workflows/ci.yml` runs on pull requests into **`main`**, **`shop-on-supabase`**, or **`dev/**`** (`pull_request.branches` widened in #38). Push triggers stay limited to `shop-on-supabase`. Phase 2 Dev PRs should target `shop-on-supabase` (or a `dev/**` integration branch) so the full suite—including `pnpm test:db`—runs on each synchronize. Do not rely on CI for pushes that never open (or update) a PR into those bases.

---

## Merge gate

Phase 2 does **not** merge to `main` until all of the following are true:

| Gate | Requirement |
| --- | --- |
| Owner approval | Status is “approved for PR1; PR2–PR5 calls use the recommended defaults, pending owner confirmation.” PR1 may ship under that status; PR2–PR5 ship on the recommended defaults until the owner confirms (or changes) those calls. Auditor sign-off on the spec text is separate. |
| Hosted migrations | Every Phase 2 migration (PR2 RPC and/or PR3 `expire_stale_orders` replacement) is applied on **hosted** Supabase; **devops confirms**. |
| Owner yes for prod | Owner explicitly yes’s production cutover / `main` merge. |
| CI green per PR | Per [TESTING_STRATEGY.md](../TESTING_STRATEGY.md) / `.github/workflows/ci.yml`: `lint`, `typecheck`, `build`, `test-features`, `migrations`, `test-db` (aggregate `status-check`). |
| Spec compliance | Diff matches this phase doc’s scope for that PR number; Phase 3 items absent. |
| Docs | BUGS / ISSUES_AND_RESOLUTIONS / FEATURE_MAP / workflows / page inventory / OPERATIONS / CHANGELOG as touched. |
| Security | No weakened RLS; no secrets or `.env` values in docs or commits; public clients never use the service role; admin actions still `requireAdmin()`. |
| Business rules | 19900 paise minimum unchanged; paid orders never expired/cancelled by expiry; stock restore exactly once; dummy/seed prices unchanged. |

Each of the five PRs is also blocked on merge into `shop-on-supabase` until CI is green and the auditor signs off against this spec.

---

## Owner decisions (recommended defaults)

Recorded 2026-12-17 ~02:41 IST as the recommended defaults for the former open owner calls. Each answer below is a **recommended default, pending owner confirmation**—not a closed owner sign-off. There is no open-questions list left in this doc; update these rows when the owner confirms or changes a call.

1. **PR2 — Customer shipment access:** **SECURITY DEFINER** RPC (status, courier, awb only; fixed `search_path`; `PUBLIC` execute revoked)—**not** an owner-scoped RLS select policy. *Recommended default, pending owner confirmation.*
2. **PR3 — Failed-payment window:** Orders still `placed` with `payment_status = 'failed'` expire after **30 minutes** and held stock is released. Runs on the existing `earthhitta-expire-stale-orders` `pg_cron` job (every 15 min); **no new schedule**. *Recommended default, pending owner confirmation.*
3. **PR4 — Refund notes (roadmap 3.3):** **No refund notes** in this phase (defer schema + desk field). *Recommended default, pending owner confirmation.*
4. **PR5 — SEO:** Product and collection pages honour `seo_entries` (path override wins). Prod domain / `NEXT_PUBLIC_SITE_URL` default is `https://earthhitta.vercel.app`. *Recommended default, pending owner confirmation.*

Schema shape for refund notes (later phase) and visual polish for new admin detail chrome remain owner/design calls; Dev should reuse desk-ui / account order patterns rather than invent a second language.

---

## Code vs docs conflicts

Do **not** resolve these in this docs-only PR beyond listing them (except the OPERATIONS leaked-password line, which this docs PR corrects).

| Topic | Code today | Docs today |
| --- | --- | --- |
| Service-role anon fallback | `lib/env.ts` + `proxy.ts` still fall back (BUGS open) | BUGS correctly open; some setup prose may still describe the home-page “fix” fallback as acceptable |
| Hosted service-role key | `createServiceClient` throws if unset (`lib/supabase/service.ts:6-8`); Vercel has no `SUPABASE_SERVICE_ROLE_KEY` (devops) | Was understated as ops-jobs-only; this docs PR lists all callers and opens a BUGS row |
| Unpaid stock hold | `expire_stale_orders` covers **unpaid** only; **failed** still holds stock | BUGS marks the indefinite unpaid-hold item **FIXED**; failed-payment hold is the remaining gap (this phase PR3) |
| Account Cancel | UI: any `placed`; RPC: refuses paid + any shipment | PAGE_INVENTORY: “Cancel while placed” with no payment/shipment clause |
| Leaked password protection | N/A (dashboard setting; Pro feature) | OPERATIONS said “Required”; this docs PR records skip on current plan with decision trail |
| `proxy.ts` vs publishable key | `proxy.ts:7` is anon \|\| service role; missing key → `NextResponse.next()` | Env helper accepts anon then publishable; PR1 requires proxy to match that order and fail closed |
| Webhook DB error leakage | `app/api/razorpay/webhook/route.ts:28`, `:62`, `:82` return `details: error.message` | Folded into Phase 2 PR3 scope (generic body; log server-side) |

---

## References

- [BUGS.md](../BUGS.md) (Supabase keys open item)
- [ADMIN_ROADMAP.md](../audit/ADMIN_ROADMAP.md) (§2.1 pack page, §3.5 print, deferred desk items)
- [OPERATIONS.md](../OPERATIONS.md) (payments, shipments, expiry, auth hardening)
- [FEATURE_MAP.md](../features/FEATURE_MAP.md)
- [TESTING_STRATEGY.md](../TESTING_STRATEGY.md)
- [phases/phase-1.md](phase-1.md) (cancel/fulfill/shipment desk rules this phase must not contradict)
