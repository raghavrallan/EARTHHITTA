// feature: no-service-role-fallback
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, before, test } from "node:test";
import { supabaseAnonKey } from "../../lib/env.ts";

type FeatureTestState = {
  profile?: { id: string; role: string };
  chargesCard?: boolean;
  supabase?: unknown;
  serviceClient?: unknown;
  calls?: string[];
  enqueueShipmentError?: string;
};

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

declare global {
  var __featureTest: FeatureTestState | undefined;
  var __featureStubControl: FeatureStubControl | undefined;
}

async function enableStubs() {
  const control = globalThis.__featureStubControl;
  assert.ok(control, "feature stub control missing; load tests/loaders/register.mjs");
  await control.enable();
}

async function disableStubs() {
  const control = globalThis.__featureStubControl;
  if (control) {
    await control.disable();
  }
}

const SERVICE_SENTINEL = "test-service-role-sentinel";
const ANON_KEY = "test-anon-public-key";
const PUBLISHABLE_KEY = "test-publishable-public-key";
const PROFILE_ID = "11111111-1111-4111-8111-111111111111";
const ORDER_ID = "22222222-2222-4222-8222-222222222222";

const envKeys = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "RAZORPAY_KEY_ID",
  "RAZORPAY_KEY_SECRET",
  "RAZORPAY_WEBHOOK_SECRET",
] as const;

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
  delete globalThis.__featureTest;
}

function clearPublicKeys() {
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
}

function assertNoLeak(text: string) {
  assert.equal(/SUPABASE_|NEXT_PUBLIC_/.test(text), false, `env name leaked: ${text}`);
  assert.equal(text.includes(SERVICE_SENTINEL), false, "service-role sentinel leaked");
  assert.equal(/\n\s+at\s+\S+/.test(text), false, `stack frame leaked: ${text}`);
}

function chainableOrders(result: { data: unknown; error: null }) {
  const api = {
    select() {
      return api;
    },
    eq() {
      return api;
    },
    single: async () => result,
    maybeSingle: async () => result,
    update() {
      const calls = globalThis.__featureTest?.calls;
      if (calls) {
        calls.push("orders.update");
      }
      return api;
    },
    is() {
      return api;
    },
  };
  return api;
}

function checkoutSupabaseStub(orderId: string) {
  return {
    async rpc(name: string) {
      if (name === "cart_quote") {
        return { data: [{ item_count: 1 }], error: null };
      }
      if (name === "place_order") {
        return { data: orderId, error: null };
      }
      throw new Error(`unexpected rpc ${name}`);
    },
    from(table: string) {
      assert.equal(table, "orders");
      return chainableOrders({
        data: {
          id: orderId,
          user_id: PROFILE_ID,
          email: "buyer@example.com",
          full_name: "Buyer",
          phone: "9876543210",
          total_cents: 19900,
          payment_status: "unpaid",
        },
        error: null,
      });
    },
  };
}

function deskSupabaseStub(orderId: string) {
  const api = {
    select() {
      return api;
    },
    eq() {
      return api;
    },
    maybeSingle: async () => ({
      data: { id: orderId, status: "placed", payment_status: "paid" },
      error: null,
    }),
    update() {
      const calls = globalThis.__featureTest?.calls;
      if (calls) {
        calls.push("desk.orders.update");
      }
      return {
        eq: async () => ({ error: null }),
      };
    },
  };
  return {
    from(table: string) {
      assert.equal(table, "orders");
      return api;
    },
  };
}

snapshotEnv();
afterEach(restoreEnv);

let proxy: typeof import("../../proxy.ts").proxy;
let createServiceClient: typeof import("../../lib/supabase/service.ts").createServiceClient;
let webhookPost: typeof import("../../app/api/razorpay/webhook/route.ts").POST;
let placeOrder: typeof import("../../app/checkout/actions.ts").placeOrder;
let markPaymentFailed: typeof import("../../app/checkout/actions.ts").markPaymentFailed;
let queueShipment: typeof import("../../app/admin/operations/actions.ts").queueShipment;
let NextRequest: typeof import("next/server.js").NextRequest;

before(async () => {
  await disableStubs();
  ({ proxy } = await import("../../proxy.ts"));
  ({ createServiceClient } = await import("../../lib/supabase/service.ts"));
  ({ NextRequest } = await import("next/server.js"));

  // Enable stubs before checkout/webhook so createRazorpayOrder is the tracking stub.
  await enableStubs();
  ({ placeOrder, markPaymentFailed } = await import("../../app/checkout/actions.ts"));
  ({ queueShipment } = await import("../../app/admin/operations/actions.ts"));
  ({ POST: webhookPost } = await import("../../app/api/razorpay/webhook/route.ts"));
  await disableStubs();
});

test("supabaseAnonKey throws when only the service-role key is set", () => {
  clearPublicKeys();
  process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_SENTINEL;
  assert.throws(
    () => supabaseAnonKey(),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /NEXT_PUBLIC_SUPABASE_ANON_KEY/);
      assert.equal(error.message.includes(SERVICE_SENTINEL), false);
      return true;
    },
  );
});

test("supabaseAnonKey returns anon or publishable and never the service-role value", () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_SENTINEL;

  clearPublicKeys();
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = ANON_KEY;
  assert.equal(supabaseAnonKey(), ANON_KEY);
  assert.notEqual(supabaseAnonKey(), SERVICE_SENTINEL);

  clearPublicKeys();
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = PUBLISHABLE_KEY;
  assert.equal(supabaseAnonKey(), PUBLISHABLE_KEY);
  assert.notEqual(supabaseAnonKey(), SERVICE_SENTINEL);

  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = ANON_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = PUBLISHABLE_KEY;
  assert.equal(supabaseAnonKey(), ANON_KEY);
});

test("proxy accepts anon alone or publishable alone and fails closed only when URL or both public keys are missing", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_SENTINEL;
  const request = new NextRequest("http://localhost:3000/shop");

  clearPublicKeys();
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  const missingUrl = await proxy(request);
  assert.equal(missingUrl.status, 500);
  assert.equal(missingUrl.headers.get("location"), null);

  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:9";
  clearPublicKeys();
  const missingKeys = await proxy(request);
  assert.equal(missingKeys.status, 500);
  assert.equal(missingKeys.headers.get("location"), null);

  clearPublicKeys();
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = ANON_KEY;
  const anonAlone = await proxy(request);
  assert.notEqual(anonAlone.status, 500);
  assert.notEqual(await anonAlone.clone().text(), "Internal Server Error");

  clearPublicKeys();
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = PUBLISHABLE_KEY;
  const publishableAlone = await proxy(request);
  assert.notEqual(publishableAlone.status, 500);
  assert.notEqual(await publishableAlone.clone().text(), "Internal Server Error");
});

test("proxy fail-closed body has no stack frames, env names, or secret substrings", async () => {
  clearPublicKeys();
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_SENTINEL;
  const response = await proxy(new NextRequest("http://localhost:3000/"));
  assert.equal(response.status, 500);
  const body = await response.text();
  assert.equal(body, "Internal Server Error");
  assertNoLeak(body);
});

test("createServiceClient throws when the service-role key is unset", () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.throws(() => createServiceClient(), /Missing SUPABASE_SERVICE_ROLE_KEY/);
});

test("signed Razorpay webhook with service-role unset rejects payment.captured and payment.failed", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.RAZORPAY_WEBHOOK_SECRET = "test-webhook-secret";
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  for (const event of ["payment.captured", "payment.failed"] as const) {
    const raw = JSON.stringify({
      event,
      payload: {
        payment: {
          entity: {
            id: "pay_test_1",
            order_id: "order_test_1",
            amount: 19900,
            currency: "INR",
          },
        },
      },
    });
    const signature = createHmac("sha256", "test-webhook-secret").update(raw).digest("hex");
    const request = new Request("http://localhost/api/razorpay/webhook", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-razorpay-signature": signature,
      },
      body: raw,
    });

    let status: number | undefined;
    let bodyText = "";
    let threw: unknown;
    try {
      const response = await webhookPost(request);
      status = response.status;
      bodyText = await response.text();
    } catch (error) {
      threw = error;
    }

    if (threw instanceof Error) {
      assert.match(threw.message, /Missing SUPABASE_SERVICE_ROLE_KEY/);
    } else {
      assert.ok(typeof status === "number" && status >= 500, `${event} must be 5xx, saw ${status}`);
    }
    assert.equal(status !== undefined && status >= 200 && status < 300, false);
    assert.equal(/"ok"\s*:\s*true/.test(bodyText), false);
  }
});

test("checkout stamp path and markPaymentFailed return plain CheckoutState errors when service-role is unset", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.RAZORPAY_KEY_ID = "rzp_test_key_id";
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  globalThis.__featureTest = {
    profile: { id: PROFILE_ID, role: "customer" },
    chargesCard: true,
    supabase: checkoutSupabaseStub(ORDER_ID),
    calls: [],
  };

  const form = new FormData();
  form.set("fullName", "Buyer Test");
  form.set("line1", "12 Garden Lane");
  form.set("city", "Mumbai");
  form.set("region", "MH");
  form.set("postalCode", "400001");
  form.set("country", "IN");
  form.set("phone", "9876543210");
  form.set("idempotencyKey", "idem-test-service-role-missing");

  const placed = await placeOrder({ status: "idle", message: "" }, form);
  assert.equal(placed.status, "error");
  assert.match(placed.message ?? "", /Payment could not be prepared/);
  assertNoLeak(placed.message ?? "");
  assert.equal(placed.orderId, ORDER_ID);
  assert.equal(globalThis.__featureTest.calls?.includes("orders.update"), false);
  // Service client is resolved before createRazorpayOrder (463bb2e); missing key must not create a Razorpay order.
  assert.equal(globalThis.__featureTest.calls?.includes("createRazorpayOrder"), false);

  const failed = await markPaymentFailed(ORDER_ID);
  assert.equal(failed.status, "error");
  assert.equal(failed.message, "The payment status could not be saved.");
  assertNoLeak(failed.message ?? "");
});

test("desk queueShipment with service-role unset returns a plain notice via back()", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  globalThis.__featureTest = {
    profile: { id: PROFILE_ID, role: "admin" },
    supabase: deskSupabaseStub(ORDER_ID),
    calls: [],
  };

  const form = new FormData();
  form.set("orderId", ORDER_ID);
  form.set("phone", "");

  let digest = "";
  try {
    await queueShipment(form);
    assert.fail("queueShipment must redirect via back()");
  } catch (error) {
    assert.ok(error instanceof Error);
    digest = String((error as { digest?: string }).digest ?? error.message);
  }

  assert.match(digest, /The%20shipment%20could%20not%20be%20queued|The shipment could not be queued/);
  assertNoLeak(digest);
  assert.equal(globalThis.__featureTest.calls?.includes("desk.orders.update"), false);
});
