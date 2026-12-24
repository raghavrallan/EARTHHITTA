// feature: email-outbox-enqueue
import assert from "node:assert/strict";
import { afterEach, before, test } from "node:test";
import { ZodError } from "zod";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestState = {
  serviceClient?: unknown;
};

type FeatureTestGlobal = {
  __featureTest?: FeatureTestState;
  __featureStubControl?: FeatureStubControl;
};

function featureGlobal(): FeatureTestGlobal {
  return globalThis as FeatureTestGlobal;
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
const DUPLICATE_ID = "22222222-2222-4222-8222-222222222222";

type RpcCall = { name: string; args: Record<string, unknown> };

function outboxServiceStub(options: {
  data?: unknown;
  error?: { message: string } | null;
  calls: RpcCall[];
}) {
  return {
    async rpc(name: string, args: Record<string, unknown>) {
      options.calls.push({ name, args });
      return {
        data: options.data === undefined ? OUTBOX_ID : options.data,
        error: options.error ?? null,
      };
    },
  };
}

const envKey = "SUPABASE_SERVICE_ROLE_KEY";
let savedServiceKey: string | undefined;

let enqueueEmailOutbox: typeof import("../../lib/email/outbox.ts").enqueueEmailOutbox;
let enqueueEmailOutboxSchema: typeof import("../../lib/email/outbox.ts").enqueueEmailOutboxSchema;

before(async () => {
  // Bind createServiceClient to the feature stub before outbox.ts loads.
  await enableStubs();
  ({ enqueueEmailOutbox, enqueueEmailOutboxSchema } = await import("../../lib/email/outbox.ts"));
  await disableStubs();
});

afterEach(() => {
  delete featureGlobal().__featureTest;
  if (savedServiceKey === undefined) {
    delete process.env[envKey];
  } else {
    process.env[envKey] = savedServiceKey;
  }
  savedServiceKey = undefined;
});

function withServiceKey() {
  savedServiceKey = process.env[envKey];
  process.env[envKey] = "test-service-role-key";
}

// --- 1. Zod validation -------------------------------------------------------

test("enqueueEmailOutboxSchema accepts a valid payload and defaults payload to {}", () => {
  const parsed = enqueueEmailOutboxSchema.safeParse({
    template: "order-confirmation",
    toEmail: "buyer@example.com",
    idempotencyKey: "order:abc:confirmation",
  });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.template, "order-confirmation");
    assert.equal(parsed.data.toEmail, "buyer@example.com");
    assert.equal(parsed.data.idempotencyKey, "order:abc:confirmation");
    assert.deepEqual(parsed.data.payload, {});
    assert.equal(parsed.data.orderId, undefined);
    assert.equal(parsed.data.runAfter, undefined);
  }
});

test("toEmail is trimmed and lowercased before the email check", () => {
  const parsed = enqueueEmailOutboxSchema.safeParse({
    template: "order-confirmation",
    toEmail: "  User@Example.COM  ",
    idempotencyKey: "order:abc:confirmation",
  });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.toEmail, "user@example.com");
  }
});

test("template and idempotencyKey are trimmed; blank values are rejected", () => {
  const trimmed = enqueueEmailOutboxSchema.safeParse({
    template: "  shipped  ",
    toEmail: "buyer@example.com",
    idempotencyKey: "  order:abc:shipped  ",
  });
  assert.equal(trimmed.success, true);
  if (trimmed.success) {
    assert.equal(trimmed.data.template, "shipped");
    assert.equal(trimmed.data.idempotencyKey, "order:abc:shipped");
  }

  assert.equal(
    enqueueEmailOutboxSchema.safeParse({
      template: "   ",
      toEmail: "buyer@example.com",
      idempotencyKey: "k",
    }).success,
    false,
  );
  assert.equal(
    enqueueEmailOutboxSchema.safeParse({
      template: "shipped",
      toEmail: "buyer@example.com",
      idempotencyKey: "   ",
    }).success,
    false,
  );
  assert.equal(
    enqueueEmailOutboxSchema.safeParse({
      template: "",
      toEmail: "buyer@example.com",
      idempotencyKey: "k",
    }).success,
    false,
  );
});

test("invalid email, non-UUID orderId, invalid runAfter, and non-object payload fail", () => {
  assert.equal(
    enqueueEmailOutboxSchema.safeParse({
      template: "shipped",
      toEmail: "not-an-email",
      idempotencyKey: "k",
    }).success,
    false,
  );
  assert.equal(
    enqueueEmailOutboxSchema.safeParse({
      template: "shipped",
      toEmail: "buyer@example.com",
      idempotencyKey: "k",
      orderId: "not-a-uuid",
    }).success,
    false,
  );
  assert.equal(
    enqueueEmailOutboxSchema.safeParse({
      template: "shipped",
      toEmail: "buyer@example.com",
      idempotencyKey: "k",
      runAfter: "tomorrow",
    }).success,
    false,
  );
  assert.equal(
    enqueueEmailOutboxSchema.safeParse({
      template: "shipped",
      toEmail: "buyer@example.com",
      idempotencyKey: "k",
      payload: [],
    }).success,
    false,
  );
  assert.equal(
    enqueueEmailOutboxSchema.safeParse({
      template: "shipped",
      toEmail: "buyer@example.com",
      idempotencyKey: "k",
      payload: null,
    }).success,
    false,
  );
  assert.equal(
    enqueueEmailOutboxSchema.safeParse({
      template: "shipped",
      toEmail: "buyer@example.com",
      idempotencyKey: "k",
      payload: "secret-body",
    }).success,
    false,
  );
});

test("null orderId, ISO runAfter, Date runAfter, and record payloads are accepted", () => {
  const withNullOrder = enqueueEmailOutboxSchema.safeParse({
    template: "shipped",
    toEmail: "buyer@example.com",
    idempotencyKey: "k",
    orderId: null,
    payload: { orderNumber: "EH-1", secret: "must-not-leak" },
    runAfter: "2026-12-24T12:00:00.000Z",
  });
  assert.equal(withNullOrder.success, true);
  if (withNullOrder.success) {
    assert.equal(withNullOrder.data.orderId, null);
    assert.equal(withNullOrder.data.runAfter, "2026-12-24T12:00:00.000Z");
    assert.equal(withNullOrder.data.payload.orderNumber, "EH-1");
  }

  const withDate = enqueueEmailOutboxSchema.safeParse({
    template: "shipped",
    toEmail: "buyer@example.com",
    idempotencyKey: "k",
    orderId: ORDER_ID,
    runAfter: new Date("2026-12-25T08:30:00.000Z"),
  });
  assert.equal(withDate.success, true);
  if (withDate.success) {
    assert.equal(withDate.data.orderId, ORDER_ID);
    assert.ok(withDate.data.runAfter instanceof Date);
  }
});

// --- 2. Service-role RPC args, duplicates, generic errors --------------------

test("enqueueEmailOutbox calls enqueue_email_outbox with normalized service-role args", async () => {
  withServiceKey();
  const calls: RpcCall[] = [];
  featureGlobal().__featureTest = {
    serviceClient: outboxServiceStub({ calls }),
  };

  const result = await enqueueEmailOutbox({
    template: "  order-confirmation  ",
    toEmail: "  User@Example.COM  ",
    idempotencyKey: "  order:abc:confirmation  ",
    orderId: ORDER_ID,
    payload: { orderNumber: "EH-42" },
    runAfter: new Date("2026-12-24T12:00:00.000Z"),
  });

  assert.deepEqual(result, { id: OUTBOX_ID });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.name, "enqueue_email_outbox");
  assert.deepEqual(calls[0]?.args, {
    p_template: "order-confirmation",
    p_to_email: "user@example.com",
    p_idempotency_key: "order:abc:confirmation",
    p_order_id: ORDER_ID,
    p_payload: { orderNumber: "EH-42" },
    p_run_after: "2026-12-24T12:00:00.000Z",
  });
});

test("enqueueEmailOutbox omits p_run_after when unset and sends null order_id when omitted", async () => {
  withServiceKey();
  const calls: RpcCall[] = [];
  featureGlobal().__featureTest = {
    serviceClient: outboxServiceStub({ calls }),
  };

  await enqueueEmailOutbox({
    template: "payment-failed",
    toEmail: "buyer@example.com",
    idempotencyKey: "order:abc:failed",
  });

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0]?.args, {
    p_template: "payment-failed",
    p_to_email: "buyer@example.com",
    p_idempotency_key: "order:abc:failed",
    p_order_id: null,
    p_payload: {},
  });
  assert.equal("p_run_after" in (calls[0]?.args ?? {}), false);
});

test("duplicate idempotency returns the existing id from the RPC without changing the helper contract", async () => {
  withServiceKey();
  const calls: RpcCall[] = [];
  featureGlobal().__featureTest = {
    serviceClient: outboxServiceStub({ data: DUPLICATE_ID, calls }),
  };

  const first = await enqueueEmailOutbox({
    template: "order-confirmation",
    toEmail: "buyer@example.com",
    idempotencyKey: "order:abc:confirmation",
  });
  const second = await enqueueEmailOutbox({
    template: "order-confirmation",
    toEmail: "buyer@example.com",
    idempotencyKey: "order:abc:confirmation",
  });

  assert.deepEqual(first, { id: DUPLICATE_ID });
  assert.deepEqual(second, { id: DUPLICATE_ID });
  assert.equal(calls.length, 2);
  assert.equal(calls[0]?.args.p_idempotency_key, "order:abc:confirmation");
  assert.equal(calls[1]?.args.p_idempotency_key, "order:abc:confirmation");
});

test("RPC errors and empty ids throw a generic message that never leaks email, payload, or secrets", async () => {
  withServiceKey();
  const secretEmail = "secret.buyer@example.com";
  const secretPayload = { token: "rzp_live_secret_token", body: "private note" };
  const secretKey = "order:secret:confirmation";

  const errorCalls: RpcCall[] = [];
  featureGlobal().__featureTest = {
    serviceClient: outboxServiceStub({
      calls: errorCalls,
      error: {
        message: `duplicate key for ${secretEmail} payload=${JSON.stringify(secretPayload)} key=${secretKey}`,
      },
    }),
  };

  await assert.rejects(
    () =>
      enqueueEmailOutbox({
        template: "order-confirmation",
        toEmail: secretEmail,
        idempotencyKey: secretKey,
        payload: secretPayload,
      }),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, "Failed to enqueue email outbox row.");
      assert.equal(error.message.includes(secretEmail), false);
      assert.equal(error.message.includes("rzp_live_secret_token"), false);
      assert.equal(error.message.includes("private note"), false);
      assert.equal(error.message.includes(secretKey), false);
      assert.equal(error.message.includes("duplicate key"), false);
      return true;
    },
  );

  const emptyCalls: RpcCall[] = [];
  featureGlobal().__featureTest = {
    serviceClient: outboxServiceStub({ data: null, calls: emptyCalls }),
  };

  await assert.rejects(
    () =>
      enqueueEmailOutbox({
        template: "order-confirmation",
        toEmail: secretEmail,
        idempotencyKey: secretKey,
        payload: secretPayload,
      }),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, "Failed to enqueue email outbox row.");
      assert.equal(error.message.includes(secretEmail), false);
      assert.equal(error.message.includes("rzp_live_secret_token"), false);
      return true;
    },
  );
});

test("invalid input throws ZodError before calling the RPC", async () => {
  withServiceKey();
  const calls: RpcCall[] = [];
  featureGlobal().__featureTest = {
    serviceClient: outboxServiceStub({ calls }),
  };

  assert.throws(
    () =>
      enqueueEmailOutboxSchema.parse({
        template: "order-confirmation",
        toEmail: "not-an-email",
        idempotencyKey: "k",
      }),
    ZodError,
  );

  await assert.rejects(
    () =>
      enqueueEmailOutbox({
        template: "order-confirmation",
        toEmail: "not-an-email",
        idempotencyKey: "k",
      }),
    ZodError,
  );
  assert.equal(calls.length, 0);
});
