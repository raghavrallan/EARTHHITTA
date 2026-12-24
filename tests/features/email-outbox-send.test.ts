// feature: email-outbox-send
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMAIL_OUTBOX_MAX_ATTEMPTS,
  EMAIL_OUTBOX_RETRY_MS,
  nextEmailOutboxAfterFailure,
  sanitizeEmailOutboxError,
  sendOutboxRow,
  workingEmailOutboxAttempts,
  type EmailOutboxRow,
} from "../../lib/email/outbox.ts";
import type { EmailLogger } from "../../lib/email/provider.ts";

const OUTBOX_ID = "11111111-1111-4111-8111-111111111111";
const ORDER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const RECIPIENT = "secret.buyer@example.com";
const API_KEY = "re_test_live_secret_key_fragment";
const FROM = "orders@earthhitta.example";
const NOW_MS = Date.parse("2026-12-24T12:00:00.000Z");

type UpdateCall = {
  table: string;
  patch: Record<string, unknown>;
  id: string;
};

function outboxUpdateStub(options: {
  updates: UpdateCall[];
  error?: { message: string } | null;
}) {
  return {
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
              return { error: options.error ?? null };
            },
          };
        },
      };
    },
  };
}

function baseRow(overrides: Partial<EmailOutboxRow> = {}): EmailOutboxRow {
  return {
    id: OUTBOX_ID,
    template: "order_confirmation",
    to_email: RECIPIENT,
    order_id: ORDER_ID,
    payload: { fullName: "Asha", orderIdText: "EH-42" },
    status: "queued",
    attempts: 0,
    idempotency_key: "order:abc:confirmation",
    last_error: "previous failure",
    run_after: "2026-12-24T11:00:00.000Z",
    created_at: "2026-12-24T10:00:00.000Z",
    ...overrides,
  };
}

function capturingLogger() {
  const infos: Array<{ message: string; meta?: Record<string, unknown> }> = [];
  const errors: Array<{ message: string; meta?: Record<string, unknown> }> = [];
  const logger: EmailLogger = {
    info: (message, meta) => infos.push({ message, meta }),
    error: (message, meta) => errors.push({ message, meta }),
  };
  return { logger, infos, errors };
}

function assertNoLeak(serialized: string) {
  assert.equal(serialized.includes(RECIPIENT), false);
  assert.equal(serialized.includes(API_KEY), false);
  assert.equal(serialized.includes("Private body"), false);
}

// --- Pure retry / sanitize helpers -------------------------------------------

test("EMAIL_OUTBOX_MAX_ATTEMPTS is 5 and EMAIL_OUTBOX_RETRY_MS is 60 seconds", () => {
  assert.equal(EMAIL_OUTBOX_MAX_ATTEMPTS, 5);
  assert.equal(EMAIL_OUTBOX_RETRY_MS, 60_000);
});

test("workingEmailOutboxAttempts bumps queued rows and keeps processing attempts", () => {
  assert.equal(workingEmailOutboxAttempts({ status: "queued", attempts: 0 }), 1);
  assert.equal(workingEmailOutboxAttempts({ status: "queued", attempts: 3 }), 4);
  assert.equal(workingEmailOutboxAttempts({ status: "processing", attempts: 3 }), 3);
  assert.equal(workingEmailOutboxAttempts({ status: "processing", attempts: 5 }), 5);
});

test("nextEmailOutboxAfterFailure re-queues under 5 attempts with a 60s backoff", () => {
  const failure = nextEmailOutboxAfterFailure(3, "temporary", NOW_MS);
  assert.equal(failure.status, "queued");
  assert.equal(failure.last_error, "temporary");
  assert.equal(failure.run_after, new Date(NOW_MS + 60_000).toISOString());
});

test("nextEmailOutboxAfterFailure marks failed at 5 attempts and still sets run_after", () => {
  const failure = nextEmailOutboxAfterFailure(5, "terminal", NOW_MS);
  assert.equal(failure.status, "failed");
  assert.equal(failure.last_error, "terminal");
  assert.equal(failure.run_after, new Date(NOW_MS + 60_000).toISOString());
});

test("sanitizeEmailOutboxError redacts emails, bearer tokens, and Resend keys", () => {
  const scrubbed = sanitizeEmailOutboxError(
    new Error(
      `Bearer ${API_KEY} failed for ${RECIPIENT} using re_another_secret`,
    ),
  );
  assert.equal(scrubbed.includes(API_KEY), false);
  assert.equal(scrubbed.includes(RECIPIENT), false);
  assert.equal(scrubbed.includes("re_another_secret"), false);
  assert.equal(scrubbed.includes("Bearer [redacted]"), true);
  assert.equal(scrubbed.includes("[redacted]"), true);
  assert.equal(sanitizeEmailOutboxError(""), "Email send failed.");
  assert.equal(sanitizeEmailOutboxError(null), "Email send failed.");
});
// --- sendOutboxRow -----------------------------------------------------------

test("sendOutboxRow skips already-terminal and non-claimable rows without writing", async () => {
  const updates: UpdateCall[] = [];
  const supabase = outboxUpdateStub({ updates });

  assert.deepEqual(
    await sendOutboxRow(baseRow({ status: "sent" }), { supabase: supabase as never }),
    { outcome: "skipped", reason: "already_terminal" },
  );
  assert.deepEqual(
    await sendOutboxRow(baseRow({ status: "failed" }), { supabase: supabase as never }),
    { outcome: "skipped", reason: "already_terminal" },
  );
  assert.deepEqual(
    await sendOutboxRow(baseRow({ status: "bogus" as EmailOutboxRow["status"] }), {
      supabase: supabase as never,
    }),
    { outcome: "skipped", reason: "not_claimable" },
  );
  assert.equal(updates.length, 0);
});

test("dry-run sendOutboxRow marks sent with zero HTTP, clears last_error, and logs template+id only", async () => {
  const updates: UpdateCall[] = [];
  const { logger, infos, errors } = capturingLogger();
  let fetchCalls = 0;

  const result = await sendOutboxRow(baseRow({ status: "queued", attempts: 0 }), {
    supabase: outboxUpdateStub({ updates }) as never,
    env: { RESEND_API_KEY: "", EMAIL_FROM: FROM },
    fetch: async () => {
      fetchCalls += 1;
      throw new Error("fetch must not run in dry-run");
    },
    logger,
    now: () => NOW_MS,
  });

  assert.deepEqual(result, { outcome: "sent", dryRun: true });
  assert.equal(fetchCalls, 0);
  assert.equal(updates.length, 1);
  assert.equal(updates[0]?.table, "email_outbox");
  assert.equal(updates[0]?.id, OUTBOX_ID);
  assert.deepEqual(updates[0]?.patch, {
    status: "sent",
    last_error: null,
  });
  assert.equal(errors.length, 0);
  assert.equal(infos.length, 1);
  assert.equal(infos[0]?.message, "email dry-run");
  assert.deepEqual(infos[0]?.meta, {
    template: "order_confirmation",
    outboxId: OUTBOX_ID,
  });
  assertNoLeak(JSON.stringify({ infos, updates }));
});

test("EMAIL_DRY_RUN=true dry-run on a processing row also marks sent without HTTP", async () => {
  const updates: UpdateCall[] = [];
  let fetchCalls = 0;

  const result = await sendOutboxRow(
    baseRow({ status: "processing", attempts: 2 }),
    {
      supabase: outboxUpdateStub({ updates }) as never,
      env: {
        RESEND_API_KEY: API_KEY,
        EMAIL_FROM: FROM,
        EMAIL_DRY_RUN: "true",
      },
      fetch: async () => {
        fetchCalls += 1;
        throw new Error("must not fetch");
      },
      logger: capturingLogger().logger,
    },
  );

  assert.deepEqual(result, { outcome: "sent", dryRun: true });
  assert.equal(fetchCalls, 0);
  assert.equal(updates[0]?.patch.status, "sent");
  assert.equal(updates[0]?.patch.last_error, null);
});

test("live success marks sent and clears last_error after one Resend call", async () => {
  const updates: UpdateCall[] = [];
  const calls: Array<{ url: string; init: RequestInit }> = [];

  const result = await sendOutboxRow(baseRow({ status: "queued" }), {
    supabase: outboxUpdateStub({ updates }) as never,
    env: {
      RESEND_API_KEY: API_KEY,
      EMAIL_FROM: FROM,
      EMAIL_DRY_RUN: "false",
    },
    fetch: async (url, init) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(JSON.stringify({ id: "msg_ok" }), { status: 200 });
    },
    now: () => NOW_MS,
  });

  assert.deepEqual(result, { outcome: "sent", dryRun: false });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.url, "https://api.resend.com/emails");
  const headers = new Headers(calls[0]?.init.headers);
  assert.equal(headers.get("Authorization"), `Bearer ${API_KEY}`);
  assert.equal(headers.get("Idempotency-Key"), "order:abc:confirmation");
  const body = JSON.parse(String(calls[0]?.init.body));
  assert.deepEqual(body.to, [RECIPIENT]);
  assert.equal(typeof body.subject, "string");
  assert.equal(typeof body.html, "string");
  assert.equal(typeof body.text, "string");
  assert.deepEqual(updates[0]?.patch, { status: "sent", last_error: null });
});

test("live failure under the attempt cap re-queues with sanitized last_error and 60s backoff", async () => {
  const updates: UpdateCall[] = [];

  const result = await sendOutboxRow(
    baseRow({ status: "queued", attempts: 1 }),
    {
      supabase: outboxUpdateStub({ updates }) as never,
      env: {
        RESEND_API_KEY: API_KEY,
        EMAIL_FROM: FROM,
        EMAIL_DRY_RUN: "false",
      },
      fetch: async () =>
        new Response(
          JSON.stringify({
            error: `fail ${RECIPIENT} key=${API_KEY} Private body`,
          }),
          { status: 500 },
        ),
      now: () => NOW_MS,
    },
  );

  assert.equal(result.outcome, "failed");
  if (result.outcome === "failed") {
    assert.equal(result.dryRun, false);
    assert.equal(result.status, "queued");
    assert.equal(result.lastError, "Email provider returned HTTP 500.");
    assertNoLeak(result.lastError);
  }

  assert.equal(updates.length, 1);
  assert.deepEqual(updates[0]?.patch, {
    status: "queued",
    last_error: "Email provider returned HTTP 500.",
    run_after: new Date(NOW_MS + 60_000).toISOString(),
    attempts: 2,
  });
  assertNoLeak(JSON.stringify(updates));
});

test("fifth live failure marks the row failed with sanitized last_error", async () => {
  const updates: UpdateCall[] = [];

  const result = await sendOutboxRow(
    baseRow({ status: "processing", attempts: 5 }),
    {
      supabase: outboxUpdateStub({ updates }) as never,
      env: {
        RESEND_API_KEY: API_KEY,
        EMAIL_FROM: FROM,
        EMAIL_DRY_RUN: "false",
      },
      fetch: async () => {
        throw new Error(`network boom for ${RECIPIENT} Bearer ${API_KEY}`);
      },
      now: () => NOW_MS,
    },
  );

  assert.equal(result.outcome, "failed");
  if (result.outcome === "failed") {
    assert.equal(result.status, "failed");
    assert.equal(result.lastError.includes(RECIPIENT), false);
    assert.equal(result.lastError.includes(API_KEY), false);
    assert.equal(result.lastError.includes("Bearer [redacted]"), true);
  }

  assert.equal(updates[0]?.patch.status, "failed");
  assert.equal(updates[0]?.patch.attempts, 5);
  assert.equal(
    updates[0]?.patch.run_after,
    new Date(NOW_MS + 60_000).toISOString(),
  );
});

test("unsupported EMAIL_PROVIDER fails closed with zero HTTP and sanitized last_error", async () => {
  const updates: UpdateCall[] = [];
  let fetchCalls = 0;

  const result = await sendOutboxRow(baseRow({ status: "queued", attempts: 0 }), {
    supabase: outboxUpdateStub({ updates }) as never,
    env: {
      EMAIL_PROVIDER: "sendgrid",
      RESEND_API_KEY: API_KEY,
      EMAIL_FROM: FROM,
      EMAIL_DRY_RUN: "false",
    },
    fetch: async () => {
      fetchCalls += 1;
      throw new Error("fetch must not run for unsupported provider");
    },
    now: () => NOW_MS,
  });

  assert.equal(result.outcome, "failed");
  if (result.outcome === "failed") {
    assert.equal(result.dryRun, false);
    assert.equal(result.status, "queued");
    assert.equal(result.lastError, "Unsupported email provider.");
  }
  assert.equal(fetchCalls, 0);
  assert.deepEqual(updates[0]?.patch, {
    status: "queued",
    last_error: "Unsupported email provider.",
    run_after: new Date(NOW_MS + 60_000).toISOString(),
    attempts: 1,
  });
});

test("unknown template failure uses sanitized last_error and the retry contract", async () => {
  const updates: UpdateCall[] = [];

  const result = await sendOutboxRow(
    baseRow({
      template: "not_a_template",
      status: "queued",
      attempts: 4,
      payload: { token: API_KEY, note: "Private body" },
    }),
    {
      supabase: outboxUpdateStub({ updates }) as never,
      env: { RESEND_API_KEY: "", EMAIL_FROM: FROM },
      fetch: async () => {
        throw new Error("must not fetch for unknown template");
      },
      now: () => NOW_MS,
    },
  );

  assert.equal(result.outcome, "failed");
  if (result.outcome === "failed") {
    assert.equal(result.status, "failed");
    assert.equal(result.lastError, "Unknown email template.");
    assertNoLeak(result.lastError);
  }

  assert.deepEqual(updates[0]?.patch, {
    status: "failed",
    last_error: "Unknown email template.",
    run_after: new Date(NOW_MS + 60_000).toISOString(),
    attempts: 5,
  });
});
