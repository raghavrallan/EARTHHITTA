// feature: email-outbox-batch-size
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMAIL_OUTBOX_BATCH_DEFAULT,
  EMAIL_OUTBOX_BATCH_MAX,
  clampEmailOutboxBatchSize,
} from "../../lib/email/outbox.ts";

test("EMAIL_OUTBOX_BATCH_MAX and DEFAULT are 10", () => {
  assert.equal(EMAIL_OUTBOX_BATCH_MAX, 10);
  assert.equal(EMAIL_OUTBOX_BATCH_DEFAULT, 10);
});

test("clampEmailOutboxBatchSize defaults to 10 when undefined", () => {
  assert.equal(clampEmailOutboxBatchSize(), 10);
  assert.equal(clampEmailOutboxBatchSize(undefined), 10);
});

test("clampEmailOutboxBatchSize keeps values in 1..10 inclusive", () => {
  assert.equal(clampEmailOutboxBatchSize(1), 1);
  assert.equal(clampEmailOutboxBatchSize(5), 5);
  assert.equal(clampEmailOutboxBatchSize(10), 10);
});

test("clampEmailOutboxBatchSize clamps above 10 down to 10", () => {
  assert.equal(clampEmailOutboxBatchSize(11), 10);
  assert.equal(clampEmailOutboxBatchSize(100), 10);
  assert.equal(clampEmailOutboxBatchSize(Number.MAX_SAFE_INTEGER), 10);
});

test("clampEmailOutboxBatchSize clamps 0 and negatives to 1 (matches SQL claim_email_outbox)", () => {
  // Aligns with greatest(1, least(coalesce(p_batch_size, 10), 10)).
  assert.equal(clampEmailOutboxBatchSize(0), 1);
  assert.equal(clampEmailOutboxBatchSize(-1), 1);
  assert.equal(clampEmailOutboxBatchSize(-99), 1);
});

test("clampEmailOutboxBatchSize truncates non-integers and rejects non-finite", () => {
  assert.equal(clampEmailOutboxBatchSize(3.9), 3);
  assert.equal(clampEmailOutboxBatchSize(9.1), 9);
  assert.equal(clampEmailOutboxBatchSize(Number.NaN), 10);
  assert.equal(clampEmailOutboxBatchSize(Number.POSITIVE_INFINITY), 10);
  assert.equal(clampEmailOutboxBatchSize(Number.NEGATIVE_INFINITY), 10);
});
