// feature: email-hook-order-cancelled
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import type { EmailHookLogger } from "../../lib/email/hooks.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestGlobal = {
  __featureTest?: {
    profile?: { id: string; role: string };
    supabase?: unknown;
    serviceClient?: unknown;
    calls?: string[];
  };
  __featureStubControl?: FeatureStubControl;
};

function featureGlobal(): FeatureTestGlobal {
  return globalThis as FeatureTestGlobal;
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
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

const ORDER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const OUTBOX_ID = "11111111-1111-4111-8111-111111111111";
const ADMIN_ID = "22222222-2222-4222-8222-222222222222";
const BUYER_EMAIL = "buyer@example.com";
const SECRET_TOKEN = "re_live_secret_token_fragment";

const envKeys = ["SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_SUPABASE_URL"] as const;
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

snapshotEnv();
afterEach(restoreEnv);

type RpcCall = { name: string; args: Record<string, unknown> };

function cancelSessionStub(options: {
  cancelError?: { message: string } | null;
  order?: { id: string; email: string; full_name?: string | null; id_text?: string | null } | null;
  orderThrow?: Error;
  rpcCalls: RpcCall[];
  calls: string[];
}) {
  return {
    async rpc(name: string, args: Record<string, unknown>) {
      options.rpcCalls.push({ name, args });
      options.calls.push(`rpc:${name}`);
      if (name !== "cancel_order") {
        throw new Error(`unexpected rpc ${name}`);
      }
      return { data: options.cancelError ? null : { ok: true }, error: options.cancelError ?? null };
    },
    from(table: string) {
      assert.equal(table, "orders");
      options.calls.push("orders.select");
      if (options.orderThrow) {
        throw options.orderThrow;
      }
      return {
        select() {
          return {
            eq() {
              return {
                maybeSingle: async () => ({
                  data: options.order === undefined
                    ? {
                        id: ORDER_ID,
                        email: BUYER_EMAIL,
                        full_name: "Buyer Test",
                        id_text: "EH-42",
                      }
                    : options.order,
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

function enqueueServiceStub(options: {
  rpcCalls: RpcCall[];
  calls: string[];
  enqueueThrow?: Error;
}) {
  return {
    async rpc(name: string, args: Record<string, unknown>) {
      options.rpcCalls.push({ name, args });
      options.calls.push(`rpc:${name}`);
      if (name !== "enqueue_email_outbox") {
        throw new Error(`unexpected rpc ${name}`);
      }
      if (options.enqueueThrow) {
        throw options.enqueueThrow;
      }
      return { data: OUTBOX_ID, error: null };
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

let cancelOrderAction: typeof import("../../app/admin/actions.ts").cancelOrderAction;
let cancelOrder: typeof import("../../app/account/actions.ts").cancelOrder;
let buildOrderCancelledEnqueueInput: typeof import("../../lib/email/hooks.ts").buildOrderCancelledEnqueueInput;
let enqueueOrderCancelledEmail: typeof import("../../lib/email/hooks.ts").enqueueOrderCancelledEmail;
let opsOrderEmailIdempotencyKey: typeof import("../../lib/email/hooks.ts").opsOrderEmailIdempotencyKey;
let opsOrderEmailTemplate: typeof import("../../lib/email/hooks.ts").opsOrderEmailTemplate;

before(async () => {
  // Load hooks → outbox while the service-client stub is mapped so enqueue_email_outbox hits __featureTest.
  await enableStubs();
  ({
    buildOrderCancelledEnqueueInput,
    enqueueOrderCancelledEmail,
    opsOrderEmailIdempotencyKey,
    opsOrderEmailTemplate,
  } = await import("../../lib/email/hooks.ts"));
  ({ cancelOrderAction } = await import("../../app/admin/actions.ts"));
  ({ cancelOrder } = await import("../../app/account/actions.ts"));
  await disableStubs();
});

// --- Pure builders -----------------------------------------------------------

test("opsOrderEmailIdempotencyKey and template map cancelled kind", () => {
  assert.equal(opsOrderEmailIdempotencyKey(ORDER_ID, "cancelled"), `order:${ORDER_ID}:cancelled`);
  assert.equal(opsOrderEmailTemplate("cancelled"), "order_cancelled");
});

test("buildOrderCancelledEnqueueInput uses order_cancelled and order:{id}:cancelled", () => {
  const input = buildOrderCancelledEnqueueInput({
    id: ORDER_ID,
    email: BUYER_EMAIL,
    full_name: "Buyer Test",
    id_text: "EH-42",
  });
  assert.deepEqual(input, {
    template: "order_cancelled",
    toEmail: BUYER_EMAIL,
    idempotencyKey: `order:${ORDER_ID}:cancelled`,
    orderId: ORDER_ID,
    payload: {
      orderId: ORDER_ID,
      orderIdText: "EH-42",
      fullName: "Buyer Test",
    },
  });
});

test("enqueueOrderCancelledEmail is best-effort and returns null without throwing", async () => {
  const errors: Array<{ message: string; meta?: Record<string, unknown> }> = [];
  const logger: EmailHookLogger = {
    error: (message, meta) => {
      errors.push({ message, meta });
    },
  };
  const result = await enqueueOrderCancelledEmail(
    { id: ORDER_ID, email: BUYER_EMAIL },
    {
      logger,
      enqueue: async () => {
        throw new Error(`outbox boom ${BUYER_EMAIL} ${SECRET_TOKEN}`);
      },
    },
  );
  assert.equal(result, null);
  assert.equal(errors[0]?.meta?.template, "order_cancelled");
  assert.equal(JSON.stringify(errors).includes(BUYER_EMAIL), false);
  assert.equal(JSON.stringify(errors).includes(SECRET_TOKEN), false);
});

// --- Source wiring -----------------------------------------------------------

test("desk and account cancel paths enqueue after cancel_order; checkout stays free of email hooks", () => {
  const admin = readRepo("app/admin/actions.ts");
  const account = readRepo("app/account/actions.ts");
  const checkout = readRepo("app/checkout/actions.ts");
  const cancelButton = readRepo("components/storefront/cancel-order.tsx");

  assert.match(admin, /enqueueOrderCancelledEmail/);
  assert.match(admin, /rpc\(["']cancel_order["']/);
  assert.match(account, /enqueueOrderCancelledEmail/);
  assert.match(account, /rpc\(["']cancel_order["']/);
  assert.match(cancelButton, /from ["']@\/app\/account\/actions["']/);
  assert.match(cancelButton, /cancelOrder/);

  assert.equal(checkout.includes("lib/email/hooks"), false);
  assert.equal(checkout.includes("enqueueOrderCancelledEmail"), false);
  assert.equal(checkout.includes("enqueueEmailOutbox"), false);
  assert.equal(/export async function cancelOrder/.test(checkout), false);
});

// --- Admin cancelOrderAction -------------------------------------------------

test("cancelOrderAction enqueues order_cancelled via order:{id}:cancelled after cancel succeeds", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";

  const sessionRpc: RpcCall[] = [];
  const serviceRpc: RpcCall[] = [];
  const calls: string[] = [];
  featureGlobal().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: cancelSessionStub({ rpcCalls: sessionRpc, calls }),
    serviceClient: enqueueServiceStub({ rpcCalls: serviceRpc, calls }),
    calls,
  };

  const form = new FormData();
  form.set("orderId", ORDER_ID);

  await enableStubs();
  try {
    const digest = await catchRedirect(() => cancelOrderAction(form));
    assert.match(digest, /Order(\+|%20| )cancelled/);
  } finally {
    await disableStubs();
  }

  assert.equal(sessionRpc.length, 1);
  assert.equal(sessionRpc[0]?.name, "cancel_order");
  assert.deepEqual(sessionRpc[0]?.args, { p_order: ORDER_ID });

  const enqueue = serviceRpc.find((c) => c.name === "enqueue_email_outbox");
  assert.ok(enqueue);
  assert.equal(enqueue.args.p_template, "order_cancelled");
  assert.equal(enqueue.args.p_idempotency_key, `order:${ORDER_ID}:cancelled`);
  assert.equal(enqueue.args.p_to_email, BUYER_EMAIL);
  assert.equal(enqueue.args.p_order_id, ORDER_ID);

  const cancelIdx = calls.indexOf("rpc:cancel_order");
  const enqueueIdx = calls.indexOf("rpc:enqueue_email_outbox");
  assert.ok(cancelIdx >= 0 && enqueueIdx >= 0);
  assert.ok(cancelIdx < enqueueIdx);
});

test("cancelOrderAction does not enqueue when cancel_order RPC fails", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";

  const sessionRpc: RpcCall[] = [];
  const serviceRpc: RpcCall[] = [];
  const calls: string[] = [];
  featureGlobal().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: cancelSessionStub({
      cancelError: { message: "Only unpaid placed orders can be cancelled" },
      rpcCalls: sessionRpc,
      calls,
    }),
    serviceClient: enqueueServiceStub({ rpcCalls: serviceRpc, calls }),
    calls,
  };

  const form = new FormData();
  form.set("orderId", ORDER_ID);

  await enableStubs();
  try {
    const digest = await catchRedirect(() => cancelOrderAction(form));
    assert.match(digest, /notice=/);
    assert.equal(/Order(\+|%20| )cancelled/.test(digest), false);
  } finally {
    await disableStubs();
  }

  assert.equal(sessionRpc.length, 1);
  assert.equal(serviceRpc.length, 0);
  assert.equal(calls.includes("orders.select"), false);
});

test("cancelOrderAction enqueue failure never fails the desk cancel action", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";

  const sessionRpc: RpcCall[] = [];
  const serviceRpc: RpcCall[] = [];
  const calls: string[] = [];
  featureGlobal().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: cancelSessionStub({ rpcCalls: sessionRpc, calls }),
    serviceClient: enqueueServiceStub({
      rpcCalls: serviceRpc,
      calls,
      enqueueThrow: new Error(`outbox boom ${BUYER_EMAIL} ${SECRET_TOKEN}`),
    }),
    calls,
  };

  const form = new FormData();
  form.set("orderId", ORDER_ID);

  await enableStubs();
  try {
    const digest = await catchRedirect(() => cancelOrderAction(form));
    assert.match(digest, /Order(\+|%20| )cancelled/);
  } finally {
    await disableStubs();
  }

  assert.equal(sessionRpc[0]?.name, "cancel_order");
  assert.ok(calls.includes("revalidatePath:/admin/orders"));
});

test("cancelOrderAction denies a non-admin before calling cancel_order", async () => {
  const sessionRpc: RpcCall[] = [];
  const calls: string[] = [];
  featureGlobal().__featureTest = {
    profile: { id: ADMIN_ID, role: "customer" },
    supabase: cancelSessionStub({ rpcCalls: sessionRpc, calls }),
    calls,
  };

  const form = new FormData();
  form.set("orderId", ORDER_ID);

  await enableStubs();
  try {
    await assert.rejects(
      () => cancelOrderAction(form),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /not admin|admin profile/);
        return true;
      },
    );
  } finally {
    await disableStubs();
  }

  assert.equal(sessionRpc.length, 0);
});

// --- Account cancelOrder -----------------------------------------------------

test("account cancelOrder enqueues order_cancelled after cancel_order succeeds", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";

  const sessionRpc: RpcCall[] = [];
  const serviceRpc: RpcCall[] = [];
  const calls: string[] = [];
  featureGlobal().__featureTest = {
    supabase: cancelSessionStub({ rpcCalls: sessionRpc, calls }),
    serviceClient: enqueueServiceStub({ rpcCalls: serviceRpc, calls }),
    calls,
  };

  await enableStubs();
  try {
    const result = await cancelOrder(ORDER_ID);
    assert.equal(result.status, "success");
    assert.match(result.message ?? "", /cancelled/i);
  } finally {
    await disableStubs();
  }

  assert.equal(sessionRpc[0]?.name, "cancel_order");
  const enqueue = serviceRpc.find((c) => c.name === "enqueue_email_outbox");
  assert.ok(enqueue);
  assert.equal(enqueue.args.p_template, "order_cancelled");
  assert.equal(enqueue.args.p_idempotency_key, `order:${ORDER_ID}:cancelled`);
});

test("account cancelOrder does not enqueue when cancel_order fails", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";

  const sessionRpc: RpcCall[] = [];
  const serviceRpc: RpcCall[] = [];
  const calls: string[] = [];
  featureGlobal().__featureTest = {
    supabase: cancelSessionStub({
      cancelError: { message: "Only unpaid placed orders can be cancelled" },
      rpcCalls: sessionRpc,
      calls,
    }),
    serviceClient: enqueueServiceStub({ rpcCalls: serviceRpc, calls }),
    calls,
  };

  await enableStubs();
  try {
    const result = await cancelOrder(ORDER_ID);
    assert.equal(result.status, "error");
  } finally {
    await disableStubs();
  }

  assert.equal(sessionRpc.length, 1);
  assert.equal(serviceRpc.length, 0);
  assert.equal(calls.includes("orders.select"), false);
});

test("account cancelOrder enqueue failure never fails the cancel success path", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";

  const sessionRpc: RpcCall[] = [];
  const serviceRpc: RpcCall[] = [];
  const calls: string[] = [];
  featureGlobal().__featureTest = {
    supabase: cancelSessionStub({ rpcCalls: sessionRpc, calls }),
    serviceClient: enqueueServiceStub({
      rpcCalls: serviceRpc,
      calls,
      enqueueThrow: new Error(`outbox boom ${BUYER_EMAIL} ${SECRET_TOKEN}`),
    }),
    calls,
  };

  await enableStubs();
  try {
    const result = await cancelOrder(ORDER_ID);
    assert.equal(result.status, "success");
  } finally {
    await disableStubs();
  }

  assert.ok(calls.includes("revalidatePath:/"));
});
