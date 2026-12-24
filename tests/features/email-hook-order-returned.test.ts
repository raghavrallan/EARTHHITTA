// feature: email-hook-order-returned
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

function markReturnedSessionStub(options: {
  data?: Record<string, unknown> | null;
  error?: { message: string } | null;
  order?: { id: string; email: string; full_name?: string | null; id_text?: string | null } | null;
  orderThrow?: Error;
  skipOrder?: boolean;
  rpcCalls: RpcCall[];
  calls: string[];
}) {
  return {
    async rpc(name: string, args: Record<string, unknown>) {
      options.rpcCalls.push({ name, args });
      options.calls.push(`rpc:${name}`);
      if (name !== "mark_order_returned") {
        throw new Error(`unexpected rpc ${name}`);
      }
      return {
        data:
          options.data === undefined
            ? { ok: true, already_returned: false, returned_at: "2026-12-24T12:00:00.000Z" }
            : options.data,
        error: options.error ?? null,
      };
    },
    from(table: string) {
      assert.equal(table, "orders");
      options.calls.push("orders.select");
      if (options.skipOrder) {
        throw new Error("orders select must not run when mark_order_returned failed");
      }
      if (options.orderThrow) {
        throw options.orderThrow;
      }
      return {
        select() {
          return {
            eq() {
              return {
                maybeSingle: async () => ({
                  data:
                    options.order === undefined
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

let markOrderReturnedAction: typeof import("../../app/admin/orders/actions.ts").markOrderReturnedAction;
let buildOrderReturnedEnqueueInput: typeof import("../../lib/email/hooks.ts").buildOrderReturnedEnqueueInput;
let enqueueOrderReturnedEmail: typeof import("../../lib/email/hooks.ts").enqueueOrderReturnedEmail;
let opsOrderEmailIdempotencyKey: typeof import("../../lib/email/hooks.ts").opsOrderEmailIdempotencyKey;
let opsOrderEmailTemplate: typeof import("../../lib/email/hooks.ts").opsOrderEmailTemplate;

before(async () => {
  // Load hooks → outbox while the service-client stub is mapped so enqueue_email_outbox hits __featureTest.
  await enableStubs();
  ({
    buildOrderReturnedEnqueueInput,
    enqueueOrderReturnedEmail,
    opsOrderEmailIdempotencyKey,
    opsOrderEmailTemplate,
  } = await import("../../lib/email/hooks.ts"));
  ({ markOrderReturnedAction } = await import("../../app/admin/orders/actions.ts"));
  await disableStubs();
});

// --- Pure builders -----------------------------------------------------------

test("opsOrderEmailIdempotencyKey and template map returned kind", () => {
  assert.equal(opsOrderEmailIdempotencyKey(ORDER_ID, "returned"), `order:${ORDER_ID}:returned`);
  assert.equal(opsOrderEmailTemplate("returned"), "order_returned");
});

test("buildOrderReturnedEnqueueInput uses order_returned and order:{id}:returned", () => {
  const input = buildOrderReturnedEnqueueInput({
    id: ORDER_ID,
    email: BUYER_EMAIL,
    full_name: "Buyer Test",
    id_text: "EH-42",
  });
  assert.deepEqual(input, {
    template: "order_returned",
    toEmail: BUYER_EMAIL,
    idempotencyKey: `order:${ORDER_ID}:returned`,
    orderId: ORDER_ID,
    payload: {
      orderId: ORDER_ID,
      orderIdText: "EH-42",
      fullName: "Buyer Test",
    },
  });
});

test("enqueueOrderReturnedEmail is best-effort and returns null without throwing", async () => {
  const errors: Array<{ message: string; meta?: Record<string, unknown> }> = [];
  const logger: EmailHookLogger = {
    error: (message, meta) => {
      errors.push({ message, meta });
    },
  };
  const result = await enqueueOrderReturnedEmail(
    { id: ORDER_ID, email: BUYER_EMAIL },
    {
      logger,
      enqueue: async () => {
        throw new Error(`outbox boom ${BUYER_EMAIL} ${SECRET_TOKEN}`);
      },
    },
  );
  assert.equal(result, null);
  assert.equal(errors[0]?.meta?.template, "order_returned");
  assert.equal(JSON.stringify(errors).includes(BUYER_EMAIL), false);
  assert.equal(JSON.stringify(errors).includes(SECRET_TOKEN), false);
});

// --- Source wiring -----------------------------------------------------------

test("markOrderReturnedAction enqueues only after mark_order_returned and never on RPC failure path", () => {
  const actions = readRepo("app/admin/orders/actions.ts");
  assert.match(actions, /enqueueOrderReturnedEmail/);
  assert.match(actions, /rpc\(["']mark_order_returned["']/);
  assert.match(actions, /never enqueue return mail when mark_order_returned fails/);
  assert.match(actions, /Swallow — return confirm already succeeded/);
});

// --- markOrderReturnedAction behavior ----------------------------------------

test("markOrderReturnedAction enqueues order_returned via order:{id}:returned after success", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";

  const sessionRpc: RpcCall[] = [];
  const serviceRpc: RpcCall[] = [];
  const calls: string[] = [];
  featureGlobal().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: markReturnedSessionStub({ rpcCalls: sessionRpc, calls }),
    serviceClient: enqueueServiceStub({ rpcCalls: serviceRpc, calls }),
    calls,
  };

  const form = new FormData();
  form.set("orderId", ORDER_ID);

  await enableStubs();
  try {
    const digest = await catchRedirect(() => markOrderReturnedAction(form));
    assert.match(digest, /Return(\+|%20| )confirmed/);
  } finally {
    await disableStubs();
  }

  assert.equal(sessionRpc[0]?.name, "mark_order_returned");
  const enqueue = serviceRpc.find((c) => c.name === "enqueue_email_outbox");
  assert.ok(enqueue);
  assert.equal(enqueue.args.p_template, "order_returned");
  assert.equal(enqueue.args.p_idempotency_key, `order:${ORDER_ID}:returned`);
  assert.equal(enqueue.args.p_to_email, BUYER_EMAIL);
  assert.equal(enqueue.args.p_order_id, ORDER_ID);

  const rpcIdx = calls.indexOf("rpc:mark_order_returned");
  const enqueueIdx = calls.indexOf("rpc:enqueue_email_outbox");
  assert.ok(rpcIdx >= 0 && enqueueIdx >= 0);
  assert.ok(rpcIdx < enqueueIdx);
});

test("markOrderReturnedAction still enqueues on idempotent already-returned success", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";

  const sessionRpc: RpcCall[] = [];
  const serviceRpc: RpcCall[] = [];
  const calls: string[] = [];
  featureGlobal().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: markReturnedSessionStub({
      data: { ok: true, already_returned: true, returned_at: "2026-12-24T11:00:00.000Z" },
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
    const digest = await catchRedirect(() => markOrderReturnedAction(form));
    assert.match(digest, /already(\+|%20| )marked(\+|%20| )returned/);
  } finally {
    await disableStubs();
  }

  const enqueue = serviceRpc.find((c) => c.name === "enqueue_email_outbox");
  assert.ok(enqueue, "already-returned success still enqueues once via idempotency key");
  assert.equal(enqueue.args.p_idempotency_key, `order:${ORDER_ID}:returned`);
});

test("markOrderReturnedAction never enqueues when mark_order_returned RPC fails", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";

  const sessionRpc: RpcCall[] = [];
  const serviceRpc: RpcCall[] = [];
  const calls: string[] = [];
  featureGlobal().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: markReturnedSessionStub({
      error: { message: "Only a shipped order can be marked returned" },
      skipOrder: true,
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
    const digest = await catchRedirect(() => markOrderReturnedAction(form));
    assert.match(digest, /shipped(\+|%20| )order/);
    assert.equal(/Return(\+|%20| )confirmed/.test(digest), false);
  } finally {
    await disableStubs();
  }

  assert.equal(sessionRpc.length, 1);
  assert.equal(serviceRpc.length, 0);
  assert.equal(calls.includes("orders.select"), false);
});

test("markOrderReturnedAction enqueue failure never fails the desk return action", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";

  const sessionRpc: RpcCall[] = [];
  const serviceRpc: RpcCall[] = [];
  const calls: string[] = [];
  featureGlobal().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: markReturnedSessionStub({ rpcCalls: sessionRpc, calls }),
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
    const digest = await catchRedirect(() => markOrderReturnedAction(form));
    assert.match(digest, /Return(\+|%20| )confirmed/);
  } finally {
    await disableStubs();
  }

  assert.ok(calls.includes(`revalidatePath:/admin/orders/${ORDER_ID}`));
  assert.ok(calls.includes("revalidatePath:/admin/products"));
});
