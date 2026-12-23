// feature: razorpay-webhook-error-body
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, before, test } from "node:test";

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

const PG_SENTINEL = "pg-internal-sentinel";
const WEBHOOK_SECRET = "test-webhook-secret-fake";
const RAZORPAY_ORDER = "order_test_fake_1";

const envKeys = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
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

function assertNoDbLeak(bodyText: string, parsed: unknown) {
  assert.equal(bodyText.includes(PG_SENTINEL), false, `DB sentinel leaked in body: ${bodyText}`);
  assert.equal(bodyText.includes('"details"'), false, `details key present in body: ${bodyText}`);
  assert.ok(parsed && typeof parsed === "object" && !Array.isArray(parsed), "body must be a plain object");
  const keys = Object.keys(parsed as object);
  assert.deepEqual(keys, ["error"], `expected only { error }, got keys ${keys.join(",")}`);
  assert.equal(typeof (parsed as { error?: unknown }).error, "string");
  assert.equal(String((parsed as { error: string }).error).includes(PG_SENTINEL), false);
}

function chainableOrders(result: { data: unknown; error: { message: string } | null }, thenable = false) {
  const api: Record<string, unknown> = {
    select() {
      return api;
    },
    update() {
      return api;
    },
    eq() {
      return api;
    },
    neq() {
      return api;
    },
    maybeSingle: async () => result,
  };
  if (thenable) {
    api.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject);
  }
  return api;
}

function signWebhook(raw: string) {
  return createHmac("sha256", WEBHOOK_SECRET).update(raw).digest("hex");
}

function webhookRequest(raw: string) {
  return new Request("http://localhost/api/razorpay/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-razorpay-signature": signWebhook(raw),
    },
    body: raw,
  });
}

snapshotEnv();
afterEach(restoreEnv);

let webhookPost: typeof import("../../app/api/razorpay/webhook/route.ts").POST;

before(async () => {
  await enableStubs();
  ({ POST: webhookPost } = await import("../../app/api/razorpay/webhook/route.ts"));
  await disableStubs();
});

test("payment.captured fetch DB error returns plain { error } without details or sentinel", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;

  globalThis.__featureTest = {
    calls: [],
    serviceClient: {
      from(table: string) {
        assert.equal(table, "orders");
        return chainableOrders({ data: null, error: { message: PG_SENTINEL } });
      },
    },
  };

  await enableStubs();
  try {
    const raw = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_test_fake_1",
            order_id: RAZORPAY_ORDER,
            amount: 19900,
            currency: "INR",
          },
        },
      },
    });
    const response = await webhookPost(webhookRequest(raw));
    assert.equal(response.status, 500);
    const bodyText = await response.text();
    const parsed = JSON.parse(bodyText) as unknown;
    assertNoDbLeak(bodyText, parsed);
    assert.equal((parsed as { error: string }).error, "Database error");
  } finally {
    await disableStubs();
  }
});

test("payment.captured update DB error returns plain { error } without details or sentinel", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;

  let stage: "fetch" | "update" = "fetch";
  globalThis.__featureTest = {
    calls: [],
    serviceClient: {
      from(table: string) {
        assert.equal(table, "orders");
        if (stage === "fetch") {
          stage = "update";
          return chainableOrders({
            data: { id: "22222222-2222-4222-8222-222222222222", total_cents: 19900, status: "placed" },
            error: null,
          });
        }
        return chainableOrders({ data: null, error: { message: PG_SENTINEL } });
      },
    },
  };

  await enableStubs();
  try {
    const raw = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_test_fake_2",
            order_id: RAZORPAY_ORDER,
            amount: 19900,
            currency: "INR",
          },
        },
      },
    });
    const response = await webhookPost(webhookRequest(raw));
    assert.equal(response.status, 500);
    const bodyText = await response.text();
    const parsed = JSON.parse(bodyText) as unknown;
    assertNoDbLeak(bodyText, parsed);
    assert.equal((parsed as { error: string }).error, "Failed to update order");
  } finally {
    await disableStubs();
  }
});

test("payment.failed DB error returns plain { error } without details or sentinel", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;

  globalThis.__featureTest = {
    calls: [],
    serviceClient: {
      from(table: string) {
        assert.equal(table, "orders");
        return chainableOrders({ data: null, error: { message: PG_SENTINEL } }, true);
      },
    },
  };

  await enableStubs();
  try {
    const raw = JSON.stringify({
      event: "payment.failed",
      payload: {
        payment: {
          entity: {
            id: "pay_test_fake_3",
            order_id: RAZORPAY_ORDER,
            amount: 19900,
            currency: "INR",
          },
        },
      },
    });
    const response = await webhookPost(webhookRequest(raw));
    assert.equal(response.status, 500);
    const bodyText = await response.text();
    const parsed = JSON.parse(bodyText) as unknown;
    assertNoDbLeak(bodyText, parsed);
    assert.equal((parsed as { error: string }).error, "Failed to mark payment as failed");
  } finally {
    await disableStubs();
  }
});
