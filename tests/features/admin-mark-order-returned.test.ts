// feature: admin-mark-order-returned
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import {
  canMarkOrderReturned,
  customerOrderStats,
  dashboardFigures,
  isPaidRevenueOrder,
  mapOrderActionError,
  unitsSold,
} from "../../app/admin/desk.ts";
import { markOrderReturnedFormSchema } from "../../lib/validation.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestBag = {
  __featureTest?: {
    profile?: { id: string; role: string };
    supabase?: unknown;
    calls?: string[];
  };
  __featureStubControl?: FeatureStubControl;
};

function featureBag(): FeatureTestBag {
  return globalThis as FeatureTestBag;
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

async function enableStubs() {
  const control = featureBag().__featureStubControl;
  assert.ok(control, "feature stub control missing; load tests/loaders/register.mjs");
  await control.enable();
}

async function disableStubs() {
  const control = featureBag().__featureStubControl;
  if (control) {
    await control.disable();
  }
}

const VALID_ORDER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const MIGRATION = "supabase/migrations/20261224130000_mark_order_returned.sql";

type RpcCall = { name: string; args: Record<string, unknown> };

function markReturnedSupabaseStub(options: {
  data?: Record<string, unknown> | null;
  error?: { message: string } | null;
  calls: RpcCall[];
}) {
  return {
    async rpc(name: string, args: Record<string, unknown>) {
      options.calls.push({ name, args });
      return {
        data: options.data === undefined ? { ok: true, already_returned: false, returned_at: "2026-12-24T12:00:00.000Z" } : options.data,
        error: options.error ?? null,
      };
    },
  };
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

let markOrderReturnedAction: typeof import("../../app/admin/orders/actions.ts").markOrderReturnedAction;

before(async () => {
  await enableStubs();
  ({ markOrderReturnedAction } = await import("../../app/admin/orders/actions.ts"));
  await disableStubs();
});

afterEach(() => {
  delete featureBag().__featureTest;
});

// --- 1. Migration contract ---------------------------------------------------

test("mark_order_returned migration restores stock once, pins search_path, and revokes PUBLIC/anon execute", () => {
  const sql = readRepo(MIGRATION);

  assert.match(sql, /add column if not exists returned_at timestamptz null/);
  assert.match(sql, /create or replace function public\.mark_order_returned\(p_order uuid\)/);
  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path = public/);
  assert.match(sql, /if not public\.is_admin\(\)/);
  assert.match(sql, /if v_returned_at is not null/);
  assert.match(sql, /already_returned', true/);
  assert.match(sql, /status in \('booked', 'in_transit', 'delivered', 'returned'\)/);
  assert.match(sql, /stock = p\.stock \+ i\.quantity/);
  assert.match(sql, /revoke all on function public\.mark_order_returned\(uuid\) from public/);
  assert.match(sql, /revoke all on function public\.mark_order_returned\(uuid\) from anon/);
  assert.match(sql, /grant execute on function public\.mark_order_returned\(uuid\) to authenticated/);
  assert.match(sql, /o\.returned_at is null/);
  assert.equal(/create or replace function public\.cancel_order/i.test(sql), false);
});

// --- 2. Revenue exclusion helpers -------------------------------------------

test("isPaidRevenueOrder excludes returned_at and still includes paid non-cancelled without it", () => {
  assert.equal(isPaidRevenueOrder({ status: "placed", payment_status: "paid" }), true);
  assert.equal(isPaidRevenueOrder({ status: "placed", payment_status: "paid", returned_at: null }), true);
  assert.equal(isPaidRevenueOrder({ status: "fulfilled", payment_status: "paid", returned_at: undefined }), true);
  assert.equal(
    isPaidRevenueOrder({ status: "placed", payment_status: "paid", returned_at: "2026-12-24T12:00:00.000Z" }),
    false,
  );
  assert.equal(
    isPaidRevenueOrder({ status: "cancelled", payment_status: "paid", returned_at: null }),
    false,
  );
  assert.equal(isPaidRevenueOrder({ status: "placed", payment_status: "unpaid", returned_at: null }), false);
});

test("dashboard revenue, spentCents, and unitsSold exclude returned orders", () => {
  assert.deepEqual(
    dashboardFigures([
      { status: "placed", payment_status: "paid", total_cents: 4000, returned_at: null },
      {
        status: "fulfilled",
        payment_status: "paid",
        total_cents: 2500,
        returned_at: "2026-12-24T12:00:00.000Z",
      },
      { status: "placed", payment_status: "unpaid", total_cents: 7000, returned_at: null },
    ]),
    { activeCount: 3, paidCount: 1, revenue: 4000, average: 4000, placed: 2, awaitingPayment: 1 },
  );

  const stats = customerOrderStats([
    {
      user_id: "a",
      phone: "9000000001",
      created_at: "2026-12-02T00:00:00.000Z",
      status: "placed",
      payment_status: "paid",
      total_cents: 4000,
      returned_at: null,
    },
    {
      user_id: "a",
      phone: "9000000002",
      created_at: "2026-12-08T00:00:00.000Z",
      status: "fulfilled",
      payment_status: "paid",
      total_cents: 9000,
      returned_at: "2026-12-24T12:00:00.000Z",
    },
  ]);
  assert.equal(stats.get("a")?.orderCount, 2);
  assert.equal(stats.get("a")?.spentCents, 4000);

  const sold = unitsSold(
    [
      { id: "paid", status: "placed", payment_status: "paid", returned_at: null },
      {
        id: "returned",
        status: "fulfilled",
        payment_status: "paid",
        returned_at: "2026-12-24T12:00:00.000Z",
      },
    ],
    [
      { product_id: "tea", quantity: 2, order_id: "paid" },
      { product_id: "tea", quantity: 5, order_id: "returned" },
    ],
  );
  assert.equal(sold.get("tea"), 2);
});

test("canMarkOrderReturned requires paid + eligible shipment and hides once returned_at is set", () => {
  const paid = { payment_status: "paid", returned_at: null as string | null };
  assert.equal(canMarkOrderReturned(paid, { status: "booked", awb: null }), true);
  assert.equal(canMarkOrderReturned(paid, { status: "in_transit", awb: "AWB1" }), true);
  assert.equal(canMarkOrderReturned(paid, { status: "delivered", awb: null }), true);
  assert.equal(canMarkOrderReturned(paid, { status: "returned", awb: null }), true);
  assert.equal(canMarkOrderReturned(paid, { status: "queued", awb: null }), false);
  assert.equal(canMarkOrderReturned(paid, null), false);
  assert.equal(canMarkOrderReturned({ payment_status: "unpaid", returned_at: null }, { status: "booked", awb: null }), false);
  assert.equal(
    canMarkOrderReturned(
      { payment_status: "paid", returned_at: "2026-12-24T12:00:00.000Z" },
      { status: "returned", awb: null },
    ),
    false,
  );
});

test("mapOrderActionError maps mark_order_returned privilege and eligibility messages", () => {
  assert.equal(
    mapOrderActionError("Only an administrator can mark an order returned"),
    "Only an administrator can mark an order returned.",
  );
  assert.equal(
    mapOrderActionError("Only a paid order can be marked returned"),
    "Only a paid order can be marked returned.",
  );
  assert.equal(
    mapOrderActionError("Only a shipped order can be marked returned"),
    "Only a shipped order can be marked returned.",
  );
});

// --- 3. Form schema + desk UI wiring ----------------------------------------

test("markOrderReturnedFormSchema requires a uuid order id", () => {
  assert.equal(markOrderReturnedFormSchema.safeParse({ orderId: VALID_ORDER_ID }).success, true);
  assert.equal(markOrderReturnedFormSchema.safeParse({ orderId: "not-a-uuid" }).success, false);
  assert.equal(markOrderReturnedFormSchema.safeParse({ orderId: "" }).success, false);
  assert.equal(markOrderReturnedFormSchema.safeParse({}).success, false);
});

test("order detail mounts OrderReturnConfirm and action uses requireAdmin plus mark_order_returned", () => {
  const page = readRepo("app/admin/orders/[id]/page.tsx");
  const actions = readRepo("app/admin/orders/actions.ts");
  const component = readRepo("components/admin/order-return-confirm.tsx");

  assert.match(page, /requireAdmin\(/);
  assert.match(page, /OrderReturnConfirm/);
  assert.match(component, /form action=\{markOrderReturnedAction\}/);
  assert.match(component, /Confirm return & restore stock/);
  assert.match(actions, /"use server"/);
  assert.match(actions, /requireAdmin\(/);
  assert.match(actions, /markOrderReturnedFormSchema/);
  assert.match(actions, /rpc\(["']mark_order_returned["']/);
  assert.match(actions, /Order was already marked returned\./);
  assert.match(actions, /revalidatePath\(["']\/admin\/customers["']\)/);
  assert.match(actions, /revalidatePath\(["']\/admin\/products["']\)/);
  assert.equal(actions.includes("createAdminClient"), false);
  assert.equal(actions.includes("createServiceClient"), false);
});

// --- 4. markOrderReturnedAction behavior ------------------------------------

test("markOrderReturnedAction denies a non-admin before calling the RPC", async () => {
  await enableStubs();
  const rpcCalls: RpcCall[] = [];
  featureBag().__featureTest = {
    profile: { id: ADMIN_ID, role: "customer" },
    supabase: markReturnedSupabaseStub({ calls: rpcCalls }),
    calls: [],
  };

  const form = new FormData();
  form.set("orderId", VALID_ORDER_ID);
  const digest = await catchRedirect(() => markOrderReturnedAction(form));
  assert.match(digest, /not admin|NEXT_REDIRECT|\/account/);
  assert.equal(rpcCalls.length, 0);
  await disableStubs();
});

test("markOrderReturnedAction rejects an invalid order id without calling the RPC", async () => {
  await enableStubs();
  const rpcCalls: RpcCall[] = [];
  featureBag().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: markReturnedSupabaseStub({ calls: rpcCalls }),
    calls: [],
  };

  const form = new FormData();
  form.set("orderId", "not-a-uuid");
  const digest = await catchRedirect(() => markOrderReturnedAction(form));
  assert.match(digest, /notice=/);
  assert.equal(rpcCalls.length, 0);
  await disableStubs();
});

test("markOrderReturnedAction calls mark_order_returned, revalidates desk paths, and notices success", async () => {
  await enableStubs();
  const rpcCalls: RpcCall[] = [];
  const calls: string[] = [];
  featureBag().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: markReturnedSupabaseStub({
      data: { ok: true, already_returned: false, returned_at: "2026-12-24T12:00:00.000Z" },
      calls: rpcCalls,
    }),
    calls,
  };

  const form = new FormData();
  form.set("orderId", VALID_ORDER_ID);
  const digest = await catchRedirect(() => markOrderReturnedAction(form));

  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0]?.name, "mark_order_returned");
  assert.deepEqual(rpcCalls[0]?.args, { p_order: VALID_ORDER_ID });
  assert.ok(calls.includes(`revalidatePath:/admin/orders/${VALID_ORDER_ID}`));
  assert.ok(calls.includes("revalidatePath:/admin/orders"));
  assert.ok(calls.includes("revalidatePath:/admin"));
  assert.ok(calls.includes("revalidatePath:/admin/customers"));
  assert.ok(calls.includes("revalidatePath:/admin/products"));
  assert.match(digest, /Return(\+|%20| )confirmed/);
  assert.match(digest, /Stock(\+|%20| )restored/);
  await disableStubs();
});

test("markOrderReturnedAction surfaces the already-returned notice on duplicate submit", async () => {
  await enableStubs();
  const rpcCalls: RpcCall[] = [];
  featureBag().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: markReturnedSupabaseStub({
      data: { ok: true, already_returned: true, returned_at: "2026-12-24T11:00:00.000Z" },
      calls: rpcCalls,
    }),
    calls: [],
  };

  const form = new FormData();
  form.set("orderId", VALID_ORDER_ID);
  const digest = await catchRedirect(() => markOrderReturnedAction(form));

  assert.equal(rpcCalls.length, 1);
  assert.match(digest, /already(\+|%20| )marked(\+|%20| )returned/);
  await disableStubs();
});

