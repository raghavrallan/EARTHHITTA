// feature: discount-codes
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import {
  DISCOUNT_TYPES,
  computeDiscountPaise,
  discountCodeFormSchema,
  mapDiscountError,
  normalizeDiscountCode,
} from "../../lib/discounts.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestGlob = {
  __featureTest?: {
    profile?: { id: string; role: string; email?: string; full_name?: string };
    serviceClient?: unknown;
    supabase?: unknown;
    calls?: unknown;
    chargesCard?: boolean;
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

async function catchRedirect(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
    assert.fail("expected redirect");
  } catch (error) {
    assert.ok(error instanceof Error);
    return String((error as { digest?: string }).digest ?? error.message);
  }
}

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ORDER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const KEY_ID = "rzp_test_discount_key";
const SQL_TOTAL_CENTS = 20160;
const MINIMUM_ORDER_PAISE = 19900;

const envKeys = ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "SUPABASE_SERVICE_ROLE_KEY"] as const;
const savedEnv = new Map<string, string | undefined>();

function snapshotEnv() {
  for (const key of envKeys) {
    savedEnv.set(key, process.env[key]);
  }
}

function restoreEnv() {
  for (const key of envKeys) {
    const value = savedEnv.get(key);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

function setPayEnv() {
  process.env.RAZORPAY_KEY_ID = KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret_not_used";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
}

type PlaceOrderRpcCall = {
  name: string;
  args: Record<string, unknown>;
};

type ServiceCall = {
  op: string;
  table?: string;
  values?: Record<string, unknown>;
  filters?: Array<{ kind: string; column: string; value: unknown }>;
};

function shippingForm(): FormData {
  const form = new FormData();
  form.set("fullName", "Buyer Test");
  form.set("line1", "12 Spice Lane");
  form.set("city", "Kochi");
  form.set("region", "Kerala");
  form.set("postalCode", "682001");
  form.set("country", "India");
  form.set("phone", "9876543210");
  form.set("idempotencyKey", `idem-discount-${Date.now()}`);
  return form;
}

function placeOrderSupabaseStub(options: {
  orderId?: string;
  rpcCalls: PlaceOrderRpcCall[];
  placeError?: { message: string; code?: string } | null;
  quoteItemCount?: number;
  orderTotalCents?: number;
}) {
  return {
    async rpc(name: string, args?: Record<string, unknown>) {
      options.rpcCalls.push({ name, args: args ? { ...args } : {} });
      if (name === "cart_quote") {
        return { data: [{ item_count: options.quoteItemCount ?? 1 }], error: null };
      }
      if (name === "place_order") {
        if (options.placeError) {
          return { data: null, error: options.placeError };
        }
        return { data: options.orderId ?? ORDER_ID, error: null };
      }
      throw new Error(`unexpected rpc ${name}`);
    },
    from(table: string) {
      const filters: Array<{ kind: string; column: string; value: unknown }> = [];
      return {
        select(columns: string) {
          assert.ok(typeof columns === "string");
          return {
            eq(column: string, value: unknown) {
              filters.push({ kind: "eq", column, value });
              return {
                async single() {
                  assert.equal(table, "orders");
                  return {
                    data: {
                      id: options.orderId ?? ORDER_ID,
                      user_id: USER_ID,
                      email: "buyer@example.com",
                      full_name: "Buyer Test",
                      phone: "9876543210",
                      total_cents: options.orderTotalCents ?? SQL_TOTAL_CENTS,
                      payment_status: "unpaid",
                    },
                    error: null,
                  };
                },
              };
            },
          };
        },
      };
    },
  };
}

function placeOrderServiceStub(options: {
  calls: ServiceCall[];
  updateData?: { id: string } | null;
}) {
  return {
    from(table: string) {
      const filters: Array<{ kind: string; column: string; value: unknown }> = [];
      let updateValues: Record<string, unknown> | null = null;
      const chain = {
        update(values: Record<string, unknown>) {
          updateValues = values;
          return chain;
        },
        eq(column: string, value: unknown) {
          filters.push({ kind: "eq", column, value });
          return chain;
        },
        is(column: string, value: unknown) {
          filters.push({ kind: "is", column, value });
          return chain;
        },
        select(columns: string) {
          assert.ok(typeof columns === "string");
          return chain;
        },
        async maybeSingle() {
          options.calls.push({
            op: "update",
            table,
            values: updateValues ?? undefined,
            filters: [...filters],
          });
          return {
            data: options.updateData === undefined ? { id: ORDER_ID } : options.updateData,
            error: null,
          };
        },
      };
      return chain;
    },
  };
}

snapshotEnv();

let placeOrder: typeof import("../../app/checkout/actions.ts").placeOrder;
let createRazorpayOrder: typeof import("../../lib/payments/razorpay.ts").createRazorpayOrder;

before(async () => {
  await enableStubs();
  ({ placeOrder } = await import("../../app/checkout/actions.ts"));
  await disableStubs();
  ({ createRazorpayOrder } = await import("../../lib/payments/razorpay.ts"));
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  restoreEnv();
  await disableStubs();
});

// --- Pure helpers: normalize / validate --------------------------------------

test("normalizeDiscountCode trims, uppercases, and returns null for blank input", () => {
  assert.equal(normalizeDiscountCode(null), null);
  assert.equal(normalizeDiscountCode(undefined), null);
  assert.equal(normalizeDiscountCode(""), null);
  assert.equal(normalizeDiscountCode("   "), null);
  assert.equal(normalizeDiscountCode("  save10  "), "SAVE10");
  assert.equal(normalizeDiscountCode("spring_sale"), "SPRING_SALE");
  assert.equal(normalizeDiscountCode("A1"), "A1");
  assert.equal(normalizeDiscountCode("AB-CD_12"), "AB-CD_12");
});

test("normalizeDiscountCode rejects stacking separators and invalid charset/length", () => {
  assert.throws(() => normalizeDiscountCode("SAVE10,EXTRA"), /one discount code only/i);
  assert.throws(() => normalizeDiscountCode("SAVE10 EXTRA"), /one discount code only/i);
  assert.throws(() => normalizeDiscountCode("SAVE10;EXTRA"), /one discount code only/i);
  assert.throws(() => normalizeDiscountCode("SAVE10|EXTRA"), /one discount code only/i);
  assert.throws(() => normalizeDiscountCode("SAVE10/EXTRA"), /one discount code only/i);
  assert.throws(() => normalizeDiscountCode("X"), /valid discount code/i);
  assert.throws(() => normalizeDiscountCode("A".repeat(65)), /valid discount code/i);
  assert.throws(() => normalizeDiscountCode("SAVE@10"), /valid discount code/i);
  assert.throws(() => normalizeDiscountCode("SAVE.10"), /valid discount code/i);
  assert.throws(() => normalizeDiscountCode("-SAVE10"), /valid discount code/i);
});

test("discountCodeFormSchema accepts blank/optional and one valid code; rejects stacked codes", () => {
  assert.equal(discountCodeFormSchema.safeParse(undefined).success, true);
  assert.equal(discountCodeFormSchema.safeParse("").success, true);
  assert.equal(discountCodeFormSchema.safeParse("   ").success, true);

  const ok = discountCodeFormSchema.safeParse("  save10 ");
  assert.equal(ok.success, true);
  if (ok.success) {
    assert.equal(ok.data, "SAVE10");
  }

  const stacked = discountCodeFormSchema.safeParse("SAVE10,EXTRA");
  assert.equal(stacked.success, false);
  if (!stacked.success) {
    assert.match(stacked.error.issues[0]?.message ?? "", /one discount code only/i);
  }

  const bad = discountCodeFormSchema.safeParse("!");
  assert.equal(bad.success, false);
});

// --- Pure helpers: discount math + floor -------------------------------------

test("computeDiscountPaise mirrors SQL percent and fixed math capped at subtotal", () => {
  assert.deepEqual([...DISCOUNT_TYPES], ["percent", "fixed"]);

  assert.equal(computeDiscountPaise(22400, "percent", 10), 2240);
  assert.equal(computeDiscountPaise(22400, "percent", 100), 22400);
  assert.equal(computeDiscountPaise(19900, "percent", 15), Math.round((19900 * 15) / 100));

  assert.equal(computeDiscountPaise(22400, "fixed", 2500), 2500);
  assert.equal(computeDiscountPaise(22400, "fixed", 50000), 22400);
  assert.equal(computeDiscountPaise(0, "fixed", 100), 0);
});

test("computeDiscountPaise rejects invalid inputs", () => {
  assert.throws(() => computeDiscountPaise(-1, "percent", 10), /non-negative integer/i);
  assert.throws(() => computeDiscountPaise(1.5, "percent", 10), /non-negative integer/i);
  assert.throws(() => computeDiscountPaise(100, "percent", 0), /positive integer/i);
  assert.throws(() => computeDiscountPaise(100, "percent", 101), /cannot exceed 100/i);
  assert.throws(() => computeDiscountPaise(100, "fixed", -5), /positive integer/i);
  assert.throws(
    () => computeDiscountPaise(100, "bogus" as "percent", 10),
    /percent or fixed/i,
  );
});

test("post-discount minimum floor of 19900 paise is enforced by total arithmetic", () => {
  const subtotal = 22400;
  const shipping = 0;
  const tax = 0;

  const safeDiscount = computeDiscountPaise(subtotal, "fixed", 2500);
  const safeTotal = subtotal + shipping + tax - safeDiscount;
  assert.ok(safeTotal >= MINIMUM_ORDER_PAISE);

  const floorBreaking = computeDiscountPaise(subtotal, "fixed", 3000);
  const brokenTotal = subtotal + shipping + tax - floorBreaking;
  assert.ok(brokenTotal < MINIMUM_ORDER_PAISE);
  assert.equal(brokenTotal, 19400);
});

test("mapDiscountError maps SQL rejection messages to clean checkout copy", () => {
  assert.equal(mapDiscountError(null), null);
  assert.equal(mapDiscountError(""), null);
  assert.equal(mapDiscountError("Minimum order is ₹199."), null);

  assert.equal(
    mapDiscountError("That discount code is not valid yet"),
    "That discount code is not valid yet.",
  );
  assert.equal(
    mapDiscountError("That discount code has expired"),
    "That discount code has expired.",
  );
  assert.equal(
    mapDiscountError("That discount code is not active"),
    "That discount code is not available.",
  );
  assert.equal(
    mapDiscountError("That discount code is not valid"),
    "That discount code is not valid.",
  );
  assert.equal(
    mapDiscountError("That discount code needs a higher subtotal"),
    "That discount code needs a higher bag total.",
  );
  assert.equal(
    mapDiscountError("That discount code has been fully used"),
    "That discount code has been fully used.",
  );
  assert.equal(
    mapDiscountError("That discount code has reached its limit for this customer"),
    "That discount code has reached its limit for your account.",
  );
  assert.equal(
    mapDiscountError("Order total after discount is below the minimum"),
    "The order total after discount is below the minimum.",
  );
  assert.equal(
    mapDiscountError("Enter one discount code only"),
    "Enter one discount code only.",
  );
  assert.equal(
    mapDiscountError("Some unknown discount code failure"),
    "That discount code could not be applied.",
  );

  // Generic SQL / internal errors are not promo copy — callers fall through to dbMessage.
  assert.equal(mapDiscountError("permission denied for table discount_codes"), null);
  assert.equal(mapDiscountError("permission denied for table orders"), null);
  assert.equal(mapDiscountError("relation \"carts\" does not exist"), null);
  assert.equal(mapDiscountError("column total_cents does not exist"), null);
  assert.equal(mapDiscountError("SQLSTATE 23505"), null);
  assert.equal(mapDiscountError("Error: stack trace at Object.<anonymous>"), null);
  assert.equal(mapDiscountError("Your bag is empty"), null);
  assert.equal(mapDiscountError("Sign in to place an order"), null);
});

// --- Source contracts --------------------------------------------------------

test("discount migration wires tables, RLS, quote_amounts, and 9-arg place_order", () => {
  const sql = readRepo("supabase/migrations/20261225000000_discount_codes.sql");

  assert.match(sql, /create table public\.discount_codes/);
  assert.match(sql, /create table public\.discount_redemptions/);
  assert.match(sql, /discount_codes_code_charset_chk/);
  assert.match(sql, /code ~ '\^\[A-Z0-9\]\[A-Z0-9_-\]\{1,63\}\$'/);
  assert.match(sql, /discount_codes_select_admin/);
  assert.match(sql, /discount_redemptions_select_admin/);
  assert.match(sql, /revoke all on public\.discount_codes from anon/);
  assert.match(sql, /revoke all on public\.discount_redemptions from anon/);
  assert.match(sql, /revoke insert, update, delete on public\.discount_redemptions from anon, authenticated/);

  assert.match(sql, /drop function if exists public\.quote_amounts\(integer\)/);
  assert.match(sql, /p_discount_code text default null/);
  assert.match(sql, /Order total after discount is below the minimum/);
  assert.match(sql, /drop function if exists public\.place_order\(text, text, text, text, text, text, text, text\)/);
  assert.match(
    sql,
    /create or replace function public\.place_order\(\s*p_full_name text,[\s\S]*p_discount_code text default null/,
  );
  assert.match(sql, /used_count = used_count \+ 1/);
  assert.match(sql, /insert into public\.discount_redemptions/);
});

test("checkout placeOrder forwards optional discountCode and never client totals", () => {
  const actions = readRepo("app/checkout/actions.ts");
  assert.match(actions, /discountCodeFormSchema/);
  assert.match(actions, /mapDiscountError/);
  assert.match(
    actions,
    /discountCode\s*\?\s*mapDiscountError\(error\.message\)\s*:\s*null/,
  );
  assert.match(actions, /textField\(formData,\s*["']discountCode["']\)/);
  assert.match(actions, /p_discount_code/);
  assert.match(actions, /createRazorpayOrder\(row\.total_cents,\s*row\.id\)/);
  assert.match(actions, /orders\.total_cents/);
  assert.equal(actions.includes("p_discount_cents"), false);
  assert.equal(actions.includes("discount_cents:"), false);
  assert.equal(actions.includes("discountCents"), false);
  assert.equal(/p_total_cents|total_cents:\s*Number|totalCents/.test(actions), false);
});

test("createRazorpayOrder documents SQL total_cents and rejects sub-100 amounts", async () => {
  const source = readRepo("lib/payments/razorpay.ts");
  assert.match(source, /orders\.total_cents/);
  assert.match(source, /post-discount/);
  assert.match(source, /Never trust a client-supplied discount or total/);

  setPayEnv();
  const originalFetch = globalThis.fetch;
  const bodies: unknown[] = [];
  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body ?? "{}")));
    return new Response(JSON.stringify({ id: "order_live_stub" }), { status: 200 });
  }) as typeof fetch;

  try {
    await assert.rejects(() => createRazorpayOrder(99, ORDER_ID), /at least 100 paise/i);
    const id = await createRazorpayOrder(SQL_TOTAL_CENTS, ORDER_ID);
    assert.equal(id, "order_live_stub");
    assert.deepEqual(bodies[0], {
      amount: SQL_TOTAL_CENTS,
      currency: "INR",
      receipt: ORDER_ID,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// --- placeOrder + Razorpay integration (stubbed) -----------------------------

test("placeOrder forwards optional single discountCode and strips forged amount fields", async () => {
  const rpcCalls: PlaceOrderRpcCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer", email: "buyer@example.com" },
    chargesCard: false,
    supabase: placeOrderSupabaseStub({ orderId: ORDER_ID, rpcCalls }),
    calls: [],
  };

  const form = shippingForm();
  form.set("discountCode", "  save10 ");
  form.set("discount_cents", "99999");
  form.set("discountCents", "99999");
  form.set("total_cents", "100");
  form.set("totalCents", "100");

  await enableStubs();
  try {
    const digest = await catchRedirect(() => placeOrder({ status: "idle", message: "" }, form));
    assert.match(digest, new RegExp(ORDER_ID));
  } finally {
    await disableStubs();
  }

  const place = rpcCalls.find((call) => call.name === "place_order");
  assert.ok(place, "place_order rpc was not called");
  assert.equal(place.args.p_discount_code, "SAVE10");
  assert.equal("discount_cents" in place.args, false);
  assert.equal("discountCents" in place.args, false);
  assert.equal("p_discount_cents" in place.args, false);
  assert.equal("total_cents" in place.args, false);
  assert.equal("totalCents" in place.args, false);
  assert.equal("p_total_cents" in place.args, false);
});

test("placeOrder omits p_discount_code when the field is blank", async () => {
  const rpcCalls: PlaceOrderRpcCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    chargesCard: false,
    supabase: placeOrderSupabaseStub({ orderId: ORDER_ID, rpcCalls }),
    calls: [],
  };

  const form = shippingForm();
  form.set("discountCode", "   ");

  await enableStubs();
  try {
    await catchRedirect(() => placeOrder({ status: "idle", message: "" }, form));
  } finally {
    await disableStubs();
  }

  const place = rpcCalls.find((call) => call.name === "place_order");
  assert.ok(place);
  assert.equal("p_discount_code" in place.args, false);
});

test("placeOrder rejects stacked discount codes before calling place_order", async () => {
  const rpcCalls: PlaceOrderRpcCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    chargesCard: false,
    supabase: placeOrderSupabaseStub({ orderId: ORDER_ID, rpcCalls }),
    calls: [],
  };

  const form = shippingForm();
  form.set("discountCode", "SAVE10,EXTRA");

  await enableStubs();
  try {
    const result = await placeOrder({ status: "idle", message: "" }, form);
    assert.equal(result.status, "error");
    assert.match(result.message ?? "", /one discount code only/i);
  } finally {
    await disableStubs();
  }

  assert.equal(rpcCalls.some((call) => call.name === "place_order"), false);
});

test("placeOrder maps invalid/expired/exhausted/below-floor SQL errors to clean copy", async () => {
  await enableStubs();

  const cases: Array<{ sql: string; expect: RegExp }> = [
    { sql: "That discount code is not valid", expect: /not valid/i },
    { sql: "That discount code has expired", expect: /expired/i },
    { sql: "That discount code has been fully used", expect: /fully used/i },
    {
      sql: "Order total after discount is below the minimum",
      expect: /below the minimum/i,
    },
    { sql: "That discount code is not active", expect: /not available/i },
    { sql: "That discount code is not valid yet", expect: /not valid yet/i },
    {
      sql: "That discount code needs a higher subtotal",
      expect: /higher bag total/i,
    },
  ];

  for (const entry of cases) {
    const rpcCalls: PlaceOrderRpcCall[] = [];
    featureGlob().__featureTest = {
      profile: { id: USER_ID, role: "customer" },
      chargesCard: false,
      supabase: placeOrderSupabaseStub({
        rpcCalls,
        placeError: { message: entry.sql },
      }),
      calls: [],
    };
    const form = shippingForm();
    form.set("discountCode", "SAVE10");
    const result = await placeOrder({ status: "idle", message: "" }, form);
    assert.equal(result.status, "error");
    assert.match(result.message ?? "", entry.expect);
    assert.equal(/sqlstate|permission denied|stack/i.test(result.message ?? ""), false);
  }
});

test("placeOrder skips mapDiscountError when no discount code was submitted", async () => {
  await enableStubs();

  // Even if the SQL text looks promo-related, blank/missing code must use dbMessage.
  const rpcCallsPromoLooking: PlaceOrderRpcCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    chargesCard: false,
    supabase: placeOrderSupabaseStub({
      rpcCalls: rpcCallsPromoLooking,
      placeError: { message: "That discount code is not valid", code: "P0001" },
    }),
    calls: [],
  };
  const blankForm = shippingForm();
  blankForm.set("discountCode", "   ");
  const blankResult = await placeOrder({ status: "idle", message: "" }, blankForm);
  assert.equal(blankResult.status, "error");
  assert.equal(blankResult.message, "That discount code is not valid");
  assert.equal("p_discount_code" in (rpcCallsPromoLooking.find((c) => c.name === "place_order")?.args ?? {}), false);

  // Generic SQL internals without a code → dbMessage fallback, never promo copy.
  const rpcCallsGeneric: PlaceOrderRpcCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    chargesCard: false,
    supabase: placeOrderSupabaseStub({
      rpcCalls: rpcCallsGeneric,
      placeError: { message: "permission denied for table orders" },
    }),
    calls: [],
  };
  const noCodeForm = shippingForm();
  const genericResult = await placeOrder({ status: "idle", message: "" }, noCodeForm);
  assert.equal(genericResult.status, "error");
  assert.equal(genericResult.message, "The apothecary could not save that change.");
  assert.equal(/discount code/i.test(genericResult.message ?? ""), false);

  // With a submitted code, generic SQL still falls through (mapDiscountError → null → dbMessage).
  const rpcCallsWithCode: PlaceOrderRpcCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    chargesCard: false,
    supabase: placeOrderSupabaseStub({
      rpcCalls: rpcCallsWithCode,
      placeError: { message: "permission denied for table orders" },
    }),
    calls: [],
  };
  const withCodeForm = shippingForm();
  withCodeForm.set("discountCode", "SAVE10");
  const withCodeGeneric = await placeOrder({ status: "idle", message: "" }, withCodeForm);
  assert.equal(withCodeGeneric.status, "error");
  assert.equal(withCodeGeneric.message, "The apothecary could not save that change.");
});

test("placeOrder charges Razorpay with SQL orders.total_cents, never a client amount", async () => {
  setPayEnv();
  const rpcCalls: PlaceOrderRpcCall[] = [];
  const serviceCalls: ServiceCall[] = [];
  const tracking: string[] = [];

  // Razorpay stub records createRazorpayOrder and returns order_stub_${amount}_${receipt}.
  const trackedCalls = {
    push(entry: string) {
      tracking.push(entry);
    },
    includes(entry: string) {
      return tracking.includes(entry);
    },
    get length() {
      return tracking.length;
    },
    [Symbol.iterator]() {
      return tracking[Symbol.iterator]();
    },
  };

  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer", email: "buyer@example.com" },
    chargesCard: true,
    supabase: placeOrderSupabaseStub({
      orderId: ORDER_ID,
      rpcCalls,
      orderTotalCents: SQL_TOTAL_CENTS,
    }),
    serviceClient: placeOrderServiceStub({ calls: serviceCalls }),
    calls: trackedCalls,
  };

  const form = shippingForm();
  form.set("discountCode", "SAVE10");
  form.set("total_cents", "100");
  form.set("totalCents", "50");

  await enableStubs();
  let result;
  try {
    result = await placeOrder({ status: "idle", message: "" }, form);
  } finally {
    await disableStubs();
  }

  assert.equal(result.status, "pay");
  assert.equal(result.payment?.amount, SQL_TOTAL_CENTS);
  assert.equal(result.payment?.keyId, KEY_ID);
  assert.equal(result.payment?.orderId, ORDER_ID);
  assert.match(
    result.payment?.razorpayOrderId ?? "",
    new RegExp(`order_stub_${SQL_TOTAL_CENTS}_${ORDER_ID}`),
  );
  assert.equal(trackedCalls.includes("createRazorpayOrder"), true);

  const place = rpcCalls.find((call) => call.name === "place_order");
  assert.ok(place);
  assert.equal(place.args.p_discount_code, "SAVE10");
  assert.equal("total_cents" in place.args, false);
  assert.equal("p_total_cents" in place.args, false);

  const stamp = serviceCalls.find((call) => call.op === "update");
  assert.ok(stamp);
  assert.equal(stamp.values?.razorpay_order_id, result.payment?.razorpayOrderId);
});
