// feature: email-hook-payment-failed
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, before, test } from "node:test";

type FeatureTestState = {
  serviceClient?: unknown;
  calls?: string[];
};

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestGlobal = {
  __featureTest?: FeatureTestState;
  __featureStubControl?: FeatureStubControl;
};

function featureGlobal(): FeatureTestGlobal {
  return globalThis as FeatureTestGlobal;
}

const ORDER_ID = "33333333-3333-4333-8333-333333333333";
const OUTBOX_ID = "44444444-4444-4444-8444-444444444444";
const WEBHOOK_SECRET = "test-webhook-secret-fake";
const RAZORPAY_ORDER = "order_test_failed_1";
const BUYER_EMAIL = "buyer@example.com";
const SECRET_TOKEN = "re_live_secret_token_fragment";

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
  delete featureGlobal().__featureTest;
}

async function enableStubs() {
  const control = featureGlobal().__featureStubControl;
  assert.ok(control, "feature stub control missing; load tests/loaders/register.mjs");
  await control.enable();
}

async function disableStubs() {
  const control = featureGlobal().__featureStubControl;
  if (control) {
    await control.disable();
  }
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

function failedPayload(paymentId = "pay_test_failed_1") {
  return JSON.stringify({
    event: "payment.failed",
    payload: {
      payment: {
        entity: {
          id: paymentId,
          order_id: RAZORPAY_ORDER,
          amount: 19900,
          currency: "INR",
        },
      },
    },
  });
}

type RpcCall = { name: string; args: Record<string, unknown> };

function failedServiceClient(options: {
  paymentStatus: "failed" | "unpaid" | "paid";
  status: "placed" | "cancelled" | "expired";
  enqueueThrow?: Error;
  rpcCalls: RpcCall[];
}) {
  let stage: "update" | "load" = "update";

  const updateChain: Record<string, unknown> = {
    update() {
      return updateChain;
    },
    eq() {
      return updateChain;
    },
    then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve({ data: null, error: null }).then(resolve, reject),
  };

  const loadChain: Record<string, unknown> = {
    select() {
      return loadChain;
    },
    eq() {
      return loadChain;
    },
    maybeSingle: async () => ({
      data: {
        id: ORDER_ID,
        email: BUYER_EMAIL,
        full_name: "Buyer Test",
        id_text: "EH-99",
        payment_status: options.paymentStatus,
        status: options.status,
      },
      error: null,
    }),
  };

  return {
    from(table: string) {
      assert.equal(table, "orders");
      if (stage === "update") {
        stage = "load";
        return updateChain;
      }
      return loadChain;
    },
    async rpc(name: string, args: Record<string, unknown>) {
      options.rpcCalls.push({ name, args });
      const calls = featureGlobal().__featureTest?.calls;
      if (calls) {
        calls.push(`rpc:${name}`);
      }
      if (options.enqueueThrow) {
        throw options.enqueueThrow;
      }
      return { data: OUTBOX_ID, error: null };
    },
  };
}

async function runFailedWebhook(options: {
  paymentStatus: "failed" | "unpaid" | "paid";
  status: "placed" | "cancelled" | "expired";
  paymentId: string;
  enqueueThrow?: Error;
}) {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;

  const rpcCalls: RpcCall[] = [];
  featureGlobal().__featureTest = {
    calls: [],
    serviceClient: failedServiceClient({
      paymentStatus: options.paymentStatus,
      status: options.status,
      rpcCalls,
      enqueueThrow: options.enqueueThrow,
    }),
  };

  await enableStubs();
  try {
    const response = await webhookPost(webhookRequest(failedPayload(options.paymentId)));
    return { response, rpcCalls };
  } finally {
    await disableStubs();
  }
}

snapshotEnv();
afterEach(restoreEnv);

let webhookPost: typeof import("../../app/api/razorpay/webhook/route.ts").POST;

before(async () => {
  await enableStubs();
  ({ POST: webhookPost } = await import("../../app/api/razorpay/webhook/route.ts"));
  await disableStubs();
});

test("payment.failed enqueues payment_failed only for placed+failed via order:{id}:failed", async () => {
  const { response, rpcCalls } = await runFailedWebhook({
    paymentStatus: "failed",
    status: "placed",
    paymentId: "pay_test_failed_placed",
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });

  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0]?.name, "enqueue_email_outbox");
  assert.equal(rpcCalls[0]?.args.p_template, "payment_failed");
  assert.equal(rpcCalls[0]?.args.p_idempotency_key, `order:${ORDER_ID}:failed`);
  assert.equal(rpcCalls[0]?.args.p_order_id, ORDER_ID);
  assert.equal(rpcCalls[0]?.args.p_to_email, BUYER_EMAIL);

  // Duplicate failed webhook keeps the same idempotency key (at most one logical row).
  const second = await runFailedWebhook({
    paymentStatus: "failed",
    status: "placed",
    paymentId: "pay_test_failed_dup",
  });
  assert.equal(second.response.status, 200);
  assert.equal(second.rpcCalls.length, 1);
  assert.equal(second.rpcCalls[0]?.args.p_idempotency_key, `order:${ORDER_ID}:failed`);
});

test("payment.failed stays silent for paid, cancelled, and expired orders", async () => {
  const cases = [
    { paymentStatus: "paid" as const, status: "placed" as const, paymentId: "pay_test_failed_paid" },
    {
      paymentStatus: "failed" as const,
      status: "cancelled" as const,
      paymentId: "pay_test_failed_cancelled",
    },
    {
      paymentStatus: "failed" as const,
      status: "expired" as const,
      paymentId: "pay_test_failed_expired",
    },
    {
      paymentStatus: "unpaid" as const,
      status: "cancelled" as const,
      paymentId: "pay_test_failed_cancelled_unpaid",
    },
    {
      paymentStatus: "unpaid" as const,
      status: "expired" as const,
      paymentId: "pay_test_failed_expired_unpaid",
    },
  ];

  for (const entry of cases) {
    const { response, rpcCalls } = await runFailedWebhook(entry);
    assert.equal(response.status, 200, `${entry.paymentId} status`);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(
      rpcCalls.length,
      0,
      `${entry.paymentId} (${entry.status}/${entry.paymentStatus}) must not enqueue payment-failed mail`,
    );
  }
});

test("payment.failed still returns { ok: true } when email enqueue throws", async () => {
  const { response } = await runFailedWebhook({
    paymentStatus: "failed",
    status: "placed",
    paymentId: "pay_test_failed_enqueue_err",
    enqueueThrow: new Error(`fail mail boom ${BUYER_EMAIL} ${SECRET_TOKEN}`),
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
});
