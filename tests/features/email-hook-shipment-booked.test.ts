// feature: email-hook-shipment-booked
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
const JOB_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OUTBOX_ID = "11111111-1111-4111-8111-111111111111";
const BUYER_EMAIL = "buyer@example.com";
const SECRET_TOKEN = "re_live_secret_token_fragment";
const AWB = "AWB-TEST-9001";
const COURIER = "Delhivery";

const envKeys = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SHIPROCKET_EMAIL",
  "SHIPROCKET_PASSWORD",
  "SHIPROCKET_PICKUP_LOCATION",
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

snapshotEnv();
afterEach(restoreEnv);

type RpcCall = { name: string; args: Record<string, unknown> };

type BookShipmentStubOptions = {
  orderId: string;
  existingAwb: string | null;
  bookedAwb?: string | null;
  bookedCourier?: string | null;
  enqueueThrow?: Error;
  rpcCalls: RpcCall[];
  calls: string[];
  updates: Array<{ table: string; patch: Record<string, unknown> }>;
};

function bookShipmentServiceStub(options: BookShipmentStubOptions) {
  const job = {
    id: JOB_ID,
    kind: "book_shipment" as const,
    status: "running",
    payload: { orderId: options.orderId },
    attempts: 1,
  };

  return {
    async rpc(name: string, args: Record<string, unknown>) {
      options.rpcCalls.push({ name, args });
      options.calls.push(`rpc:${name}`);
      if (name === "claim_ops_jobs") {
        return { data: [job], error: null };
      }
      if (name === "enqueue_ops_job") {
        return { data: "sync-job-id", error: null };
      }
      if (name === "enqueue_email_outbox") {
        if (options.enqueueThrow) {
          throw options.enqueueThrow;
        }
        return { data: OUTBOX_ID, error: null };
      }
      throw new Error(`unexpected rpc ${name}`);
    },
    from(table: string) {
      if (table === "shipments") {
        return {
          select(columns: string) {
            options.calls.push(`shipments.select:${columns}`);
            return {
              eq(column: string, value: unknown) {
                options.calls.push(`shipments.eq:${column}=${String(value)}`);
                return {
                  maybeSingle: async () => ({
                    data: { awb: options.existingAwb },
                    error: null,
                  }),
                };
              },
            };
          },
          upsert(row: Record<string, unknown>) {
            options.calls.push("shipments.upsert");
            options.calls.push(`shipments.upsert.awb:${String(row.awb ?? "")}`);
            return Promise.resolve({ error: null });
          },
        };
      }

      if (table === "store_settings") {
        options.calls.push("store_settings.select");
        return {
          select() {
            return {
              eq() {
                return {
                  single: async () => ({ data: { currency: "INR" }, error: null }),
                };
              },
            };
          },
        };
      }

      if (table === "orders") {
        options.calls.push("orders.select");
        return {
          select() {
            return {
              eq() {
                return {
                  single: async () => ({
                    data: {
                      id: options.orderId,
                      email: BUYER_EMAIL,
                      full_name: "Buyer Test",
                      id_text: "EH-42",
                      line1: "12 Herb Lane",
                      city: "Bengaluru",
                      region: "KA",
                      postal_code: "560001",
                      country: "India",
                      phone: "9876543210",
                      payment_status: "paid",
                      status: "placed",
                      subtotal_cents: 19900,
                      created_at: "2026-12-24T10:00:00.000Z",
                      order_items: [
                        {
                          name: "Tea",
                          quantity: 1,
                          unit_price_cents: 19900,
                          product_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
                          products: { weight_grams: 250 },
                        },
                      ],
                    },
                    error: null,
                  }),
                };
              },
            };
          },
        };
      }

      if (table === "ops_jobs") {
        return {
          update(patch: Record<string, unknown>) {
            return {
              eq() {
                options.updates.push({ table: "ops_jobs", patch: { ...patch } });
                options.calls.push(`ops_jobs.update:${String(patch.status)}`);
                return Promise.resolve({ error: null });
              },
            };
          },
        };
      }

      throw new Error(`unexpected table ${table}`);
    },
  };
}

function mockShiprocketFetch(awb: string | null, courier: string | null) {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/auth/login")) {
      return new Response(JSON.stringify({ token: "fake-shiprocket-token" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url.includes("/orders/create/adhoc")) {
      assert.equal(init?.method, "POST");
      return new Response(
        JSON.stringify({
          order_id: 9001,
          shipment_id: 8001,
          awb_code: awb,
          courier_name: courier,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as typeof fetch;
}

let runOpsJobs: typeof import("../../lib/ops/jobs.ts").runOpsJobs;
let buildShipmentEmailEnqueueInput: typeof import("../../lib/email/hooks.ts").buildShipmentEmailEnqueueInput;
let buildShipmentEmailPayload: typeof import("../../lib/email/hooks.ts").buildShipmentEmailPayload;
let enqueueShipmentBookedEmail: typeof import("../../lib/email/hooks.ts").enqueueShipmentBookedEmail;
let opsOrderEmailIdempotencyKey: typeof import("../../lib/email/hooks.ts").opsOrderEmailIdempotencyKey;
let opsOrderEmailTemplate: typeof import("../../lib/email/hooks.ts").opsOrderEmailTemplate;

before(async () => {
  // Load hooks → outbox while the service-client stub is mapped so enqueue_email_outbox hits __featureTest.
  await enableStubs();
  ({
    buildShipmentEmailEnqueueInput,
    buildShipmentEmailPayload,
    enqueueShipmentBookedEmail,
    opsOrderEmailIdempotencyKey,
    opsOrderEmailTemplate,
  } = await import("../../lib/email/hooks.ts"));
  ({ runOpsJobs } = await import("../../lib/ops/jobs.ts"));
  await disableStubs();
});

// --- Pure builders -----------------------------------------------------------

test("opsOrderEmailIdempotencyKey and template map shipment kind", () => {
  assert.equal(opsOrderEmailIdempotencyKey(ORDER_ID, "shipment"), `order:${ORDER_ID}:shipment`);
  assert.equal(opsOrderEmailTemplate("shipment"), "shipment_booked");
});

test("buildShipmentEmailPayload includes optional trimmed awb and courier", () => {
  assert.deepEqual(buildShipmentEmailPayload({ id: ORDER_ID }), { orderId: ORDER_ID });
  assert.deepEqual(
    buildShipmentEmailPayload({
      id: ORDER_ID,
      id_text: " EH-42 ",
      full_name: " Buyer Test ",
      awb: ` ${AWB} `,
      courier: ` ${COURIER} `,
    }),
    {
      orderId: ORDER_ID,
      orderIdText: "EH-42",
      fullName: "Buyer Test",
      awb: AWB,
      courier: COURIER,
    },
  );
  assert.deepEqual(
    buildShipmentEmailPayload({ id: ORDER_ID, awb: "   ", courier: null }),
    { orderId: ORDER_ID },
  );
});

test("buildShipmentEmailEnqueueInput uses shipment_booked and order:{id}:shipment", () => {
  const input = buildShipmentEmailEnqueueInput({
    id: ORDER_ID,
    email: BUYER_EMAIL,
    full_name: "Buyer Test",
    id_text: "EH-42",
    awb: AWB,
    courier: COURIER,
  });
  assert.equal(input.template, "shipment_booked");
  assert.equal(input.toEmail, BUYER_EMAIL);
  assert.equal(input.idempotencyKey, `order:${ORDER_ID}:shipment`);
  assert.equal(input.orderId, ORDER_ID);
  assert.deepEqual(input.payload, {
    orderId: ORDER_ID,
    orderIdText: "EH-42",
    fullName: "Buyer Test",
    awb: AWB,
    courier: COURIER,
  });
});

test("enqueueShipmentBookedEmail is best-effort and returns null without throwing", async () => {
  const errors: Array<{ message: string; meta?: Record<string, unknown> }> = [];
  const logger: EmailHookLogger = {
    error: (message, meta) => {
      errors.push({ message, meta });
    },
  };
  const result = await enqueueShipmentBookedEmail(
    { id: ORDER_ID, email: BUYER_EMAIL, awb: AWB, courier: COURIER },
    {
      logger,
      enqueue: async () => {
        throw new Error(`outbox boom ${BUYER_EMAIL} ${SECRET_TOKEN}`);
      },
    },
  );
  assert.equal(result, null);
  assert.equal(errors.length, 1);
  assert.equal(errors[0]?.message, "[email] outbox enqueue failed");
  assert.equal(errors[0]?.meta?.template, "shipment_booked");
  assert.equal(errors[0]?.meta?.orderId, ORDER_ID);
  const serialized = JSON.stringify(errors);
  assert.equal(serialized.includes(BUYER_EMAIL), false);
  assert.equal(serialized.includes(SECRET_TOKEN), false);
});

// --- Wiring in bookShipment --------------------------------------------------

test("bookShipment wires enqueueShipmentBookedEmail after AWB upsert and stays free of email on awb short-circuit", () => {
  const jobs = readRepo("lib/ops/jobs.ts");
  assert.match(jobs, /from ["']@\/lib\/email\/hooks["']/);
  assert.match(jobs, /enqueueShipmentBookedEmail/);
  assert.match(jobs, /order_id: order\.id/);
  assert.match(jobs, /awb: booked\.awb/);
  assert.match(jobs, /courier: booked\.courier/);
  // Short-circuit returns before order/settings reads and before email.
  assert.match(jobs, /if \(await existingShipmentAwb\(orderId\)\) \{\s*return;/);
});

// --- bookShipment via runOpsJobs ---------------------------------------------

test("bookShipment enqueues shipment_booked via order:{id}:shipment after a new AWB persists", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.SHIPROCKET_EMAIL = "ship@example.com";
  process.env.SHIPROCKET_PASSWORD = "fake-password";
  process.env.SHIPROCKET_PICKUP_LOCATION = "Primary";

  const rpcCalls: RpcCall[] = [];
  const calls: string[] = [];
  const updates: Array<{ table: string; patch: Record<string, unknown> }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockShiprocketFetch(AWB, COURIER);

  featureGlobal().__featureTest = {
    calls,
    serviceClient: bookShipmentServiceStub({
      orderId: ORDER_ID,
      existingAwb: null,
      rpcCalls,
      calls,
      updates,
    }),
  };

  await enableStubs();
  try {
    const summary = await runOpsJobs(10);
    assert.deepEqual(summary, { claimed: 1, done: 1, retried: 0 });
  } finally {
    globalThis.fetch = originalFetch;
    await disableStubs();
  }

  assert.ok(calls.includes("shipments.upsert"));
  assert.ok(calls.includes(`shipments.upsert.awb:${AWB}`));
  const enqueue = rpcCalls.find((c) => c.name === "enqueue_email_outbox");
  assert.ok(enqueue, "shipment_booked enqueue missing");
  assert.equal(enqueue.args.p_template, "shipment_booked");
  assert.equal(enqueue.args.p_to_email, BUYER_EMAIL);
  assert.equal(enqueue.args.p_idempotency_key, `order:${ORDER_ID}:shipment`);
  assert.equal(enqueue.args.p_order_id, ORDER_ID);
  assert.equal(
    (enqueue.args.p_payload as { awb?: string; courier?: string }).awb,
    AWB,
  );
  assert.equal(
    (enqueue.args.p_payload as { awb?: string; courier?: string }).courier,
    COURIER,
  );
  assert.equal(updates.some((u) => u.patch.status === "done"), true);

  // Upsert before enqueue (AWB persisted first).
  const upsertIdx = calls.indexOf("shipments.upsert");
  const enqueueIdx = calls.indexOf("rpc:enqueue_email_outbox");
  assert.ok(upsertIdx >= 0 && enqueueIdx >= 0);
  assert.ok(upsertIdx < enqueueIdx, "AWB upsert must happen before email enqueue");
});

test("bookShipment AWB short-circuit does not read orders or enqueue shipment mail", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  delete process.env.SHIPROCKET_EMAIL;
  delete process.env.SHIPROCKET_PASSWORD;
  delete process.env.SHIPROCKET_PICKUP_LOCATION;

  const rpcCalls: RpcCall[] = [];
  const calls: string[] = [];
  const updates: Array<{ table: string; patch: Record<string, unknown> }> = [];
  const fetchCalls: string[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    fetchCalls.push(String(input));
    throw new Error("fetch must not run when awb exists");
  }) as typeof fetch;

  featureGlobal().__featureTest = {
    calls,
    serviceClient: bookShipmentServiceStub({
      orderId: ORDER_ID,
      existingAwb: "AWB-EXISTING-001",
      rpcCalls,
      calls,
      updates,
    }),
  };

  await enableStubs();
  try {
    const summary = await runOpsJobs(10);
    assert.deepEqual(summary, { claimed: 1, done: 1, retried: 0 });
  } finally {
    globalThis.fetch = originalFetch;
    await disableStubs();
  }

  assert.equal(calls.includes("orders.select"), false);
  assert.equal(calls.includes("store_settings.select"), false);
  assert.equal(calls.includes("shipments.upsert"), false);
  assert.equal(
    rpcCalls.some((c) => c.name === "enqueue_email_outbox"),
    false,
  );
  assert.equal(fetchCalls.length, 0);
});

test("bookShipment enqueue failure never rolls back booking or fails the ops job", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.SHIPROCKET_EMAIL = "ship@example.com";
  process.env.SHIPROCKET_PASSWORD = "fake-password";
  process.env.SHIPROCKET_PICKUP_LOCATION = "Primary";

  const rpcCalls: RpcCall[] = [];
  const calls: string[] = [];
  const updates: Array<{ table: string; patch: Record<string, unknown> }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockShiprocketFetch(AWB, COURIER);

  featureGlobal().__featureTest = {
    calls,
    serviceClient: bookShipmentServiceStub({
      orderId: ORDER_ID,
      existingAwb: null,
      enqueueThrow: new Error(`outbox boom ${BUYER_EMAIL} ${SECRET_TOKEN}`),
      rpcCalls,
      calls,
      updates,
    }),
  };

  await enableStubs();
  try {
    const summary = await runOpsJobs(10);
    assert.deepEqual(summary, { claimed: 1, done: 1, retried: 0 });
  } finally {
    globalThis.fetch = originalFetch;
    await disableStubs();
  }

  assert.ok(calls.includes("shipments.upsert"), "AWB must still persist when email fails");
  assert.equal(updates.some((u) => u.patch.status === "done"), true);
  assert.equal(updates.some((u) => u.patch.status === "failed"), false);
});

test("bookShipment without an AWB does not enqueue shipment_booked", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.SHIPROCKET_EMAIL = "ship@example.com";
  process.env.SHIPROCKET_PASSWORD = "fake-password";
  process.env.SHIPROCKET_PICKUP_LOCATION = "Primary";

  const rpcCalls: RpcCall[] = [];
  const calls: string[] = [];
  const updates: Array<{ table: string; patch: Record<string, unknown> }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockShiprocketFetch(null, null);

  featureGlobal().__featureTest = {
    calls,
    serviceClient: bookShipmentServiceStub({
      orderId: ORDER_ID,
      existingAwb: null,
      rpcCalls,
      calls,
      updates,
    }),
  };

  await enableStubs();
  try {
    const summary = await runOpsJobs(10);
    assert.deepEqual(summary, { claimed: 1, done: 1, retried: 0 });
  } finally {
    globalThis.fetch = originalFetch;
    await disableStubs();
  }

  assert.ok(calls.includes("shipments.upsert"));
  assert.equal(
    rpcCalls.some((c) => c.name === "enqueue_email_outbox"),
    false,
  );
  assert.equal(
    rpcCalls.some((c) => c.name === "enqueue_ops_job"),
    false,
  );
});
