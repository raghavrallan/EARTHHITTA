// feature: return-requests
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import {
  BLOCKING_RETURN_STATUSES,
  RETURN_WINDOW_DAYS,
  canApproveReturnRequest,
  canCompleteReturnRequest,
  canRejectReturnRequest,
  evaluateReturnRequestEligibility,
  hasBlockingReturnRequest,
  isWithinReturnWindow,
  parseReturnRequestStatusFilter,
  returnIneligibilityMessage,
  returnRequestStatusFilterToDb,
  returnRequestStatusLabel,
} from "../../lib/returns.ts";
import {
  adminReturnRequestActionSchema,
  submitReturnRequestSchema,
} from "../../lib/validation.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestGlob = {
  __featureTest?: {
    profile?: { id: string; role: string };
    supabase?: unknown;
    calls?: string[];
  };
  __featureStubControl?: FeatureStubControl;
};

function featureGlob(): FeatureTestGlob {
  return globalThis as FeatureTestGlob;
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

async function enableStubs() {
  const control = featureGlob().__featureStubControl;
  assert.ok(control, "feature stub control missing; load tests/loaders/register.mjs");
  await control.enable();
}

async function disableStubs() {
  const control = featureGlob().__featureStubControl;
  if (control) {
    await control.disable();
  }
}

async function catchRedirect(run: () => Promise<void>): Promise<string> {
  try {
    await run();
    assert.fail("expected redirect");
  } catch (error) {
    assert.ok(error instanceof Error);
    return String((error as { digest?: string }).digest ?? error.message);
  }
}

const ORDER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const REQUEST_ID = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const ADMIN_ID = "22222222-2222-4222-8222-222222222222";
const MIGRATION = "supabase/migrations/20261224190000_return_requests.sql";

const deliveredAt = "2026-12-20T12:00:00.000Z";
const nowInsideWindow = new Date("2026-12-24T12:00:00.000Z");
const nowOutsideWindow = new Date("2026-12-28T12:00:01.000Z");

type RpcCall = { name: string; args: Record<string, unknown> };
type TableCall = {
  op: string;
  table?: string;
  values?: Record<string, unknown>;
  filters?: Array<{ column: string; value: unknown }>;
  select?: string;
};

function eligibleOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: ORDER_ID,
    payment_status: "paid",
    returned_at: null,
    user_id: USER_ID,
    ...overrides,
  };
}

function submitReturnSupabaseStub(options: {
  calls: TableCall[];
  order?: Record<string, unknown> | null;
  orderError?: { message: string } | null;
  windowRow?: { shipment_status: string | null; delivered_at: string | null } | null;
  windowError?: { message: string } | null;
  existingRows?: Array<{ status: string }> | null;
  existingError?: { message: string } | null;
  insertError?: { message: string; code?: string } | null;
}) {
  return {
    rpc(name: string, args: Record<string, unknown>) {
      options.calls.push({ op: "rpc", table: name, values: args });
      if (name !== "get_own_order_return_window") {
        return {
          maybeSingle: async () => ({
            data: null,
            error: { message: `unexpected rpc ${name}` },
          }),
        };
      }
      return {
        maybeSingle: async () => ({
          data:
            options.windowRow === undefined
              ? {
                  shipment_status: "delivered",
                  // Relative to wall clock: submitReturnRequest evaluates the
                  // 7-day window with real new Date() (no injectable now).
                  delivered_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
                }
              : options.windowRow,
          error: options.windowError ?? null,
        }),
      };
    },
    from(table: string) {
      const filters: Array<{ column: string; value: unknown }> = [];
      let selectCols: string | null = null;

      const selectChain = {
        eq(column: string, value: unknown) {
          filters.push({ column, value });
          return selectChain;
        },
        maybeSingle: async () => {
          options.calls.push({
            op: "select-maybe",
            table,
            select: selectCols ?? undefined,
            filters: [...filters],
          });
          if (table === "orders") {
            return {
              data: options.order === undefined ? eligibleOrder() : options.order,
              error: options.orderError ?? null,
            };
          }
          return { data: null, error: null };
        },
        then(
          resolve: (value: { data: unknown; error: unknown }) => unknown,
          reject?: (reason: unknown) => unknown,
        ) {
          options.calls.push({
            op: "select",
            table,
            select: selectCols ?? undefined,
            filters: [...filters],
          });
          if (table === "return_requests") {
            return Promise.resolve({
              data: options.existingRows === undefined ? [] : options.existingRows,
              error: options.existingError ?? null,
            }).then(resolve, reject);
          }
          return Promise.resolve({ data: null, error: null }).then(resolve, reject);
        },
      };

      return {
        select(columns: string) {
          selectCols = columns;
          return selectChain;
        },
        insert(values: Record<string, unknown>) {
          options.calls.push({ op: "insert", table, values });
          return Promise.resolve({ data: null, error: options.insertError ?? null });
        },
      };
    },
  };
}

function adminReturnSupabaseStub(options: {
  rpcCalls: RpcCall[];
  data?: Record<string, unknown> | null;
  error?: { message: string } | null;
  orderEmail?: { id: string; email: string | null; full_name: string | null; id_text: string | null } | null;
}) {
  return {
    async rpc(name: string, args: Record<string, unknown>) {
      options.rpcCalls.push({ name, args });
      return {
        data:
          options.data === undefined
            ? { ok: true, already: false, status: "approved", order_id: ORDER_ID }
            : options.data,
        error: options.error ?? null,
      };
    },
    from(table: string) {
      assert.equal(table, "orders");
      return {
        select() {
          return {
            eq() {
              return {
                maybeSingle: async () => ({
                  data:
                    options.orderEmail === undefined
                      ? {
                          id: ORDER_ID,
                          email: "buyer@earthhitta.test",
                          full_name: "Buyer",
                          id_text: "ord-1",
                        }
                      : options.orderEmail,
                  error: null,
                }),
              };
            },
          };
        },
      };
    },
  };
}

let submitReturnRequest: typeof import("../../app/account/orders/actions.ts").submitReturnRequest;
let approveReturnRequestAction: typeof import("../../app/admin/returns/actions.ts").approveReturnRequestAction;
let rejectReturnRequestAction: typeof import("../../app/admin/returns/actions.ts").rejectReturnRequestAction;
let completeReturnRequestAction: typeof import("../../app/admin/returns/actions.ts").completeReturnRequestAction;

before(async () => {
  await enableStubs();
  ({ submitReturnRequest } = await import("../../app/account/orders/actions.ts"));
  ({
    approveReturnRequestAction,
    rejectReturnRequestAction,
    completeReturnRequestAction,
  } = await import("../../app/admin/returns/actions.ts"));
  await disableStubs();
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
});

// --- 1. Pure eligibility & window helpers ------------------------------------

test("RETURN_WINDOW_DAYS is 7 and blocking statuses are open/approved/completed", () => {
  assert.equal(RETURN_WINDOW_DAYS, 7);
  assert.deepEqual(BLOCKING_RETURN_STATUSES, ["open", "approved", "completed"]);
  assert.equal(hasBlockingReturnRequest(["rejected"]), false);
  assert.equal(hasBlockingReturnRequest(["open"]), true);
  assert.equal(hasBlockingReturnRequest(["approved"]), true);
  assert.equal(hasBlockingReturnRequest(["completed"]), true);
  assert.equal(hasBlockingReturnRequest([]), false);
});

test("isWithinReturnWindow allows delivery day through day 7 and rejects before delivery or past day 7", () => {
  assert.equal(isWithinReturnWindow(deliveredAt, nowInsideWindow), true);
  assert.equal(isWithinReturnWindow(deliveredAt, new Date(deliveredAt)), true);
  assert.equal(
    isWithinReturnWindow(deliveredAt, new Date("2026-12-27T12:00:00.000Z")),
    true,
  );
  assert.equal(isWithinReturnWindow(deliveredAt, nowOutsideWindow), false);
  assert.equal(
    isWithinReturnWindow(deliveredAt, new Date("2026-12-19T12:00:00.000Z")),
    false,
  );
  assert.equal(isWithinReturnWindow("not-a-date", nowInsideWindow), false);
});

test("evaluateReturnRequestEligibility accepts paid + delivered within 7 days + unreturned + no active request", () => {
  assert.deepEqual(
    evaluateReturnRequestEligibility({
      paymentStatus: "paid",
      returnedAt: null,
      shipmentStatus: "delivered",
      deliveredAt,
      existingStatuses: [],
      now: nowInsideWindow,
    }),
    { eligible: true },
  );
  assert.deepEqual(
    evaluateReturnRequestEligibility({
      paymentStatus: "paid",
      returnedAt: null,
      shipmentStatus: "delivered",
      deliveredAt,
      existingStatuses: ["rejected"],
      now: nowInsideWindow,
    }),
    { eligible: true },
  );
});

test("evaluateReturnRequestEligibility rejects unpaid, undelivered, outside window, returned, and active request", () => {
  assert.deepEqual(
    evaluateReturnRequestEligibility({
      paymentStatus: "unpaid",
      returnedAt: null,
      shipmentStatus: "delivered",
      deliveredAt,
      existingStatuses: [],
      now: nowInsideWindow,
    }),
    { eligible: false, reason: "not_paid" },
  );
  assert.deepEqual(
    evaluateReturnRequestEligibility({
      paymentStatus: "failed",
      returnedAt: null,
      shipmentStatus: "delivered",
      deliveredAt,
      existingStatuses: [],
      now: nowInsideWindow,
    }),
    { eligible: false, reason: "not_paid" },
  );
  assert.deepEqual(
    evaluateReturnRequestEligibility({
      paymentStatus: "paid",
      returnedAt: "2026-12-22T00:00:00.000Z",
      shipmentStatus: "delivered",
      deliveredAt,
      existingStatuses: [],
      now: nowInsideWindow,
    }),
    { eligible: false, reason: "already_returned" },
  );
  assert.deepEqual(
    evaluateReturnRequestEligibility({
      paymentStatus: "paid",
      returnedAt: null,
      shipmentStatus: "in_transit",
      deliveredAt,
      existingStatuses: [],
      now: nowInsideWindow,
    }),
    { eligible: false, reason: "not_delivered" },
  );
  assert.deepEqual(
    evaluateReturnRequestEligibility({
      paymentStatus: "paid",
      returnedAt: null,
      shipmentStatus: null,
      deliveredAt: null,
      existingStatuses: [],
      now: nowInsideWindow,
    }),
    { eligible: false, reason: "not_delivered" },
  );
  assert.deepEqual(
    evaluateReturnRequestEligibility({
      paymentStatus: "paid",
      returnedAt: null,
      shipmentStatus: "delivered",
      deliveredAt,
      existingStatuses: [],
      now: nowOutsideWindow,
    }),
    { eligible: false, reason: "outside_window" },
  );
  assert.deepEqual(
    evaluateReturnRequestEligibility({
      paymentStatus: "paid",
      returnedAt: null,
      shipmentStatus: "delivered",
      deliveredAt: null,
      existingStatuses: [],
      now: nowInsideWindow,
    }),
    { eligible: false, reason: "outside_window" },
  );
  assert.deepEqual(
    evaluateReturnRequestEligibility({
      paymentStatus: "paid",
      returnedAt: null,
      shipmentStatus: "delivered",
      deliveredAt,
      existingStatuses: ["open"],
      now: nowInsideWindow,
    }),
    { eligible: false, reason: "already_requested" },
  );
  assert.deepEqual(
    evaluateReturnRequestEligibility({
      paymentStatus: "paid",
      returnedAt: null,
      shipmentStatus: "delivered",
      deliveredAt,
      existingStatuses: ["completed"],
      now: nowInsideWindow,
    }),
    { eligible: false, reason: "already_requested" },
  );
});

test("returnIneligibilityMessage and admin transition helpers match SQL rules", () => {
  assert.match(returnIneligibilityMessage("not_paid"), /paid, delivered/i);
  assert.match(returnIneligibilityMessage("already_returned"), /already marked returned/i);
  assert.match(returnIneligibilityMessage("not_delivered"), /after the shipment is delivered/i);
  assert.match(returnIneligibilityMessage("outside_window"), /7-day return window/i);
  assert.match(returnIneligibilityMessage("already_requested"), /already open or resolved/i);

  assert.equal(canApproveReturnRequest("open"), true);
  assert.equal(canApproveReturnRequest("approved"), false);
  assert.equal(canRejectReturnRequest("open"), true);
  assert.equal(canRejectReturnRequest("approved"), true);
  assert.equal(canRejectReturnRequest("completed"), false);
  assert.equal(canCompleteReturnRequest("approved"), true);
  assert.equal(canCompleteReturnRequest("open"), false);
});

test("admin returns status filter parses unknown to all and maps to DB status", () => {
  assert.equal(parseReturnRequestStatusFilter("open"), "open");
  assert.equal(parseReturnRequestStatusFilter("APPROVED"), "approved");
  assert.equal(parseReturnRequestStatusFilter("nope"), "all");
  assert.equal(parseReturnRequestStatusFilter(""), "all");
  assert.equal(parseReturnRequestStatusFilter(null), "all");
  assert.equal(returnRequestStatusFilterToDb("all"), null);
  assert.equal(returnRequestStatusFilterToDb("rejected"), "rejected");
  assert.equal(returnRequestStatusLabel("completed"), "Completed");
});

// --- 2. Zod schemas ----------------------------------------------------------

test("submitReturnRequestSchema requires uuid order id and trimmed reason 1..1000", () => {
  assert.equal(
    submitReturnRequestSchema.safeParse({ orderId: ORDER_ID, reason: "Wrong size" }).success,
    true,
  );
  assert.equal(
    submitReturnRequestSchema.safeParse({ orderId: "not-a-uuid", reason: "Wrong size" }).success,
    false,
  );
  assert.equal(
    submitReturnRequestSchema.safeParse({ orderId: ORDER_ID, reason: "" }).success,
    false,
  );
  assert.equal(
    submitReturnRequestSchema.safeParse({ orderId: ORDER_ID, reason: "   " }).success,
    false,
  );
  assert.equal(
    submitReturnRequestSchema.safeParse({ orderId: ORDER_ID, reason: "x".repeat(1001) }).success,
    false,
  );
  assert.equal(
    submitReturnRequestSchema.safeParse({ orderId: ORDER_ID, reason: "x".repeat(1000) }).success,
    true,
  );
});

test("adminReturnRequestActionSchema requires uuid request id and optional note ≤1000", () => {
  assert.equal(
    adminReturnRequestActionSchema.safeParse({ requestId: REQUEST_ID }).success,
    true,
  );
  assert.equal(
    adminReturnRequestActionSchema.safeParse({
      requestId: REQUEST_ID,
      adminNote: "Looks fine",
    }).success,
    true,
  );
  assert.equal(
    adminReturnRequestActionSchema.safeParse({ requestId: "bad" }).success,
    false,
  );
  assert.equal(
    adminReturnRequestActionSchema.safeParse({
      requestId: REQUEST_ID,
      adminNote: "n".repeat(1001),
    }).success,
    false,
  );
});

// --- 3. Migration contract ---------------------------------------------------

test("return_requests migration enables RLS, revokes anon, pins SECURITY DEFINER RPCs, uses now(), leaves get_own_order_shipment untouched", () => {
  const sql = readRepo(MIGRATION);

  assert.match(sql, /create table public\.return_requests/);
  assert.match(sql, /alter table public\.return_requests enable row level security/);
  assert.match(sql, /revoke all on public\.return_requests from anon/);
  assert.match(sql, /revoke update, delete on public\.return_requests from authenticated/);
  assert.match(sql, /return_requests_one_open_per_order_idx/);
  assert.match(sql, /where \(status = 'open'\)/);
  assert.equal(
    /create policy\s+\w+\s+on\s+public\.return_requests\s+for\s+update\b/i.test(sql),
    false,
    "customers must not get an UPDATE policy",
  );
  assert.equal(
    /create policy\s+\w+\s+on\s+public\.return_requests\s+for\s+delete\b/i.test(sql),
    false,
    "customers must not get a DELETE policy",
  );
  assert.equal(/to anon\b/i.test(sql), false, "anon must not receive a return_requests policy");
  // RPC bodies may use SELECT ... FOR UPDATE; that is not a customer UPDATE policy.

  for (const fn of [
    "is_order_return_eligible",
    "get_own_order_return_window",
    "approve_return_request",
    "reject_return_request",
    "complete_return_request",
  ]) {
    assert.match(sql, new RegExp(`create or replace function public\\.${fn}`, "i"));
    assert.match(sql, new RegExp(`security definer`, "i"));
    assert.match(sql, new RegExp(`revoke all on function public\\.${fn}[\\s\\S]*?from public`, "i"));
    assert.match(sql, new RegExp(`revoke all on function public\\.${fn}[\\s\\S]*?from anon`, "i"));
  }

  assert.match(sql, /set search_path = public, pg_temp/);
  assert.match(sql, /v_now timestamptz := now\(\)/);
  assert.match(sql, /new\.updated_at = now\(\)/);
  assert.equal(
    /timezone\s*\(\s*['"]utc['"]\s*,\s*now\s*\(\s*\)\s*\)/i.test(sql),
    false,
    "timestamps must use now(), not timezone('utc', now())",
  );

  assert.match(sql, /public\.mark_order_returned\(v_order_id\)/);
  assert.match(sql, /get_own_order_shipment is intentionally untouched/i);
  assert.equal(
    /create or replace function public\.get_own_order_shipment/i.test(sql),
    false,
    "3C.4 must not redefine get_own_order_shipment",
  );
  assert.equal(
    /drop function[\s\S]*get_own_order_shipment/i.test(sql),
    false,
    "3C.4 must not drop get_own_order_shipment",
  );
});

// --- 4. UI wiring ------------------------------------------------------------

test("account order detail mounts ReturnRequestPanel with return window + status display", () => {
  const page = readRepo("app/account/orders/[id]/page.tsx");
  const panel = readRepo("components/account/return-request-panel.tsx");

  assert.match(page, /ReturnRequestPanel/);
  assert.match(page, /getAccountOrderReturnWindow/);
  // Session-RLS helper (layout already gated) — no page-level requireProfile/getUser.
  assert.match(page, /listAccountReturnRequestsFromSession/);
  assert.match(page, /getAccountOrderFromSession/);
  // Comment may mention requireProfile()/getUser(); assert no real call sites.
  assert.equal(/requireProfile\s*\(\s*["'`]/m.test(page), false);
  assert.equal(/await\s+requireProfile\s*\(/.test(page), false);
  assert.equal(/supabase\.auth\.getUser|\.auth\.getUser\s*\(/.test(page), false);
  assert.match(page, /notFound\s*\(/);
  assert.match(panel, /form action=\{submitReturnRequest\}/);
  assert.match(panel, /Submit return request/);
  assert.match(panel, /returnRequestStatusLabel/);
  assert.match(panel, /evaluateReturnRequestEligibility/);
  assert.match(panel, /RETURN_WINDOW_DAYS/);
  assert.match(panel, /Desk note:/);
});

test("admin returns queue wires approve/reject/complete and desk chrome links Returns", () => {
  const page = readRepo("app/admin/returns/page.tsx");
  const chrome = readRepo("app/admin/desk-chrome.tsx");
  const actions = readRepo("app/admin/returns/actions.ts");

  assert.match(page, /requireAdmin\(/);
  assert.match(page, /from\(["']return_requests["']\)/);
  assert.match(page, /approveReturnRequestAction/);
  assert.match(page, /rejectReturnRequestAction/);
  assert.match(page, /completeReturnRequestAction/);
  assert.match(page, /mark_order_returned/);
  assert.match(chrome, /href:\s*["']\/admin\/returns["']/);
  assert.match(chrome, /label:\s*["']Returns["']/);
  assert.match(chrome, /pathname\.startsWith\(["']\/admin\/returns["']\)/);

  assert.match(actions, /"use server"/);
  assert.match(actions, /requireAdmin\(/);
  assert.match(actions, /adminReturnRequestActionSchema/);
  assert.match(actions, /rpc\(["']approve_return_request["']/);
  assert.match(actions, /rpc\(["']reject_return_request["']/);
  assert.match(actions, /rpc\(["']complete_return_request["']/);
  assert.match(actions, /enqueueOrderReturnedEmail/);
  assert.equal(actions.includes("createAdminClient"), false);
  assert.equal(actions.includes("createServiceClient"), false);
});

test("submitReturnRequest action uses requireProfile, zod, eligibility, and user-safe insert mapping", () => {
  const actions = readRepo("app/account/orders/actions.ts");
  assert.match(actions, /"use server"/);
  assert.match(actions, /requireProfile\(["']\/account\/orders["']\)/);
  assert.match(actions, /submitReturnRequestSchema/);
  assert.match(actions, /evaluateReturnRequestEligibility/);
  assert.match(actions, /get_own_order_return_window/);
  assert.match(actions, /from\(["']return_requests["']\)\.insert\(/);
  assert.match(actions, /mapReturnInsertError/);
  assert.match(actions, /notice\(parsed\.data\.orderId, mapReturnInsertError\(error\)\)/);
  assert.match(actions, /A return request is already open for this order\./);
  assert.match(actions, /This order is not eligible for a return request\./);
  assert.match(actions, /The return request could not be submitted\./);
  assert.equal(actions.includes("createAdminClient"), false);
  assert.equal(actions.includes("createServiceClient"), false);
});

// --- 5. submitReturnRequest behavior ----------------------------------------

test("submitReturnRequest rejects invalid order id / reason without inserting", async () => {
  await enableStubs();
  const calls: TableCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    supabase: submitReturnSupabaseStub({ calls }),
    calls: [],
  };

  const badId = new FormData();
  badId.set("orderId", "not-a-uuid");
  badId.set("reason", "Wrong size");
  const badIdDigest = await catchRedirect(() => submitReturnRequest(badId));
  assert.match(badIdDigest, /\/account\/orders\?notice=/);
  assert.equal(calls.some((call) => call.op === "insert"), false);

  const badReason = new FormData();
  badReason.set("orderId", ORDER_ID);
  badReason.set("reason", "   ");
  const badReasonDigest = await catchRedirect(() => submitReturnRequest(badReason));
  assert.match(badReasonDigest, new RegExp(`/account/orders/${ORDER_ID}\\?notice=`));
  assert.equal(calls.some((call) => call.op === "insert"), false);
  await disableStubs();
});

test("submitReturnRequest rejects when signed out / unauthenticated", async () => {
  await enableStubs();
  const calls: TableCall[] = [];
  featureGlob().__featureTest = {
    supabase: submitReturnSupabaseStub({ calls }),
    calls: [],
  };

  const form = new FormData();
  form.set("orderId", ORDER_ID);
  form.set("reason", "Wrong size");
  const digest = await catchRedirect(() => submitReturnRequest(form));
  assert.match(digest, /profile not set|NEXT_REDIRECT|\/login/);
  assert.equal(calls.some((call) => call.op === "insert"), false);
  await disableStubs();
});

test("submitReturnRequest inserts an open request and UUID-checked redirects on success", async () => {
  await enableStubs();
  const calls: TableCall[] = [];
  const revalidateCalls: string[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    supabase: submitReturnSupabaseStub({ calls }),
    calls: revalidateCalls,
  };

  const form = new FormData();
  form.set("orderId", ORDER_ID);
  form.set("reason", "Arrived damaged");
  const digest = await catchRedirect(() => submitReturnRequest(form));

  const insert = calls.find((call) => call.op === "insert");
  assert.ok(insert);
  assert.deepEqual(insert.values, {
    order_id: ORDER_ID,
    user_id: USER_ID,
    reason: "Arrived damaged",
    status: "open",
    admin_note: null,
    resolved_at: null,
  });
  assert.ok(revalidateCalls.includes(`revalidatePath:/account/orders/${ORDER_ID}`));
  assert.ok(revalidateCalls.includes("revalidatePath:/account/orders"));
  assert.ok(revalidateCalls.includes("revalidatePath:/admin/returns"));
  assert.match(digest, new RegExp(`/account/orders/${ORDER_ID}\\?notice=`));
  assert.match(digest, /Return(\+|%20| )request(\+|%20| )submitted/);
  await disableStubs();
});

test("submitReturnRequest maps insert failures to user-safe copy without leaking DB/RLS text", async () => {
  await enableStubs();

  async function runWithInsertError(error: { message: string; code?: string }) {
    const calls: TableCall[] = [];
    featureGlob().__featureTest = {
      profile: { id: USER_ID, role: "customer" },
      supabase: submitReturnSupabaseStub({ calls, insertError: error }),
      calls: [],
    };
    const form = new FormData();
    form.set("orderId", ORDER_ID);
    form.set("reason", "Wrong size");
    return catchRedirect(() => submitReturnRequest(form));
  }

  const duplicate = await runWithInsertError({
    code: "23505",
    message: 'duplicate key value violates unique constraint "return_requests_one_open_per_order_idx"',
  });
  assert.match(duplicate, /already(\+|%20| )open/);
  assert.equal(/duplicate key|return_requests_one_open/i.test(duplicate), false);

  const rls = await runWithInsertError({
    code: "42501",
    message: "new row violates row-level security policy for table \"return_requests\"",
  });
  assert.match(rls, /not(\+|%20| )eligible/);
  assert.equal(/row-level security|42501/i.test(rls), false);

  const generic = await runWithInsertError({
    message: "connection reset by postgres host xyz",
  });
  assert.match(generic, /could(\+|%20| )not(\+|%20| )be(\+|%20| )submitted/);
  assert.equal(/connection reset|postgres/i.test(generic), false);

  await disableStubs();
});

// --- 6. Admin return actions -------------------------------------------------

test("approveReturnRequestAction denies non-admin and rejects invalid request id", async () => {
  await enableStubs();
  const rpcCalls: RpcCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    supabase: adminReturnSupabaseStub({ rpcCalls }),
    calls: [],
  };
  const form = new FormData();
  form.set("requestId", REQUEST_ID);
  const denied = await catchRedirect(() => approveReturnRequestAction(form));
  assert.match(denied, /not admin|NEXT_REDIRECT|\/account/);
  assert.equal(rpcCalls.length, 0);

  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: adminReturnSupabaseStub({ rpcCalls }),
    calls: [],
  };
  const bad = new FormData();
  bad.set("requestId", "not-a-uuid");
  const invalid = await catchRedirect(() => approveReturnRequestAction(bad));
  assert.match(invalid, /\/admin\/returns\?/);
  assert.equal(rpcCalls.length, 0);
  await disableStubs();
});

test("approveReturnRequestAction calls approve_return_request RPC", async () => {
  await enableStubs();
  const rpcCalls: RpcCall[] = [];
  const calls: string[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: adminReturnSupabaseStub({
      rpcCalls,
      data: { ok: true, already: false, status: "approved" },
    }),
    calls,
  };
  const form = new FormData();
  form.set("requestId", REQUEST_ID);
  form.set("adminNote", "OK");
  const digest = await catchRedirect(() => approveReturnRequestAction(form));
  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0]?.name, "approve_return_request");
  assert.deepEqual(rpcCalls[0]?.args, {
    p_request_id: REQUEST_ID,
    p_admin_note: "OK",
  });
  assert.ok(calls.includes("revalidatePath:/admin/returns"));
  assert.match(digest, /Return(\+|%20| )request(\+|%20| )approved/);
  await disableStubs();
});

test("rejectReturnRequestAction and completeReturnRequestAction wire RPCs with admin-only authz", async () => {
  await enableStubs();

  const rejectCalls: RpcCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: adminReturnSupabaseStub({
      rpcCalls: rejectCalls,
      data: { ok: true, already: false, status: "rejected" },
    }),
    calls: [],
  };
  const rejectForm = new FormData();
  rejectForm.set("requestId", REQUEST_ID);
  const rejectDigest = await catchRedirect(() => rejectReturnRequestAction(rejectForm));
  assert.equal(rejectCalls[0]?.name, "reject_return_request");
  assert.match(rejectDigest, /rejected/);

  const completeCalls: RpcCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: adminReturnSupabaseStub({
      rpcCalls: completeCalls,
      data: {
        ok: true,
        already: false,
        status: "completed",
        order_id: ORDER_ID,
        mark_order_returned: { ok: true, already_returned: false },
      },
    }),
    calls: [],
  };
  const completeForm = new FormData();
  completeForm.set("requestId", REQUEST_ID);
  const completeDigest = await catchRedirect(() => completeReturnRequestAction(completeForm));
  assert.equal(completeCalls[0]?.name, "complete_return_request");
  assert.deepEqual(completeCalls[0]?.args, {
    p_request_id: REQUEST_ID,
    p_admin_note: null,
  });
  assert.match(completeDigest, /mark_order_returned|Stock(\+|%20| )restored|completed/i);

  const nonAdminCalls: RpcCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    supabase: adminReturnSupabaseStub({ rpcCalls: nonAdminCalls }),
    calls: [],
  };
  const denied = await catchRedirect(() => completeReturnRequestAction(completeForm));
  assert.match(denied, /not admin|NEXT_REDIRECT|\/account/);
  assert.equal(nonAdminCalls.length, 0);
  await disableStubs();
});
