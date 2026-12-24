/** Feature-test stub for `@/lib/email/outbox` (used by `/api/ops/email` and admin email resend). */
export const EMAIL_OUTBOX_BATCH_DEFAULT = 10;
export const EMAIL_OUTBOX_BATCH_MAX = 10;
export const EMAIL_OUTBOX_MAX_ATTEMPTS = 5;
export const EMAIL_OUTBOX_RETRY_MS = 60_000;

export function clampEmailOutboxBatchSize(batchSize = EMAIL_OUTBOX_BATCH_DEFAULT) {
  const raw =
    typeof batchSize === "number" && Number.isFinite(batchSize)
      ? Math.trunc(batchSize)
      : EMAIL_OUTBOX_BATCH_DEFAULT;
  return Math.max(1, Math.min(EMAIL_OUTBOX_BATCH_MAX, raw));
}

export function isEmailOutboxCronAuthorized(authorizationHeader, cronSecret = process.env.CRON_SECRET) {
  if (!authorizationHeader || !cronSecret) return false;
  const received = Buffer.from(authorizationHeader);
  const expected = Buffer.from(`Bearer ${cronSecret}`);
  if (expected.length !== received.length) return false;
  // Feature stub: length-matched equality is enough (real helper uses timingSafeEqual).
  return received.equals(expected);
}

export function sanitizeEmailOutboxError(error) {
  const message = error instanceof Error ? error.message : String(error ?? "unknown");
  return message.replace(/Bearer\s+\S+/gi, "Bearer [redacted]");
}

/**
 * Records enqueue calls for admin resend / route tests.
 * Prefer `enqueueEmailOutboxFn` when a test needs the full input object.
 */
export async function enqueueEmailOutbox(input) {
  const calls = globalThis.__featureTest?.calls;
  if (calls) {
    calls.push(
      `enqueueEmailOutbox:${String(input?.template ?? "")}:${String(input?.idempotencyKey ?? "")}`,
    );
  }
  const captured = globalThis.__featureTest?.enqueueEmailOutboxInputs;
  if (Array.isArray(captured)) {
    captured.push(input);
  }
  if (globalThis.__featureTest?.enqueueEmailOutboxError) {
    throw new Error(String(globalThis.__featureTest.enqueueEmailOutboxError));
  }
  if (typeof globalThis.__featureTest?.enqueueEmailOutboxFn === "function") {
    return globalThis.__featureTest.enqueueEmailOutboxFn(input);
  }
  return (
    globalThis.__featureTest?.enqueueEmailOutboxResult ?? {
      id: "11111111-1111-4111-8111-111111111111",
    }
  );
}

export async function runEmailOutboxBatch(batchSize = EMAIL_OUTBOX_BATCH_DEFAULT) {
  const calls = globalThis.__featureTest?.calls;
  if (calls) {
    calls.push(`runEmailOutboxBatch:${batchSize}`);
  }
  if (globalThis.__featureTest?.runEmailOutboxBatchError) {
    throw new Error(String(globalThis.__featureTest.runEmailOutboxBatchError));
  }
  return (
    globalThis.__featureTest?.runEmailOutboxBatchResult ?? {
      claimed: 0,
      sent: 0,
      retried: 0,
      failed: 0,
      skipped: 0,
    }
  );
}
