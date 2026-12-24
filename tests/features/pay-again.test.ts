// feature: pay-again
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import {
  PAY_AGAIN_WINDOW_MS,
  evaluatePayAgainEligibility,
  getPayAgainRefusalReason,
  isOrderPayAgainEligible,
  payAgainRefusalMessage,
  payAgainRemainingMinutes,
  payAgainRemainingMs,
  payAgainRemainingSeconds,
  type PayAgainOrderSnapshot,
} from "../../lib/payments/pay-again.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestGlob = {
  __featureTest?: {
    profile?: { id: string; role: string };
    serviceClient?: unknown;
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

const ORDER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const OTHER_ORDER = "not-a-uuid";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER = "22222222-2222-4222-8222-222222222222";
const EXISTING_RZP = "order_existing_rzp_1";
const KEY_ID = "rzp_test_pay_again_key";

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

type ServiceCall = {
  op: string;
  table?: string;
  values?: Record<string, unknown>;
  filters?: Array<{ kind: string; column: string; value: unknown }>;
  select?: string;
  name?: string;
};

type ResumeOrderRow = {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  phone: string | null;
  total_cents: number;
  payment_status: string;
  status: string;
  created_at: string;
  expired_at: string | null;
  razorpay_order_id: string | null;
};

function eligibleCreatedAt(minutesAgo = 5): string {
  return new Date(Date.now() - minutesAgo * 60 * 1000).toISOString();
}

function expiredCreatedAt(minutesAgo = 31): string {
  return new Date(Date.now() - minutesAgo * 60 * 1000).toISOString();
}

function eligibleOrder(overrides: Partial<ResumeOrderRow> = {}): ResumeOrderRow {
  return {
    id: ORDER_ID,
    user_id: USER_ID,
    email: "buyer@example.com",
    full_name: "Buyer",
    phone: "9876543210",
    total_cents: 19900,
    payment_status: "unpaid",
    status: "placed",
    created_at: eligibleCreatedAt(5),
    expired_at: null,
    razorpay_order_id: null,
    ...overrides,
  };
}

function snapshot(
  overrides: Partial<PayAgainOrderSnapshot> = {},
): PayAgainOrderSnapshot {
  return {
    status: "placed",
    paymentStatus: "unpaid",
    expiredAt: null,
    createdAt: "2026-12-24T12:00:00.000Z",
    ...overrides,
  };
}

/**
 * Service-role orders stub for resumeOrderPayment.
 * Tracks select/update/rpc so tests can assert zero stock RPCs and stamp races.
 */
function resumeServiceStub(options: {
  calls: ServiceCall[];
  order?: ResumeOrderRow | null;
  orderError?: { message: string } | null;
  /** When set, second select (race re-read) returns this row. */
  racedOrder?: ResumeOrderRow | null;
  racedError?: { message: string } | null;
  updateData?: { id: string } | null;
  updateError?: { message: string } | null;
}) {
  let selectPasses = 0;

  return {
    rpc(name: string, args?: Record<string, unknown>) {
      options.calls.push({ op: "rpc", name, values: args });
      throw new Error(`unexpected rpc ${name}`);
    },
    from(table: string) {
      const filters: Array<{ kind: string; column: string; value: unknown }> = [];
      let selectCols: string | null = null;
      let updateValues: Record<string, unknown> | null = null;
      let sawUpdate = false;

      const chain = {
        select(columns: string) {
          selectCols = columns;
          return chain;
        },
        update(values: Record<string, unknown>) {
          sawUpdate = true;
          updateValues = values;
          return chain;
        },
        eq(column: string, value: unknown) {
          filters.push({ kind: "eq", column, value });
          return chain;
        },
        in(column: string, value: unknown) {
          filters.push({ kind: "in", column, value });
          return chain;
        },
        is(column: string, value: unknown) {
          filters.push({ kind: "is", column, value });
          return chain;
        },
        maybeSingle: async () => {
          if (sawUpdate) {
            options.calls.push({
              op: "update",
              table,
              values: updateValues ?? undefined,
              filters: [...filters],
              select: selectCols ?? undefined,
            });
            return {
              data: options.updateData === undefined ? { id: ORDER_ID } : options.updateData,
              error: options.updateError ?? null,
            };
          }

          selectPasses += 1;
          options.calls.push({
            op: "select",
            table,
            select: selectCols ?? undefined,
            filters: [...filters],
          });

          if (selectPasses === 1) {
            return {
              data: options.order === undefined ? eligibleOrder() : options.order,
              error: options.orderError ?? null,
            };
          }

          return {
            data:
              options.racedOrder === undefined
                ? eligibleOrder({ razorpay_order_id: EXISTING_RZP })
                : options.racedOrder,
            error: options.racedError ?? null,
          };
        },
      };

      return chain;
    },
  };
}

/** Force the razorpay stub's createRazorpayOrder to throw via calls.push. */
function throwingCalls(message: string) {
  const seen: string[] = [];
  return {
    push(entry: string) {
      seen.push(entry);
      if (entry === "createRazorpayOrder") {
        throw new Error(message);
      }
    },
    includes(entry: string) {
      return seen.includes(entry);
    },
    get length() {
      return seen.length;
    },
    [Symbol.iterator]() {
      return seen[Symbol.iterator]();
    },
  };
}

snapshotEnv();

let resumeOrderPayment: typeof import("../../app/checkout/actions.ts").resumeOrderPayment;

before(async () => {
  await enableStubs();
  ({ resumeOrderPayment } = await import("../../app/checkout/actions.ts"));
  await disableStubs();
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  restoreEnv();
  await disableStubs();
});

// --- 1. Pure eligibility & window helpers ------------------------------------

test("PAY_AGAIN_WINDOW_MS is exactly 30 minutes", () => {
  assert.equal(PAY_AGAIN_WINDOW_MS, 30 * 60 * 1000);
  assert.equal(PAY_AGAIN_WINDOW_MS, 1_800_000);
});

test("isOrderPayAgainEligible accepts placed + unpaid/failed under 30m with no expired_at", () => {
  const now = new Date("2026-12-24T12:30:00.000Z");
  const created = "2026-12-24T12:00:00.001Z"; // 29m 59.999s ago

  assert.equal(
    isOrderPayAgainEligible(snapshot({ createdAt: created, paymentStatus: "unpaid" }), now),
    true,
  );
  assert.equal(
    isOrderPayAgainEligible(snapshot({ createdAt: created, paymentStatus: "failed" }), now),
    true,
  );
  assert.deepEqual(
    evaluatePayAgainEligibility(snapshot({ createdAt: created }), now),
    { eligible: true },
  );
});

test("window boundaries: under 30m eligible, exactly 30m and over expired", () => {
  const now = new Date("2026-12-24T12:30:00.000Z");
  const under = new Date(now.getTime() - PAY_AGAIN_WINDOW_MS + 1);
  const exact = new Date(now.getTime() - PAY_AGAIN_WINDOW_MS);
  const over = new Date(now.getTime() - PAY_AGAIN_WINDOW_MS - 1);

  assert.equal(isOrderPayAgainEligible(snapshot({ createdAt: under }), now), true);
  assert.equal(getPayAgainRefusalReason(snapshot({ createdAt: under }), now), null);

  assert.equal(isOrderPayAgainEligible(snapshot({ createdAt: exact }), now), false);
  assert.equal(getPayAgainRefusalReason(snapshot({ createdAt: exact }), now), "window_elapsed");

  assert.equal(isOrderPayAgainEligible(snapshot({ createdAt: over }), now), false);
  assert.equal(getPayAgainRefusalReason(snapshot({ createdAt: over }), now), "window_elapsed");
});

test("payAgainRemainingMs/Seconds/Minutes floor and ceil remaining time, zero when elapsed", () => {
  const now = new Date("2026-12-24T12:30:00.000Z");
  const created = new Date(now.getTime() - 5 * 60 * 1000 - 500); // 5m + 0.5s ago

  assert.equal(payAgainRemainingMs({ createdAt: created }, now), PAY_AGAIN_WINDOW_MS - 5 * 60 * 1000 - 500);
  assert.equal(payAgainRemainingSeconds({ createdAt: created }, now), Math.floor((PAY_AGAIN_WINDOW_MS - 5 * 60 * 1000 - 500) / 1000));
  assert.equal(payAgainRemainingMinutes({ createdAt: created }, now), 25);

  const exact = new Date(now.getTime() - PAY_AGAIN_WINDOW_MS);
  assert.equal(payAgainRemainingMs({ createdAt: exact }, now), 0);
  assert.equal(payAgainRemainingSeconds({ createdAt: exact }, now), 0);
  assert.equal(payAgainRemainingMinutes({ createdAt: exact }, now), 0);

  assert.equal(payAgainRemainingMs({ createdAt: "not-a-date" }, now), 0);
  assert.equal(payAgainRemainingMinutes({ createdAt: "not-a-date" }, now), 0);
});

test("refusal reasons prefer paid / expired / window / invalid over status", () => {
  const now = new Date("2026-12-24T12:30:00.000Z");
  const fresh = "2026-12-24T12:10:00.000Z";

  assert.equal(
    getPayAgainRefusalReason(snapshot({ paymentStatus: "paid", status: "cancelled", createdAt: fresh }), now),
    "paid",
  );
  assert.equal(
    getPayAgainRefusalReason(
      snapshot({ expiredAt: "2026-12-24T12:20:00.000Z", paymentStatus: "unpaid", createdAt: fresh }),
      now,
    ),
    "expired",
  );
  assert.equal(
    getPayAgainRefusalReason(snapshot({ status: "expired", paymentStatus: "unpaid", createdAt: fresh }), now),
    "expired",
  );
  assert.equal(
    getPayAgainRefusalReason(snapshot({ createdAt: "bogus", paymentStatus: "unpaid" }), now),
    "invalid_created_at",
  );
  assert.equal(
    getPayAgainRefusalReason(
      snapshot({
        createdAt: new Date(now.getTime() - PAY_AGAIN_WINDOW_MS).toISOString(),
        status: "confirmed",
      }),
      now,
    ),
    "window_elapsed",
  );
});

test("order statuses other than placed are ineligible when otherwise unpaid and in window", () => {
  const now = new Date("2026-12-24T12:30:00.000Z");
  const created = "2026-12-24T12:10:00.000Z";
  for (const status of ["confirmed", "packed", "shipped", "delivered", "cancelled"]) {
    assert.equal(
      isOrderPayAgainEligible(snapshot({ status, createdAt: created }), now),
      false,
      status,
    );
    assert.equal(
      getPayAgainRefusalReason(snapshot({ status, createdAt: created }), now),
      "ineligible_status",
      status,
    );
    assert.deepEqual(evaluatePayAgainEligibility(snapshot({ status, createdAt: created }), now), {
      eligible: false,
      reason: "ineligible_status",
    });
  }
});

test("payment statuses: unpaid/failed eligible; paid/refunded/pending refused", () => {
  const now = new Date("2026-12-24T12:30:00.000Z");
  const created = "2026-12-24T12:10:00.000Z";

  assert.equal(
    isOrderPayAgainEligible(snapshot({ paymentStatus: "unpaid", createdAt: created }), now),
    true,
  );
  assert.equal(
    isOrderPayAgainEligible(snapshot({ paymentStatus: "failed", createdAt: created }), now),
    true,
  );
  assert.equal(
    getPayAgainRefusalReason(snapshot({ paymentStatus: "paid", createdAt: created }), now),
    "paid",
  );
  assert.equal(
    getPayAgainRefusalReason(snapshot({ paymentStatus: "refunded", createdAt: created }), now),
    "ineligible_status",
  );
  assert.equal(
    getPayAgainRefusalReason(snapshot({ paymentStatus: "pending", createdAt: created }), now),
    "ineligible_status",
  );
});

test("invalid or missing timestamps refuse pay-again", () => {
  const now = new Date("2026-12-24T12:30:00.000Z");
  const fresh = "2026-12-24T12:10:00.000Z";
  assert.equal(getPayAgainRefusalReason(snapshot({ createdAt: "" }), now), "invalid_created_at");
  assert.equal(getPayAgainRefusalReason(snapshot({ createdAt: "nope" }), now), "invalid_created_at");
  assert.equal(
    getPayAgainRefusalReason(
      snapshot({ expiredAt: new Date("2026-12-24T12:00:00.000Z"), createdAt: fresh }),
      now,
    ),
    "expired",
  );
  assert.equal(getPayAgainRefusalReason(snapshot({ expiredAt: "", createdAt: fresh }), now), null);
  assert.equal(
    getPayAgainRefusalReason(snapshot({ expiredAt: undefined, createdAt: fresh }), now),
    null,
  );
});

test("payAgainRefusalMessage is user-safe for every refusal reason", () => {
  assert.match(payAgainRefusalMessage("paid"), /already paid/i);
  assert.match(payAgainRefusalMessage("expired"), /expired/i);
  assert.match(payAgainRefusalMessage("window_elapsed"), /30-minute/i);
  assert.match(payAgainRefusalMessage("invalid_created_at"), /cannot be paid again/i);
  assert.match(payAgainRefusalMessage("ineligible_status"), /cannot be paid again/i);
  for (const reason of ["paid", "expired", "window_elapsed", "invalid_created_at", "ineligible_status"] as const) {
    const message = payAgainRefusalMessage(reason);
    assert.equal(/razorpay|secret|stack|postgres|supabase/i.test(message), false, reason);
  }
});

// --- 2. UI / source contracts -------------------------------------------------

test("order detail gates PayAgainButton on isOrderPayAgainEligible with server minutes", () => {
  const page = readRepo("app/account/orders/[id]/page.tsx");
  assert.match(page, /isOrderPayAgainEligible/);
  assert.match(page, /payAgainRemainingMinutes/);
  assert.match(page, /PayAgainButton/);
  assert.match(page, /showPayAgain/);
  assert.match(page, /initialRemainingMinutes=\{payAgainMinutesLeft\}/);
});

test("PayAgainButton calls resumeOrderPayment and openRazorpayCheckout", () => {
  const button = readRepo("components/account/pay-again-button.tsx");
  assert.match(button, /resumeOrderPayment/);
  assert.match(button, /openRazorpayCheckout/);
  assert.match(button, /initialRemainingMinutes/);
  assert.equal(button.includes("payAgainRemainingMinutes"), false);
  assert.match(button, /Pay again/);
});

test("resumeOrderPayment never calls place_order or stock RPCs", () => {
  const actions = readRepo("app/checkout/actions.ts");
  const resumeStart = actions.indexOf("export async function resumeOrderPayment");
  const resumeEnd = actions.indexOf("export async function markPaymentFailed");
  assert.ok(resumeStart >= 0 && resumeEnd > resumeStart);
  const resume = actions.slice(resumeStart, resumeEnd);
  assert.equal(resume.includes("place_order"), false);
  assert.equal(/rpc\(|decrement|restore_stock|adjust_stock/i.test(resume), false);
  assert.match(resume, /z\.uuid\(\)\.safeParse\(orderId\)/);
  assert.match(resume, /requireProfile\(`/);
  assert.ok(
    resume.indexOf("z.uuid()") < resume.indexOf("requireProfile"),
    "UUID must be validated before requireProfile",
  );
  assert.match(resume, /checkoutChargesCard/);
  assert.match(resume, /createRazorpayOrder/);
  assert.match(resume, /evaluatePayAgainEligibility/);
  assert.match(resume, /is\(["']razorpay_order_id["'], null\)/);
});

// --- 3. resumeOrderPayment behavior ------------------------------------------

test("resumeOrderPayment rejects unauthenticated callers after UUID check", async () => {
  setPayEnv();
  const calls: ServiceCall[] = [];
  featureGlob().__featureTest = {
    serviceClient: resumeServiceStub({ calls }),
    calls: [],
  };

  await enableStubs();
  // Invalid id fails closed before requireProfile (no auth throw).
  const invalid = await resumeOrderPayment(OTHER_ORDER);
  assert.equal(invalid.status, "error");
  assert.equal(invalid.message, "That order was not found.");
  assert.equal(calls.length, 0);

  await assert.rejects(
    () => resumeOrderPayment(ORDER_ID),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /profile not set/);
      return true;
    },
  );
  assert.equal(calls.length, 0);
});

test("resumeOrderPayment rejects missing or invalid order ids", async () => {
  setPayEnv();
  const calls: ServiceCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    serviceClient: resumeServiceStub({ calls }),
    calls: [],
  };

  await enableStubs();
  const invalid = await resumeOrderPayment(OTHER_ORDER);
  assert.equal(invalid.status, "error");
  assert.equal(invalid.message, "That order was not found.");
  assert.equal(calls.length, 0);
  assert.equal(invalid.message?.includes(OTHER_ORDER), false);

  const missingCalls: ServiceCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    serviceClient: resumeServiceStub({ calls: missingCalls, order: null }),
    calls: [],
  };
  const missing = await resumeOrderPayment(ORDER_ID);
  assert.equal(missing.status, "error");
  assert.equal(missing.message, "That order was not found.");
  assert.equal(missingCalls.some((call) => call.op === "update"), false);
  assert.equal(missingCalls.some((call) => call.op === "rpc"), false);
});

test("resumeOrderPayment rejects non-owner orders without leaking ownership", async () => {
  setPayEnv();
  const calls: ServiceCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    serviceClient: resumeServiceStub({
      calls,
      order: eligibleOrder({ user_id: OTHER_USER }),
    }),
    calls: [],
  };

  await enableStubs();
  const result = await resumeOrderPayment(ORDER_ID);
  assert.equal(result.status, "error");
  assert.equal(result.message, "That order was not found.");
  assert.equal(calls.some((call) => call.op === "update"), false);
  assert.equal(
    (featureGlob().__featureTest?.calls as string[] | undefined)?.includes("createRazorpayOrder"),
    false,
  );
});

test("resumeOrderPayment refuses paid, cancelled, delivered, and window-elapsed orders", async () => {
  setPayEnv();
  await enableStubs();

  async function refuse(order: ResumeOrderRow, expectedMessage: RegExp) {
    const calls: ServiceCall[] = [];
    featureGlob().__featureTest = {
      profile: { id: USER_ID, role: "customer" },
      serviceClient: resumeServiceStub({ calls, order }),
      calls: [],
    };
    const result = await resumeOrderPayment(ORDER_ID);
    assert.equal(result.status, "error");
    assert.match(result.message ?? "", expectedMessage);
    assert.equal(result.orderId, ORDER_ID);
    assert.equal(calls.some((call) => call.op === "update"), false);
    assert.equal(
      (featureGlob().__featureTest?.calls as string[] | undefined)?.includes("createRazorpayOrder"),
      false,
    );
  }

  await refuse(eligibleOrder({ payment_status: "paid" }), /already paid/i);
  await refuse(eligibleOrder({ status: "cancelled" }), /cannot be paid again/i);
  await refuse(eligibleOrder({ status: "delivered" }), /cannot be paid again/i);
  await refuse(eligibleOrder({ created_at: expiredCreatedAt(31) }), /30-minute payment window/i);
});

test("resumeOrderPayment reuses existing razorpay_order_id without creating or stamping", async () => {
  setPayEnv();
  const calls: ServiceCall[] = [];
  const tracking: string[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    serviceClient: resumeServiceStub({
      calls,
      order: eligibleOrder({ razorpay_order_id: EXISTING_RZP, payment_status: "failed" }),
    }),
    calls: tracking,
  };

  await enableStubs();
  const result = await resumeOrderPayment(ORDER_ID);
  assert.equal(result.status, "pay");
  assert.equal(result.payment?.razorpayOrderId, EXISTING_RZP);
  assert.equal(result.payment?.keyId, KEY_ID);
  assert.equal(result.payment?.amount, 19900);
  assert.equal(result.payment?.orderId, ORDER_ID);
  assert.equal(tracking.includes("createRazorpayOrder"), false);
  assert.equal(calls.some((call) => call.op === "update"), false);
  assert.equal(calls.some((call) => call.op === "rpc"), false);
});

test("resumeOrderPayment creates and stamps a new razorpay_order_id when null", async () => {
  setPayEnv();
  const calls: ServiceCall[] = [];
  const tracking: string[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    serviceClient: resumeServiceStub({ calls, order: eligibleOrder({ razorpay_order_id: null }) }),
    calls: tracking,
  };

  await enableStubs();
  const result = await resumeOrderPayment(ORDER_ID);
  assert.equal(result.status, "pay");
  assert.ok(result.payment?.razorpayOrderId);
  assert.match(result.payment?.razorpayOrderId ?? "", /^order_stub_/);
  assert.equal(result.payment?.keyId, KEY_ID);
  assert.equal(tracking.includes("createRazorpayOrder"), true);

  const stamp = calls.find((call) => call.op === "update");
  assert.ok(stamp);
  assert.equal(stamp.values?.razorpay_order_id, result.payment?.razorpayOrderId);
  assert.ok(stamp.filters?.some((f) => f.kind === "is" && f.column === "razorpay_order_id" && f.value === null));
  assert.ok(stamp.filters?.some((f) => f.kind === "eq" && f.column === "status" && f.value === "placed"));
  assert.ok(
    stamp.filters?.some(
      (f) =>
        f.kind === "in" &&
        f.column === "payment_status" &&
        Array.isArray(f.value) &&
        f.value.includes("unpaid") &&
        f.value.includes("failed"),
    ),
  );
  assert.ok(stamp.filters?.some((f) => f.kind === "is" && f.column === "expired_at" && f.value === null));
  assert.equal(calls.some((call) => call.op === "rpc"), false);
});

test("resumeOrderPayment race re-reads stamped razorpay_order_id when conditional update hits 0 rows", async () => {
  setPayEnv();
  const calls: ServiceCall[] = [];
  const tracking: string[] = [];
  const racedId = "order_raced_first_click";
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    serviceClient: resumeServiceStub({
      calls,
      order: eligibleOrder({ razorpay_order_id: null }),
      updateData: null,
      racedOrder: eligibleOrder({ razorpay_order_id: racedId }),
    }),
    calls: tracking,
  };

  await enableStubs();
  const result = await resumeOrderPayment(ORDER_ID);
  assert.equal(result.status, "pay");
  assert.equal(result.payment?.razorpayOrderId, racedId);
  assert.equal(tracking.includes("createRazorpayOrder"), true);
  assert.equal(calls.filter((call) => call.op === "select").length, 2);
  assert.equal(calls.some((call) => call.op === "update"), true);
  assert.equal(calls.some((call) => call.op === "rpc"), false);
});

test("resumeOrderPayment never invokes stock RPCs on success or refusal paths", async () => {
  setPayEnv();
  await enableStubs();

  for (const order of [
    eligibleOrder({ razorpay_order_id: EXISTING_RZP }),
    eligibleOrder({ razorpay_order_id: null }),
    eligibleOrder({ payment_status: "paid" }),
  ]) {
    const calls: ServiceCall[] = [];
    featureGlob().__featureTest = {
      profile: { id: USER_ID, role: "customer" },
      serviceClient: resumeServiceStub({ calls, order }),
      calls: [],
    };
    await resumeOrderPayment(ORDER_ID);
    assert.equal(calls.some((call) => call.op === "rpc"), false);
  }
});

test("resumeOrderPayment refuses when checkoutChargesCard is false or Razorpay/service unavailable", async () => {
  await enableStubs();

  setPayEnv();
  const noChargeCalls: ServiceCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    serviceClient: resumeServiceStub({ calls: noChargeCalls }),
    calls: [],
    chargesCard: false,
  };
  const noCharge = await resumeOrderPayment(ORDER_ID);
  assert.equal(noCharge.status, "error");
  assert.equal(noCharge.message, "Payment could not be prepared.");
  assert.equal(noChargeCalls.length, 0);

  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  delete process.env.RAZORPAY_KEY_ID;
  const noKeyCalls: ServiceCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    serviceClient: resumeServiceStub({ calls: noKeyCalls }),
    calls: [],
  };
  const noKey = await resumeOrderPayment(ORDER_ID);
  assert.equal(noKey.status, "error");
  assert.equal(noKey.message, "Payment could not be prepared.");
  assert.equal(noKeyCalls.length, 0);
  assert.equal(/secret|stack|RAZORPAY/i.test(noKey.message ?? ""), false);

  setPayEnv();
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    calls: [],
  };
  const noService = await resumeOrderPayment(ORDER_ID);
  assert.equal(noService.status, "error");
  assert.equal(noService.message, "Payment could not be prepared.");
  assert.equal(/SUPABASE_|secret|stack/i.test(noService.message ?? ""), false);
});

test("resumeOrderPayment maps Razorpay create failures to safe user-facing errors", async () => {
  setPayEnv();
  await enableStubs();

  async function runWithThrow(message: string) {
    const calls: ServiceCall[] = [];
    featureGlob().__featureTest = {
      profile: { id: USER_ID, role: "customer" },
      serviceClient: resumeServiceStub({
        calls,
        order: eligibleOrder({ razorpay_order_id: null }),
      }),
      calls: throwingCalls(message),
    };
    return { result: await resumeOrderPayment(ORDER_ID), calls };
  }

  const secret = await runWithThrow("auth failed key_secret=sk_live_LEAKED_VALUE");
  assert.equal(secret.result.status, "error");
  assert.equal(secret.result.message, "Razorpay did not start.");
  assert.equal(/sk_live|LEAKED|key_secret/i.test(secret.result.message ?? ""), false);
  assert.equal(secret.calls.some((call) => call.op === "update"), false);

  const long = await runWithThrow(`Razorpay upstream exploded ${"x".repeat(200)}`);
  assert.equal(long.result.status, "error");
  assert.equal(long.result.message, "Razorpay did not start.");
  assert.equal((long.result.message ?? "").length <= 40, true);

  const plain = await runWithThrow("Razorpay API unavailable.");
  assert.equal(plain.result.status, "error");
  assert.equal(plain.result.message, "Razorpay API unavailable.");
  assert.equal(plain.calls.some((call) => call.op === "rpc"), false);
});
