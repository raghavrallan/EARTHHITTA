# Phase 2 — Security, customer tracking, stock release, admin pack page, SEO

**Status:** Draft, pending owner approval. Spec (docs only). Dev builds five PRs against this document after the owner approves. The auditor reviews each PR against it. The test monitor turns the expected-behavior lists into tests.

**Base branch:** `shop-on-supabase`

**Source of scope:** Open item in [docs/BUGS.md](../BUGS.md) (Supabase keys / service-role fallback); customer shipment gap vs `shipments_admin` in `supabase/migrations/20261207233000_operations.sql`; failed-payment stock hold vs `expire_stale_orders` in `20261209200000_idempotency_expiry_rate_limit.sql`; [docs/audit/ADMIN_ROADMAP.md](../audit/ADMIN_ROADMAP.md) §2.1 / §3.5 (order pack page + print); missing `app/sitemap.ts` / `app/robots.ts` and root metadata. Current behavior was confirmed against `lib/**`, `proxy.ts`, `app/account/**`, `app/admin/**`, `app/api/razorpay/**`, `app/checkout/**`, `app/layout.tsx`, and `supabase/migrations/**` on `shop-on-supabase`.

**Owner ask (pending approval):** Docs writes `phase-2.md`. After the owner approves this draft, Dev builds the five PRs listed below into `shop-on-supabase`.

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
- Manual refund notes / Razorpay refund API (roadmap 3.3 — needs schema; see Open questions)
- Newsletter list, customer notes, stock ledger, bulk edit, discount codes, home content editors (3.6–3.12)
- Asia/Kolkata reporting window, admin error boundary, settings sanctuary copy, customer→orders link (1.14–1.15, 2.3–2.4)

---

## Current behavior anchors (do not guess)

| Concern | Code today |
| --- | --- |
| Anon key fallback | `supabaseAnonKey()` in `lib/env.ts` (lines 13–23): uses `NEXT_PUBLIC_SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; if both empty on the server, returns `SUPABASE_SERVICE_ROLE_KEY`. Open in [BUGS.md](../BUGS.md). |
| Proxy key fallback | `proxy.ts` line 7: `NEXT_PUBLIC_SUPABASE_ANON_KEY \|\| SUPABASE_SERVICE_ROLE_KEY`. Does **not** read `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. If url or key is missing, returns `NextResponse.next()` (does not throw). |
| Public catalog client | `createPublicClient` in `lib/supabase/public.ts` calls `supabaseAnonKey()` / `supabaseUrl()`. Catalog queries filter `.eq("published", true)` in `lib/queries/catalog.ts` (defense when the service key is used). |
| Account order detail | `app/account/orders/[id]/page.tsx`: address, lines, totals, `statusLabel` ∪ `paymentLabel`; no shipment fields. Cancel when `orderIsPlaced(order.status)` only (`lib/account.ts`)—does not check `payment_status` or shipments. |
| Account order card | `components/account/order-card.tsx`: `statusLabel` = placed / fulfilled / cancelled only. No payment label, no Expired. |
| Account order type | `lib/queries/account.ts`: `AccountOrder.status` is `"placed" \| "fulfilled" \| "cancelled"` (omits `expired`). Select has no `shipments` join. DB allows `expired` via `orders_status_check` in `20261209200000_idempotency_expiry_rate_limit.sql`. |
| Payment labels | `paymentLabel` in `lib/account.ts` already returns **Failed** when `paymentStatus === "failed"`. Detail page shows it; order card does not. |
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
| `proxy.ts` (line 7) | Uses anon **or** service role; ignores publishable; continues without session gates if both missing |
| `lib/supabase/public.ts` (`createPublicClient`) | Catalog / content reads via `supabaseAnonKey()` |
| Callers of public client | e.g. `lib/queries/catalog.ts`, `lib/queries/home.ts`, `lib/queries/content.ts` |
| Docs | [BUGS.md](../BUGS.md) open row; [SUPABASE_CONFIGURATION.md](../SUPABASE_CONFIGURATION.md) / [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md) if they describe the fallback |

### Scope

- `supabaseAnonKey()` must **never** return the service role key. If neither `NEXT_PUBLIC_SUPABASE_ANON_KEY` nor `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is set, throw a clear config error that names `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable remains an accepted alternate when present).
- `proxy.ts` must not fall back to `SUPABASE_SERVICE_ROLE_KEY`. Prefer the same anon-or-publishable resolution as `lib/env.ts`. If the public key is missing, fail closed with the same clear config error (do not silently `NextResponse.next()` with no auth client when the key was expected).
- Do not put the service role into any `NEXT_PUBLIC_*` variable.
- Keep service-role usage only in intentional server modules (`createServiceClient` and ops/webhook paths).

### Acceptance criteria

- [ ] With only `SUPABASE_SERVICE_ROLE_KEY` set (anon and publishable empty), `supabaseAnonKey()` throws naming `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- [ ] `proxy.ts` never constructs a Supabase client with the service role key.
- [ ] Anonymous storefront requests cannot see unpublished products (RLS + published filter still apply under the anon key).
- [ ] Docs: mark the Supabase-keys open item fixed in `docs/BUGS.md`; row in `docs/audit/ISSUES_AND_RESOLUTIONS.md`; `docs/audit/CHANGELOG.md`; env narrative in SUPABASE_CONFIGURATION / DEPLOYMENT if they still describe the fallback.

### Expected behavior (tests)

**test:features** (or a focused unit test of `supabaseAnonKey` / env helpers)

- With only the service role env name set and anon/publishable unset: calling the anon-key helper throws; message includes `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- With anon (or publishable) set: returns that value; never the service role string.

**Integration / storefront**

- Anonymous request against a DB that has an unpublished product: product does not appear in public catalog responses (regression after removing the service-role bypass).

### Business rules touched

- Auth / client privilege: public reads must use the publishable (anon) key so RLS applies.
- RLS never weakened.
- ₹199 minimum / stock / payments: untouched.

### Infra needed

- **DevOps (confirmed):** `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `NEXT_PUBLIC_SUPABASE_URL` are set in Vercel for **production**, **preview**, and **development**, so removing the service-role fallback will not break those builds. Env **names** only—never values.
- **Known gap:** `SUPABASE_SERVICE_ROLE_KEY` is **not** set in Vercel. `/api/ops/jobs` returns **500** until the owner adds that env **name** (value stays out of docs and git). Unrelated to PR1’s anon-key fix, but operators must not assume ops jobs work in hosted Vercel until it is set.
- No migration. No cron change.

### Risk / blast radius

- **Medium.** The site fails loudly if the public key is unset. That is intentional. DevOps already confirmed the anon key and URL are present on prod/preview/development, so the fail-closed path should not fire on those environments.

---

## PR 2 — Customer order tracking (shipment + labels + Cancel gate)

**Branch:** `dev/p2-pr2-customer-order-tracking`

**Priority:** P1

### Problem and value

`app/account/orders/[id]` shows no shipment data. `shipments` is admin-select-only (`shipments_admin`). `statusLabel` has no **Expired**; the account status union omits `expired`. Cancel is shown for every `placed` order even when `cancel_order` will refuse (paid, or blocking shipment). Customers need their own courier status, airway bill, and honest Cancel affordances.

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
- **Recommended default:** a `SECURITY DEFINER` RPC that returns only `status`, `courier`, and `awb` for an order the caller owns; fixed `search_path`; revoke execute from `PUBLIC`; grant only as needed to `authenticated`. Do **not** expose `last_error` or `label_url`. Leave `shipments_admin` unchanged.
- Alternative (Open question 1): an owner-scoped select policy—rejected as default because RLS cannot limit columns, so `last_error` / `label_url` would become readable.
- Add **Expired** to `statusLabel` (and extend `AccountOrder.status` to include `expired`). Keep payment **Failed** via `paymentLabel` on the detail page; surface payment failed on the order card if the card still hides payment state.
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

- Owner RPC (or policy): returns status/courier/awb for own order’s shipment.
- Other authenticated user: no row / permission error.
- Anon: cannot execute successfully / no data.
- Direct select of `shipments` as customer still fails under existing admin-only policy (if RPC path is chosen).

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

- **1 new migration** (RPC + grants/revokes, or owner select policy if owner picks that). Never edit old migration files.
- No new env vars. Cron unchanged.

### Risk / blast radius

- **Medium (RLS / PII).** Wrong policy could leak courier errors or label URLs. Wrong Cancel UI re-teaches customers a failing action. Prefer the narrow RPC default.

---

## PR 3 — Release stock for failed-payment placed orders

**Branch:** `dev/p2-pr3-release-failed-payment-stock`

**Priority:** P1

### Problem and value

`expire_stale_orders` only expires `payment_status = 'unpaid'`. `payment.failed` (webhook lines 73–80) and `markPaymentFailed` leave the order `placed` with `payment_status = 'failed'`, so reserved stock stays held forever. Extending expiry to failed (and unpaid) placed orders older than 30 minutes restores stock exactly once without touching paid orders.

### Affected code paths (real)

| Path | Role |
| --- | --- |
| `expire_stale_orders` | `20261209200000_idempotency_expiry_rate_limit.sql` |
| Cron schedule | `20261210050000_schedule_ops_crons.sql` (`earthhitta-expire-stale-orders`, every 15 min) |
| `app/api/razorpay/webhook/route.ts` | `payment.failed` (73–80); `payment.captured` expired refuse (39–41) |
| `app/checkout/actions.ts` (`markPaymentFailed`) | Sets failed; does not restore stock |
| Opportunistic call sites | `place_order` path still calls `expire_stale_orders` before insert (existing) |
| Docs | [OPERATIONS.md](../OPERATIONS.md), [BUSINESS_LOGIC.md](../BUSINESS_LOGIC.md) |

### Scope

- New migration **replaces** `expire_stale_orders` so `placed` orders that are **`failed` or `unpaid`** and older than **30 minutes** expire and get stock back **exactly once** (`expired_at` / idempotent update).
- **Paid** orders are never touched.
- Reuse the existing 15-minute `pg_cron` job; do not add Vercel cron.
- Do not change the **19900** paise minimum.
- Late `payment.captured` on an already-expired order remains refused and flagged for manual refund (existing webhook behavior—add/keep a regression test).
- Webhook / `markPaymentFailed` may keep only flipping `payment_status`; expiry owns stock release after the age gate (Open question 2 if a retry-payment window is desired instead).

### Acceptance criteria

- [ ] Failed placed order older than 30 minutes expires; stock restored once.
- [ ] Same order under 30 minutes: untouched.
- [ ] Paid order never expires under this function.
- [ ] Second run is idempotent (no double stock restore).
- [ ] Late `payment.captured` on expired order refused + refund flag path unchanged.
- [ ] Minimum order 19900 paise unchanged.
- [ ] Docs: OPERATIONS, BUSINESS_LOGIC, BUGS if a new open item is filed then closed, CHANGELOG, FEATURE_MAP / TESTING_STRATEGY as needed.

### Expected behavior (tests)

**test:db**

- Seed failed + placed, `created_at` older than 30 minutes → after `expire_stale_orders`, status `expired`, stock increased by line qty; second call changes nothing.
- Failed + placed, younger than 30 minutes → unchanged.
- Unpaid + placed, older than 30 minutes → still expires (regression).
- Paid + placed, older than 30 minutes → unchanged.
- Webhook-style: capture against expired order → refused / refund required (existing assertion extended if needed).

### Business rules touched

- Stock reservation: release on expiry for unpaid **and** failed placed orders after 30 minutes.
- Payments: failed does not book courier (unchanged); expired cannot be captured (unchanged).
- ₹199 minimum unchanged.
- RLS: function stays security definer / service_role-only execute as today.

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
- Use `requireAdmin` and existing RLS. No new mutations. Refund notes (roadmap 3.3) **out of scope** (needs schema—Open question 3).
- No Stitch admin order screen; reuse the account order layout patterns and have Stitch check the new desk page for structural parity with the account pack layout.

### Acceptance criteria

- [ ] Admin sees the full order detail fields listed above.
- [ ] Non-admin or signed-out user is redirected (same desk auth behavior as other `/admin` pages).
- [ ] Bad or unknown id → 404.
- [ ] Print stylesheet hides desk chrome.
- [ ] List + dashboard link to the detail route.
- [ ] Docs: PAGE_INVENTORY, APPLICATION_WORKFLOWS, FEATURE_MAP, CHANGELOG.

### Expected behavior (tests)

**test:features** / route helpers if extracted

- Print CSS presence / class contract if tested at unit level.

**Manual / auditor / auth**

- Admin session: 200 with fields.
- Customer session and signed-out: redirect away from desk.
- Unknown uuid: 404.

**Stitch**

- Structural check against account order pack layout.

### Business rules touched

- Admin-only read of PII and Razorpay ids.
- No cancel/fulfill/refund behavior changes in this PR (actions may link back to list rules from Phase 1).
- RLS never weakened.

### Infra needed

- None (no migration, no new env vars, no cron).

### Risk / blast radius

- **Low (Read).** Wrong auth gate would leak PII—keep `requireAdmin` + admin client. No commerce writes.

---

## PR 5 — SEO foundations

**Branch:** `dev/p2-pr5-seo-foundations`

**Priority:** P2

### Problem and value

There is no `app/sitemap.ts` or `app/robots.ts`. Root `layout.tsx` has no `metadataBase`, canonical, or OG. Product and collection pages ignore `seo_entries`, and there is no Product JSON-LD. Search engines lack a trustworthy map of published catalog and private routes are not disallowed.

### Affected code paths (real)

| Path | Role |
| --- | --- |
| New `app/sitemap.ts`, `app/robots.ts` | Sitemap + robots |
| `app/layout.tsx` | Add `metadataBase` / default OG as needed |
| Public pages’ `generateMetadata` | Canonical + OG; `getSeo` where applicable |
| `app/products/[slug]/page.tsx`, `app/shop/[slug]/page.tsx` | Today ignore `seo_entries` |
| `lib/queries/home.ts` (`getSeo`) | Existing override helper |
| Private routes | `/admin`, `/account`, `/cart`, `/checkout`, `/api` |

### Scope

- Sitemap of **published** products, collections, journal posts, and static public pages.
- `robots`: disallow `/admin`, `/account`, `/cart`, `/checkout`, `/api`; point to the sitemap.
- Canonical and OG tags on public pages; Product JSON-LD that mirrors the **displayed** price; `noindex` on private pages (`/account`, `/cart`, and other private surfaces as listed).
- Existing `seo_entries` overrides on paths that already call `getSeo` still win. Whether product/collection pages should honour `seo_entries` is Open question 4 (default recommendation: yes, path-keyed override wins over row title when present).
- Absolute URLs / `metadataBase`: use the devops defaults in Infra below. Whether a custom domain replaces the Vercel hostname stays Open question 5.

### Acceptance criteria

- [ ] Sitemap includes published products and excludes unpublished ones.
- [ ] Robots disallows `/admin` (and the other private prefixes) and references the sitemap.
- [ ] Product JSON-LD validates and matches displayed price.
- [ ] `/account` and `/cart` are noindex.
- [ ] Existing `seo_entries` overrides still win where already wired.
- [ ] Docs: PAGE_INVENTORY / APPLICATION_ARCHITECTURE / DEPLOYMENT if env name added, CHANGELOG, FEATURE_MAP.

### Expected behavior (tests)

**test:features** / route unit tests

- Sitemap builder fixture: published in, unpublished out.
- Robots output contains `Disallow: /admin` (and siblings) and sitemap URL.
- JSON-LD object price equals formatted/displayed cents for a fixture product.
- Metadata helper: private paths set `robots: { index: false }` (or equivalent).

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

- **Low.** Wrong sitemap could omit pages or include drafts—filter on `published`. Canonicals use the devops default above until a custom domain is chosen (Open question 5).

---

## Merge order

Merge into `shop-on-supabase` strictly in order:

1. **PR1** (P0 keys) — unblocks honest RLS on public reads; devops already confirmed anon key + URL on Vercel prod/preview/development.
2. **PR2** (customer tracking) — may ship the shipments RPC migration; Cancel UI depends on Phase 1 cancel rules if those already merged.
3. **PR3** (failed-payment expiry) — commerce; after PR1 so misconfigured keys are not compounding stock bugs in QA; hosted migration before `main`.
4. **PR4** (admin order detail) — independent Read work; can rebase freely but merge after P0.
5. **PR5** (SEO) — last; default origin `https://earthhitta.vercel.app` (custom domain still an open question).

Do not open parallel merges that edit the same account query helpers or `expire_stale_orders` without rebasing onto the previous merged PR.

---

## Testing note (CI triggers)

`.github/workflows/ci.yml` runs on pull requests into **`main`** or **`shop-on-supabase`** only (`pull_request.branches: [main, shop-on-supabase]`). Until devops widens that trigger, **test commits go straight onto Dev’s PR branch** (the five `dev/p2-pr*` branches targeting `shop-on-supabase`) so the full suite—including `pnpm test:db`—runs on those commits. Do not rely on CI for pushes that never open (or update) a PR into those two bases.

---

## Merge gate

Phase 2 does **not** merge to `main` until all of the following are true:

| Gate | Requirement |
| --- | --- |
| Owner approval | This draft is approved (status leaves “pending owner approval”). |
| Hosted migrations | Every Phase 2 migration (PR2 RPC and/or PR3 `expire_stale_orders` replacement) is applied on **hosted** Supabase; **devops confirms**. |
| Owner yes for prod | Owner explicitly yes’s production cutover / `main` merge. |
| CI green per PR | Per [TESTING_STRATEGY.md](../TESTING_STRATEGY.md) / `.github/workflows/ci.yml`: `lint`, `typecheck`, `build`, `test-features`, `migrations`, `test-db` (aggregate `status-check`). |
| Spec compliance | Diff matches this phase doc’s scope for that PR number; Phase 3 items absent. |
| Docs | BUGS / ISSUES_AND_RESOLUTIONS / FEATURE_MAP / workflows / page inventory / OPERATIONS / CHANGELOG as touched. |
| Security | No weakened RLS; no secrets or `.env` values in docs or commits; public clients never use the service role; admin actions still `requireAdmin()`. |
| Business rules | 19900 paise minimum unchanged; paid orders never expired/cancelled by expiry; stock restore exactly once; dummy/seed prices unchanged. |

Each of the five PRs is also blocked on merge into `shop-on-supabase` until CI is green and the auditor signs off against this spec.

---

## Open questions (owner calls)

1. **Customer shipment access (PR2):** Prefer the recommended **SECURITY DEFINER RPC** (status, courier, awb only; fixed `search_path`; `PUBLIC` execute revoked), or an **owner-scoped select policy** on `shipments` (cannot hide `last_error` / `label_url`)?
2. **Failed-payment window (PR3):** Expire failed/unpaid placed orders at **30 minutes** (default, matches today’s unpaid expiry), or add a **retry-payment window** (does not exist today)?
3. **Refund notes (roadmap 3.3):** Defer entirely to a later phase (default), or schedule a schema + desk field once PR4 exists?
4. **seo_entries on product/collection (PR5):** Should `app/products/[slug]` and `app/shop/[slug]` honour `seo_entries` (path override wins), or keep row-derived titles only?
5. **Custom domain? (PR5):** DevOps default for production is `https://earthhitta.vercel.app` (`NEXT_PUBLIC_SITE_URL` unset; previews use `VERCEL_URL`). Does the owner want a **custom domain** instead, and if so should it be wired via `NEXT_PUBLIC_SITE_URL`?

Schema shape for refund notes and visual polish for new admin detail chrome are owner/design calls; Dev should reuse desk-ui / account order patterns rather than invent a second language.

---

## Code vs docs conflicts

Do **not** resolve these in this docs-only PR beyond listing them (except the OPERATIONS leaked-password line, which this docs PR corrects).

| Topic | Code today | Docs today |
| --- | --- | --- |
| Service-role anon fallback | `lib/env.ts` + `proxy.ts` still fall back (BUGS open) | BUGS correctly open; some setup prose may still describe the home-page “fix” fallback as acceptable |
| Unpaid stock hold | `expire_stale_orders` covers **unpaid** only; **failed** still holds stock | BUGS marks the indefinite unpaid-hold item **FIXED**; failed-payment hold is the remaining gap (this phase PR3) |
| Account Cancel | UI: any `placed`; RPC: refuses paid + any shipment | PAGE_INVENTORY: “Cancel while placed” with no payment/shipment clause |
| Leaked password protection | N/A (dashboard setting; Pro feature) | OPERATIONS said “Required”; this docs PR changes it to **skipped on the current plan** |
| `proxy.ts` vs publishable key | Proxy checks anon \|\| service role only | Env helper also accepts `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |

---

## References

- [BUGS.md](../BUGS.md) (Supabase keys open item)
- [ADMIN_ROADMAP.md](../audit/ADMIN_ROADMAP.md) (§2.1 pack page, §3.5 print, deferred desk items)
- [OPERATIONS.md](../OPERATIONS.md) (payments, shipments, expiry, auth hardening)
- [FEATURE_MAP.md](../features/FEATURE_MAP.md)
- [TESTING_STRATEGY.md](../TESTING_STRATEGY.md)
- [phases/phase-1.md](phase-1.md) (cancel/fulfill/shipment desk rules this phase must not contradict)
