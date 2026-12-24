// feature: email-hooks-best-effort-enqueue
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  enqueueEmailOutboxBestEffort,
  type EmailHookLogger,
} from "../../lib/email/hooks.ts";
import type { EnqueueEmailOutboxInput } from "../../lib/email/outbox.ts";

const ORDER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const OUTBOX_ID = "11111111-1111-4111-8111-111111111111";
const SECRET_EMAIL = "secret.buyer@example.com";
const SECRET_TOKEN = "re_live_secret_token_fragment";
const SECRET_PAYLOAD_NOTE = "private order note";

function baseInput(overrides: Partial<EnqueueEmailOutboxInput> = {}): EnqueueEmailOutboxInput {
  return {
    template: "order_confirmation",
    toEmail: SECRET_EMAIL,
    idempotencyKey: `order:${ORDER_ID}:confirmation`,
    orderId: ORDER_ID,
    payload: { orderId: ORDER_ID, note: SECRET_PAYLOAD_NOTE, token: SECRET_TOKEN },
    ...overrides,
  };
}

function capturingLogger() {
  const errors: Array<{ message: string; meta?: Record<string, unknown> }> = [];
  const logger: EmailHookLogger = {
    error: (message, meta) => {
      errors.push({ message, meta });
    },
  };
  return { logger, errors };
}

test("enqueueEmailOutboxBestEffort returns the enqueue result on success", async () => {
  const { logger, errors } = capturingLogger();
  const calls: EnqueueEmailOutboxInput[] = [];
  const result = await enqueueEmailOutboxBestEffort(baseInput(), {
    logger,
    enqueue: async (input) => {
      calls.push(input);
      return { id: OUTBOX_ID };
    },
  });
  assert.deepEqual(result, { id: OUTBOX_ID });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.toEmail, SECRET_EMAIL);
  assert.equal(errors.length, 0);
});

test("enqueueEmailOutboxBestEffort catches errors, logs sanitized meta only, and returns null", async () => {
  const { logger, errors } = capturingLogger();
  const result = await enqueueEmailOutboxBestEffort(baseInput(), {
    logger,
    enqueue: async () => {
      throw new Error(`Failed for ${SECRET_EMAIL} Bearer ${SECRET_TOKEN}`);
    },
  });

  assert.equal(result, null);
  assert.equal(errors.length, 1);
  assert.equal(errors[0]?.message, "[email] outbox enqueue failed");
  assert.deepEqual(Object.keys(errors[0]?.meta ?? {}).sort(), ["error", "orderId", "template"]);
  assert.equal(errors[0]?.meta?.template, "order_confirmation");
  assert.equal(errors[0]?.meta?.orderId, ORDER_ID);
  assert.equal(typeof errors[0]?.meta?.error, "string");
  // Logger meta never includes recipient or payload fields.
  assert.equal("toEmail" in (errors[0]?.meta ?? {}), false);
  assert.equal("to_email" in (errors[0]?.meta ?? {}), false);
  assert.equal("payload" in (errors[0]?.meta ?? {}), false);

  const serialized = JSON.stringify(errors);
  assert.equal(serialized.includes(SECRET_EMAIL), false, `recipient leaked: ${serialized}`);
  assert.equal(serialized.includes(SECRET_TOKEN), false, `Resend key leaked: ${serialized}`);
  assert.equal(serialized.includes(SECRET_PAYLOAD_NOTE), false, `payload note leaked via meta: ${serialized}`);
  assert.equal(serialized.includes("Bearer [redacted]"), true);
  assert.equal(String(errors[0]?.meta?.error).includes("[redacted]"), true);
});

test("enqueueEmailOutboxBestEffort never rethrows so callers keep their success path", async () => {
  let continued = false;
  const result = await enqueueEmailOutboxBestEffort(baseInput(), {
    logger: { error() {} },
    enqueue: async () => {
      throw new Error(`boom ${SECRET_EMAIL} ${SECRET_TOKEN}`);
    },
  });
  assert.equal(result, null);
  continued = true;
  assert.equal(continued, true);
});
