// feature: email-hook-order-confirmation
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";

type FeatureTestState = {
  serviceClient?: unknown;
  calls?: string[];
  enqueueShipmentError?: string;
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

const ORDER_ID = "22222222-2222-4222-8222-222222222222";
const OUTBOX_ID = "11111111-1111-4111-8111-111111111111";
const WEBHOOK_SECRET = "test-webhook-secret-fake";
const RAZORPAY_ORDER = "order_test_confirm_1";
const BUYER_EMAIL = "buyer@example.com";
const SECRET_TOKEN = "re_live_secret_token_fragment";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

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

function capturePayload(paymentId = "pay_test_confirm_1") {
  return JSON.stringify({
    event: "payment.captured",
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

function captureServiceClient(options: {
  alreadyPaid?: boolean;
  enqueueThrow?: Error;
  enqueueRpcError?: { message: string };
  rpcCalls: RpcCall[];
}) {
  let stage: "fetch" | "update" | "loadEmail" = "fetch";

  const chain = (kind: "fetch" | "update" | "loadEmail") => {
    const api: Record<string, unknown> = {
      select() {
        return api;
      },
      update() {
        stage = "update";
        return api;
      },
      eq() {
        return api;
      },
      neq() {
        return api;
      },
      maybeSingle: async () => {
        if (kind === "fetch" || stage === "fetch") {
          stage = "update";
          if (options.alreadyPaid) {
            return { data: null, error: null };
          }
          return {
            data: { id: ORDER_ID, total_cents: 19900, status: "placed" },
            error: null,
          };
        }
        if (stage === "update") {
          stage = "loadEmail";
          return { data: { id: ORDER_ID }, error: null };
        }
        return {
          data: {
            id: ORDER_ID,
            email: BUYER_EMAIL,
            full_name: "Buyer Test",
            id_text: "EH-42",
            payment_status: "paid",
            status: "placed",
          },
          error: null,
        };
      },
    };
    return api;
  };

  return {
    from(table: string) {
      assert.equal(table, "orders");
      if (stage === "fetch") {
        return chain("fetch");
      }
      if (stage === "update") {
        return chain("update");
      }
      return chain("loadEmail");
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
      if (options.enqueueRpcError) {
        return { data: null, error: options.enqueueRpcError };
      }
      return { data: OUTBOX_ID, error: null };
    },
  };
}

snapshotEnv();
afterEach(restoreEnv);

let webhookPost: typeof import("../../app/api/razorpay/webhook/route.ts").POST;

before(async () => {
  await enableStubs();
  ({ POST: webhookPost } = await import("../../app/api/razorpay/webhook/route.ts"));
  await disableStubs();
});

test("payment.captured enqueues one order_confirmation before shipment with order:{id}:confirmation", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;

  const rpcCalls: RpcCall[] = [];
  const calls: string[] = [];
  featureGlobal().__featureTest = {
    calls,
    serviceClient: captureServiceClient({ rpcCalls }),
  };

  await enableStubs();
  try {
    const response = await webhookPost(webhookRequest(capturePayload()));
    assert.equal(response.status, 200);
    const body = (await response.json()) as { ok?: boolean };
    assert.equal(body.ok, true);

    assert.equal(rpcCalls.length, 1);
    assert.equal(rpcCalls[0]?.name, "enqueue_email_outbox");
    assert.equal(rpcCalls[0]?.args.p_template, "order_confirmation");
    assert.equal(rpcCalls[0]?.args.p_to_email, BUYER_EMAIL);
    assert.equal(rpcCalls[0]?.args.p_idempotency_key, `order:${ORDER_ID}:confirmation`);
    assert.equal(rpcCalls[0]?.args.p_order_id, ORDER_ID);

    const enqueueIdx = calls.indexOf("rpc:enqueue_email_outbox");
    const shipmentIdx = calls.indexOf(`enqueueShipment:${ORDER_ID}`);
    assert.ok(enqueueIdx >= 0, "confirmation enqueue missing");
    assert.ok(shipmentIdx >= 0, "shipment enqueue missing");
    assert.ok(enqueueIdx < shipmentIdx, "confirmation must enqueue before shipment");
  } finally {
    await disableStubs();
  }
});

test("duplicate payment.captured on an already-paid order does not enqueue a second confirmation", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;

  const rpcCalls: RpcCall[] = [];
  const calls: string[] = [];
  featureGlobal().__featureTest = {
    calls,
    serviceClient: captureServiceClient({ alreadyPaid: true, rpcCalls }),
  };

  await enableStubs();
  try {
    const response = await webhookPost(webhookRequest(capturePayload("pay_test_confirm_dup")));
    assert.equal(response.status, 400);
    const body = (await response.json()) as { error?: string };
    assert.equal(body.error, "Order not found or already paid");
    assert.equal(rpcCalls.length, 0, "duplicate capture must not enqueue email");
    assert.equal(calls.some((c) => c.startsWith("enqueueShipment:")), false);
  } finally {
    await disableStubs();
  }
});

test("outbox enqueue failure still returns webhook { ok: true } after a successful capture", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;

  const rpcCalls: RpcCall[] = [];
  const calls: string[] = [];
  featureGlobal().__featureTest = {
    calls,
    serviceClient: captureServiceClient({
      rpcCalls,
      enqueueThrow: new Error(`outbox boom for ${BUYER_EMAIL} ${SECRET_TOKEN}`),
    }),
  };

  await enableStubs();
  try {
    const response = await webhookPost(webhookRequest(capturePayload("pay_test_confirm_fail")));
    assert.equal(response.status, 200);
    const body = (await response.json()) as { ok?: boolean };
    assert.equal(body.ok, true);
    assert.ok(calls.includes(`enqueueShipment:${ORDER_ID}`), "shipment must still run after email failure");
  } finally {
    await disableStubs();
  }
});

test("unpaid place_order path does not import or call email hooks", () => {
  const checkoutActions = readFileSync(join(repoRoot, "app/checkout/actions.ts"), "utf8");
  assert.equal(checkoutActions.includes("lib/email/hooks"), false);
  assert.equal(checkoutActions.includes("enqueueOrderConfirmationEmail"), false);
  assert.equal(checkoutActions.includes("enqueueEmailOutbox"), false);

  const placeOrderSql = readFileSync(
    join(repoRoot, "supabase/migrations/20261209180000_checkout_hardening.sql"),
    "utf8",
  );
  assert.equal(placeOrderSql.includes("enqueue_email_outbox"), false);
  assert.equal(placeOrderSql.includes("email_outbox"), false);
});
