// feature: email-hooks-idempotency-keys
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildOrderEmailEnqueueInput,
  buildOrderEmailPayload,
  orderEmailIdempotencyKey,
  orderEmailTemplate,
} from "../../lib/email/hooks.ts";

const ORDER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const BUYER_EMAIL = "buyer@example.com";

test("orderEmailIdempotencyKey builds confirmation, failed, and expired keys", () => {
  assert.equal(orderEmailIdempotencyKey(ORDER_ID, "confirmation"), `order:${ORDER_ID}:confirmation`);
  assert.equal(orderEmailIdempotencyKey(ORDER_ID, "failed"), `order:${ORDER_ID}:failed`);
  assert.equal(orderEmailIdempotencyKey(ORDER_ID, "expired"), `order:${ORDER_ID}:expired`);
});

test("orderEmailTemplate maps kinds to outbox template names", () => {
  assert.equal(orderEmailTemplate("confirmation"), "order_confirmation");
  assert.equal(orderEmailTemplate("failed"), "payment_failed");
  assert.equal(orderEmailTemplate("expired"), "order_expired");
});

test("buildOrderEmailPayload includes orderId and optional trimmed orderIdText/fullName", () => {
  assert.deepEqual(buildOrderEmailPayload({ id: ORDER_ID }), { orderId: ORDER_ID });

  assert.deepEqual(
    buildOrderEmailPayload({
      id: ORDER_ID,
      id_text: "  EH-42  ",
      full_name: "  Buyer Test  ",
    }),
    {
      orderId: ORDER_ID,
      orderIdText: "EH-42",
      fullName: "Buyer Test",
    },
  );

  assert.deepEqual(
    buildOrderEmailPayload({
      id: ORDER_ID,
      id_text: "   ",
      full_name: null,
    }),
    { orderId: ORDER_ID },
  );
});

test("buildOrderEmailEnqueueInput maps template, recipient, key, orderId, and payload", () => {
  const confirmation = buildOrderEmailEnqueueInput(
    {
      id: ORDER_ID,
      email: BUYER_EMAIL,
      full_name: "Buyer Test",
      id_text: "EH-42",
    },
    "confirmation",
  );
  assert.deepEqual(confirmation, {
    template: "order_confirmation",
    toEmail: BUYER_EMAIL,
    idempotencyKey: `order:${ORDER_ID}:confirmation`,
    orderId: ORDER_ID,
    payload: {
      orderId: ORDER_ID,
      orderIdText: "EH-42",
      fullName: "Buyer Test",
    },
  });

  const failed = buildOrderEmailEnqueueInput(
    { id: ORDER_ID, email: BUYER_EMAIL },
    "failed",
  );
  assert.equal(failed.template, "payment_failed");
  assert.equal(failed.idempotencyKey, `order:${ORDER_ID}:failed`);

  const expired = buildOrderEmailEnqueueInput(
    { id: ORDER_ID, email: BUYER_EMAIL },
    "expired",
  );
  assert.equal(expired.template, "order_expired");
  assert.equal(expired.idempotencyKey, `order:${ORDER_ID}:expired`);
});
