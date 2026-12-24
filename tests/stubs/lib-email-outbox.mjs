/** Feature-test stub for `@/lib/email/outbox` (used by `/api/ops/email`). */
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
