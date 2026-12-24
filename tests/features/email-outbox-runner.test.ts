// feature: email-outbox-runner
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMAIL_OUTBOX_RETRY_MS,
  runEmailOutboxBatch,
  type EmailOutboxRow,
} from "../../lib/email/outbox.ts";

const OUTBOX_A = "11111111-1111-4111-8111-111111111111";
const OUTBOX_B = "22222222-2222-4222-8222-222222222222";
const OUTBOX_C = "33333333-3333-4333-8333-333333333333";
const RECIPIENT = "secret.buyer@example.com";
const API_KEY = "re_test_live_secret_key_fragment";
const FROM = "orders@earthhitta.example";
const NOW_MS = Date.parse("2026-12-24T12:00:00.000Z");

type UpdateCall = {
  table: string;
  patch: Record<string, unknown>;
  id: string;
};

type RpcCall = { name: string; args: Record<string, unknown> };

function claimedRow(overrides: Partial<EmailOutboxRow> = {}): Record<string, unknown> {
  return {
    id: OUTBOX_A,
    template: "order_confirmation",
    to_email: RECIPIENT,
    order_id: null,
    payload: { fullName: "Asha", orderIdText: "EH-42" },
    status: "processing",
    attempts: 1,
    idempotency_key: "order:runner:confirmation",
    last_error: null,
    run_after: "2026-12-24T11:00:00.000Z",
    created_at: "2026-12-24T10:00:00.000Z",
    ...overrides,
  };
}

function batchSupabaseStub(options: {
  rows?: Record<string, unknown>[];
  rpcError?: { message: string } | null;
  updateError?: { message: string } | null;
  rpcCalls: RpcCall[];
  updates: UpdateCall[];
}) {
  return {
    async rpc(name: string, args: Record<string, unknown>) {
      options.rpcCalls.push({ name, args });
      return {
        data: options.rows ?? [],
        error: options.rpcError ?? null,
      };
    },
    from(table: string) {
      return {
        update(patch: Record<string, unknown>) {
          return {
            async eq(column: string, value: unknown) {
              assert.equal(column, "id");
              options.updates.push({
                table,
                patch,
                id: String(value),
              });
              return { error: options.updateError ?? null };
            },
          };
        },
      };
    },
  };
}

function assertCountsOnly(summary: Record<string, unknown>) {
  assert.deepEqual(Object.keys(summary).sort(), [
    "claimed",
    "failed",
    "retried",
    "sent",
    "skipped",
  ]);
  for (const key of Object.keys(summary)) {
    assert.equal(typeof summary[key], "number");
  }
  const serialized = JSON.stringify(summary);
  assert.equal(serialized.includes(RECIPIENT), false);
  assert.equal(serialized.includes(API_KEY), false);
  assert.equal(serialized.includes("to_email"), false);
  assert.equal(serialized.includes("payload"), false);
  assert.equal(serialized.includes("html"), false);
  assert.equal(serialized.includes("Bearer"), false);
}

test("runEmailOutboxBatch claims via claim_email_outbox with clamped batch size", async () => {
  const rpcCalls: RpcCall[] = [];
  const updates: UpdateCall[] = [];

  const summary = await runEmailOutboxBatch(25, {
    supabase: batchSupabaseStub({
      rows: [claimedRow()],
      rpcCalls,
      updates,
    }) as never,
    env: { RESEND_API_KEY: "", EMAIL_FROM: FROM },
    fetch: async () => {
      throw new Error("dry-run must not fetch");
    },
    now: () => NOW_MS,
  });

  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0]?.name, "claim_email_outbox");
  assert.deepEqual(rpcCalls[0]?.args, { p_batch_size: 10 });
  assert.deepEqual(summary, {
    claimed: 1,
    sent: 1,
    retried: 0,
    failed: 0,
    skipped: 0,
  });
  assertCountsOnly(summary);
  assert.equal(updates[0]?.patch.status, "sent");
  assert.equal(updates[0]?.patch.last_error, null);
});

test("runEmailOutboxBatch dry-run sends claimed rows and returns counts only", async () => {
  const rpcCalls: RpcCall[] = [];
  const updates: UpdateCall[] = [];
  let fetchCalls = 0;

  const summary = await runEmailOutboxBatch(3, {
    supabase: batchSupabaseStub({
      rows: [
        claimedRow({ id: OUTBOX_A, attempts: 1 }),
        claimedRow({
          id: OUTBOX_B,
          attempts: 2,
          idempotency_key: "order:runner:b",
        }),
      ],
      rpcCalls,
      updates,
    }) as never,
    env: { RESEND_API_KEY: "", EMAIL_FROM: FROM },
    fetch: async () => {
      fetchCalls += 1;
      throw new Error("dry-run must not fetch");
    },
    now: () => NOW_MS,
  });

  assert.deepEqual(rpcCalls[0]?.args, { p_batch_size: 3 });
  assert.equal(fetchCalls, 0);
  assert.deepEqual(summary, {
    claimed: 2,
    sent: 2,
    retried: 0,
    failed: 0,
    skipped: 0,
  });
  assertCountsOnly(summary);
  assert.equal(updates.length, 2);
});

test("runEmailOutboxBatch live success increments sent without leaking PII", async () => {
  const updates: UpdateCall[] = [];
  let fetchCalls = 0;

  const summary = await runEmailOutboxBatch(1, {
    supabase: batchSupabaseStub({
      rows: [claimedRow({ attempts: 1 })],
      rpcCalls: [],
      updates,
    }) as never,
    env: {
      RESEND_API_KEY: API_KEY,
      EMAIL_FROM: FROM,
      EMAIL_DRY_RUN: "false",
    },
    fetch: async () => {
      fetchCalls += 1;
      return new Response(JSON.stringify({ id: "msg_ok" }), { status: 200 });
    },
    now: () => NOW_MS,
  });

  assert.equal(fetchCalls, 1);
  assert.deepEqual(summary, {
    claimed: 1,
    sent: 1,
    retried: 0,
    failed: 0,
    skipped: 0,
  });
  assertCountsOnly(summary);
  assert.deepEqual(updates[0]?.patch, { status: "sent", last_error: null });
});

test("runEmailOutboxBatch does not double-increment attempts on processing rows", async () => {
  const updates: UpdateCall[] = [];

  const summary = await runEmailOutboxBatch(1, {
    supabase: batchSupabaseStub({
      rows: [claimedRow({ status: "processing", attempts: 3 })],
      rpcCalls: [],
      updates,
    }) as never,
    env: {
      RESEND_API_KEY: API_KEY,
      EMAIL_FROM: FROM,
      EMAIL_DRY_RUN: "false",
    },
    fetch: async () =>
      new Response(JSON.stringify({ error: `fail ${RECIPIENT}` }), { status: 500 }),
    now: () => NOW_MS,
  });

  assert.deepEqual(summary, {
    claimed: 1,
    sent: 0,
    retried: 1,
    failed: 0,
    skipped: 0,
  });
  assertCountsOnly(summary);
  assert.equal(updates.length, 1);
  assert.deepEqual(updates[0]?.patch, {
    status: "queued",
    last_error: "Email provider returned HTTP 500.",
    run_after: new Date(NOW_MS + EMAIL_OUTBOX_RETRY_MS).toISOString(),
    attempts: 3,
  });
  assert.equal(String(updates[0]?.patch.last_error).includes(RECIPIENT), false);
});

test("runEmailOutboxBatch marks failed on the 5th attempt with 60s backoff", async () => {
  const updates: UpdateCall[] = [];

  const summary = await runEmailOutboxBatch(1, {
    supabase: batchSupabaseStub({
      rows: [claimedRow({ status: "processing", attempts: 5 })],
      rpcCalls: [],
      updates,
    }) as never,
    env: {
      RESEND_API_KEY: API_KEY,
      EMAIL_FROM: FROM,
      EMAIL_DRY_RUN: "false",
    },
    fetch: async () => {
      throw new Error(`network boom for ${RECIPIENT} Bearer ${API_KEY}`);
    },
    now: () => NOW_MS,
  });

  assert.deepEqual(summary, {
    claimed: 1,
    sent: 0,
    retried: 0,
    failed: 1,
    skipped: 0,
  });
  assertCountsOnly(summary);
  assert.equal(updates[0]?.patch.status, "failed");
  assert.equal(updates[0]?.patch.attempts, 5);
  assert.equal(
    updates[0]?.patch.run_after,
    new Date(NOW_MS + EMAIL_OUTBOX_RETRY_MS).toISOString(),
  );
  assert.equal(String(updates[0]?.patch.last_error).includes(RECIPIENT), false);
  assert.equal(String(updates[0]?.patch.last_error).includes(API_KEY), false);
});

test("runEmailOutboxBatch tallies skipped terminal rows without writing secrets", async () => {
  const updates: UpdateCall[] = [];

  const summary = await runEmailOutboxBatch(2, {
    supabase: batchSupabaseStub({
      rows: [
        claimedRow({ id: OUTBOX_A, status: "sent", attempts: 1 }),
        claimedRow({ id: OUTBOX_B, status: "failed", attempts: 5 }),
      ],
      rpcCalls: [],
      updates,
    }) as never,
    env: { RESEND_API_KEY: "", EMAIL_FROM: FROM },
    fetch: async () => {
      throw new Error("must not fetch skipped rows");
    },
    now: () => NOW_MS,
  });

  assert.deepEqual(summary, {
    claimed: 2,
    sent: 0,
    retried: 0,
    failed: 0,
    skipped: 2,
  });
  assertCountsOnly(summary);
  assert.equal(updates.length, 0);
});

test("runEmailOutboxBatch mixes sent retried failed into counts-only summary", async () => {
  const updates: UpdateCall[] = [];
  let fetchCalls = 0;

  const summary = await runEmailOutboxBatch(10, {
    supabase: batchSupabaseStub({
      rows: [
        claimedRow({ id: OUTBOX_A, attempts: 1 }),
        claimedRow({
          id: OUTBOX_B,
          attempts: 2,
          status: "processing",
          idempotency_key: "order:runner:b",
        }),
        claimedRow({
          id: OUTBOX_C,
          attempts: 5,
          status: "processing",
          idempotency_key: "order:runner:c",
        }),
      ],
      rpcCalls: [],
      updates,
    }) as never,
    env: {
      RESEND_API_KEY: API_KEY,
      EMAIL_FROM: FROM,
      EMAIL_DRY_RUN: "false",
    },
    fetch: async () => {
      fetchCalls += 1;
      if (fetchCalls === 1) {
        return new Response(JSON.stringify({ id: "msg_ok" }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: "nope" }), { status: 500 });
    },
    now: () => NOW_MS,
  });

  assert.equal(fetchCalls, 3);
  assert.deepEqual(summary, {
    claimed: 3,
    sent: 1,
    retried: 1,
    failed: 1,
    skipped: 0,
  });
  assertCountsOnly(summary);
});

test("runEmailOutboxBatch recovers a mid-batch throw (re-queue) and still processes later rows", async () => {
  const updates: UpdateCall[] = [];
  let updateCalls = 0;

  const supabase = {
    async rpc(name: string, args: Record<string, unknown>) {
      assert.equal(name, "claim_email_outbox");
      assert.deepEqual(args, { p_batch_size: 2 });
      return {
        data: [
          claimedRow({ id: OUTBOX_A, attempts: 2, status: "processing" }),
          claimedRow({
            id: OUTBOX_B,
            attempts: 1,
            status: "processing",
            idempotency_key: "order:runner:b",
          }),
        ],
        error: null,
      };
    },
    from(table: string) {
      return {
        update(patch: Record<string, unknown>) {
          return {
            async eq(column: string, value: unknown) {
              assert.equal(column, "id");
              updateCalls += 1;
              // First write is sendOutboxRow marking A sent — throw so the batch catch recovers A.
              if (updateCalls === 1) {
                throw new Error(
                  `update boom for ${RECIPIENT} Bearer ${API_KEY}`,
                );
              }
              updates.push({
                table,
                patch,
                id: String(value),
              });
              return { error: null };
            },
          };
        },
      };
    },
  };

  const summary = await runEmailOutboxBatch(2, {
    supabase: supabase as never,
    env: { RESEND_API_KEY: "", EMAIL_FROM: FROM },
    fetch: async () => {
      throw new Error("dry-run must not fetch");
    },
    now: () => NOW_MS,
  });

  assert.deepEqual(summary, {
    claimed: 2,
    sent: 1,
    retried: 1,
    failed: 0,
    skipped: 0,
  });
  assertCountsOnly(summary);

  const recoveredA = updates.find((u) => u.id === OUTBOX_A);
  const sentB = updates.find((u) => u.id === OUTBOX_B);
  assert.ok(recoveredA, "thrown row A must be recovered out of processing");
  assert.deepEqual(recoveredA?.patch, {
    status: "queued",
    last_error: "update boom for [redacted] Bearer [redacted]",
    run_after: new Date(NOW_MS + EMAIL_OUTBOX_RETRY_MS).toISOString(),
    attempts: 2,
  });
  assert.equal(String(recoveredA?.patch.last_error).includes(RECIPIENT), false);
  assert.equal(String(recoveredA?.patch.last_error).includes(API_KEY), false);
  assert.ok(sentB, "later claimed row B must still process");
  assert.deepEqual(sentB?.patch, { status: "sent", last_error: null });
  assert.equal(
    updates.some((u) => u.id === OUTBOX_A && u.patch.status === "processing"),
    false,
  );
});

test("runEmailOutboxBatch recovers a mid-batch throw at attempt 5 as failed and continues", async () => {
  const updates: UpdateCall[] = [];
  let updateCalls = 0;

  const supabase = {
    async rpc() {
      return {
        data: [
          claimedRow({ id: OUTBOX_A, attempts: 5, status: "processing" }),
          claimedRow({
            id: OUTBOX_B,
            attempts: 1,
            status: "processing",
            idempotency_key: "order:runner:b",
          }),
        ],
        error: null,
      };
    },
    from(table: string) {
      return {
        update(patch: Record<string, unknown>) {
          return {
            async eq(column: string, value: unknown) {
              assert.equal(column, "id");
              updateCalls += 1;
              if (updateCalls === 1) {
                throw new Error("terminal update boom");
              }
              updates.push({
                table,
                patch,
                id: String(value),
              });
              return { error: null };
            },
          };
        },
      };
    },
  };

  const summary = await runEmailOutboxBatch(2, {
    supabase: supabase as never,
    env: { RESEND_API_KEY: "", EMAIL_FROM: FROM },
    fetch: async () => {
      throw new Error("dry-run must not fetch");
    },
    now: () => NOW_MS,
  });

  assert.deepEqual(summary, {
    claimed: 2,
    sent: 1,
    retried: 0,
    failed: 1,
    skipped: 0,
  });
  assertCountsOnly(summary);

  const failedA = updates.find((u) => u.id === OUTBOX_A);
  const sentB = updates.find((u) => u.id === OUTBOX_B);
  assert.equal(failedA?.patch.status, "failed");
  assert.equal(failedA?.patch.attempts, 5);
  assert.equal(
    failedA?.patch.run_after,
    new Date(NOW_MS + EMAIL_OUTBOX_RETRY_MS).toISOString(),
  );
  assert.deepEqual(sentB?.patch, { status: "sent", last_error: null });
});

test("runEmailOutboxBatch throws a generic error when claim_email_outbox fails", async () => {
  await assert.rejects(
    () =>
      runEmailOutboxBatch(5, {
        supabase: batchSupabaseStub({
          rpcError: { message: `permission denied ${RECIPIENT}` },
          rpcCalls: [],
          updates: [],
        }) as never,
      }),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, "Failed to claim email outbox rows.");
      assert.equal(error.message.includes(RECIPIENT), false);
      return true;
    },
  );
});

test("runEmailOutboxBatch returns zero counts when claim yields no rows", async () => {
  const summary = await runEmailOutboxBatch(10, {
    supabase: batchSupabaseStub({
      rows: [],
      rpcCalls: [],
      updates: [],
    }) as never,
  });
  assert.deepEqual(summary, {
    claimed: 0,
    sent: 0,
    retried: 0,
    failed: 0,
    skipped: 0,
  });
  assertCountsOnly(summary);
});
