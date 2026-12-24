// feature: email-provider-resend
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isEmailDryRun,
  parseEmailProviderConfig,
  sanitizeProviderError,
  sendEmail,
  type EmailLogger,
  type SendEmailInput,
} from "../../lib/email/provider.ts";

const RECIPIENT = "secret.buyer@example.com";
const API_KEY = "re_test_live_secret_key_fragment";
const FROM = "orders@earthhitta.example";
const HTML_BODY = "<p>Private order body with <script>alert(1)</script></p>";
const TEXT_BODY = "Private order body";
const SUBJECT = "Your order EH-42 is confirmed";

function baseInput(overrides: Partial<SendEmailInput> = {}): SendEmailInput {
  return {
    to: RECIPIENT,
    subject: SUBJECT,
    html: HTML_BODY,
    text: TEXT_BODY,
    idempotencyKey: "order:abc:confirmation",
    ...overrides,
  };
}

function capturingLogger() {
  const infos: Array<{ message: string; meta?: Record<string, unknown> }> = [];
  const errors: Array<{ message: string; meta?: Record<string, unknown> }> = [];
  const logger: EmailLogger = {
    info: (message, meta) => {
      infos.push({ message, meta });
    },
    error: (message, meta) => {
      errors.push({ message, meta });
    },
  };
  return { logger, infos, errors };
}

function assertNoLeak(serialized: string) {
  assert.equal(serialized.includes(RECIPIENT), false);
  assert.equal(serialized.includes(API_KEY), false);
  assert.equal(serialized.includes("Private order body"), false);
  assert.equal(serialized.includes("<script>"), false);
  assert.equal(serialized.includes(HTML_BODY), false);
  assert.equal(serialized.includes(TEXT_BODY), false);
}

// --- Dry-run detection -------------------------------------------------------

test("isEmailDryRun is true when RESEND_API_KEY is missing or blank", () => {
  assert.equal(isEmailDryRun({}), true);
  assert.equal(isEmailDryRun({ RESEND_API_KEY: "" }), true);
  assert.equal(isEmailDryRun({ RESEND_API_KEY: "   " }), true);
  assert.equal(isEmailDryRun({ RESEND_API_KEY: API_KEY }), false);
});

test("isEmailDryRun is true when EMAIL_DRY_RUN is true even with an API key", () => {
  assert.equal(
    isEmailDryRun({ RESEND_API_KEY: API_KEY, EMAIL_DRY_RUN: "true" }),
    true,
  );
});

test("preview defaults to dry-run unless EMAIL_DRY_RUN is explicitly false", () => {
  assert.equal(
    isEmailDryRun({
      RESEND_API_KEY: API_KEY,
      VERCEL_ENV: "preview",
    }),
    true,
  );
  assert.equal(
    isEmailDryRun({
      RESEND_API_KEY: API_KEY,
      VERCEL_ENV: "preview",
      EMAIL_DRY_RUN: "false",
    }),
    false,
  );
  assert.equal(
    isEmailDryRun({
      RESEND_API_KEY: API_KEY,
      VERCEL_ENV: "production",
      EMAIL_DRY_RUN: "false",
    }),
    false,
  );
});

test("parseEmailProviderConfig defaults provider to resend and mirrors dry-run", () => {
  const dry = parseEmailProviderConfig({ EMAIL_FROM: FROM });
  assert.equal(dry.provider, "resend");
  assert.equal(dry.supported, true);
  assert.equal(dry.apiKey, null);
  assert.equal(dry.from, FROM);
  assert.equal(dry.dryRun, true);

  const live = parseEmailProviderConfig({
    EMAIL_PROVIDER: "Resend",
    RESEND_API_KEY: `  ${API_KEY}  `,
    EMAIL_FROM: `  ${FROM}  `,
    EMAIL_DRY_RUN: "false",
  });
  assert.equal(live.provider, "resend");
  assert.equal(live.supported, true);
  assert.equal(live.apiKey, API_KEY);
  assert.equal(live.from, FROM);
  assert.equal(live.dryRun, false);
});

test("unknown EMAIL_PROVIDER fails closed with Unsupported email provider and zero HTTP", async () => {
  const unsupported = parseEmailProviderConfig({
    EMAIL_PROVIDER: "sendgrid",
    RESEND_API_KEY: API_KEY,
    EMAIL_FROM: FROM,
    EMAIL_DRY_RUN: "false",
  });
  assert.equal(unsupported.provider, "resend");
  assert.equal(unsupported.supported, false);

  let fetchCalls = 0;
  const result = await sendEmail(baseInput(), {
    env: {
      EMAIL_PROVIDER: "postmark",
      RESEND_API_KEY: API_KEY,
      EMAIL_FROM: FROM,
      EMAIL_DRY_RUN: "false",
    },
    fetch: async () => {
      fetchCalls += 1;
      throw new Error("fetch must not run for unsupported provider");
    },
  });

  assert.deepEqual(result, {
    ok: false,
    dryRun: false,
    error: "Unsupported email provider.",
  });
  assert.equal(fetchCalls, 0);

  // Fail-closed runs before dry-run, so blank keys still reject unknown providers.
  const dryBlocked = await sendEmail(baseInput(), {
    env: {
      EMAIL_PROVIDER: "mailgun",
      RESEND_API_KEY: "",
      EMAIL_FROM: FROM,
    },
    fetch: async () => {
      fetchCalls += 1;
      throw new Error("fetch must not run");
    },
  });
  assert.deepEqual(dryBlocked, {
    ok: false,
    dryRun: false,
    error: "Unsupported email provider.",
  });
  assert.equal(fetchCalls, 0);
});
// --- Dry-run send path -------------------------------------------------------

test("sendEmail dry-run performs zero HTTP and logs only template plus outbox id", async () => {
  let fetchCalls = 0;
  const { logger, infos, errors } = capturingLogger();
  const outboxId = "11111111-1111-4111-8111-111111111111";

  const result = await sendEmail(baseInput(), {
    env: { RESEND_API_KEY: "", EMAIL_FROM: FROM },
    fetch: async () => {
      fetchCalls += 1;
      throw new Error("fetch must not run in dry-run");
    },
    logger,
    outboxId,
    template: "order_confirmation",
  });

  assert.deepEqual(result, { ok: true, dryRun: true, providerMessageId: null });
  assert.equal(fetchCalls, 0);
  assert.equal(errors.length, 0);
  assert.equal(infos.length, 1);
  assert.equal(infos[0]?.message, "email dry-run");
  assert.deepEqual(infos[0]?.meta, {
    template: "order_confirmation",
    outboxId,
  });
  assertNoLeak(JSON.stringify(infos));
});

test("EMAIL_DRY_RUN=true and preview dry-run skip HTTP even when an API key is set", async () => {
  let fetchCalls = 0;
  const fakeFetch: typeof fetch = async () => {
    fetchCalls += 1;
    throw new Error("fetch must not run");
  };

  const forced = await sendEmail(baseInput(), {
    env: {
      RESEND_API_KEY: API_KEY,
      EMAIL_FROM: FROM,
      EMAIL_DRY_RUN: "true",
    },
    fetch: fakeFetch,
    logger: capturingLogger().logger,
  });
  assert.equal(forced.ok, true);
  if (forced.ok) assert.equal(forced.dryRun, true);

  const preview = await sendEmail(baseInput(), {
    env: {
      RESEND_API_KEY: API_KEY,
      EMAIL_FROM: FROM,
      VERCEL_ENV: "preview",
    },
    fetch: fakeFetch,
    logger: capturingLogger().logger,
  });
  assert.equal(preview.ok, true);
  if (preview.ok) assert.equal(preview.dryRun, true);

  assert.equal(fetchCalls, 0);
});

// --- Live send path ----------------------------------------------------------

test("live send posts to Resend with Bearer auth, Idempotency-Key, and JSON body", async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];

  const result = await sendEmail(baseInput(), {
    env: {
      RESEND_API_KEY: API_KEY,
      EMAIL_FROM: FROM,
      EMAIL_DRY_RUN: "false",
    },
    fetch: async (url, init) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(JSON.stringify({ id: "msg_abc123" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  });

  assert.deepEqual(result, {
    ok: true,
    dryRun: false,
    providerMessageId: "msg_abc123",
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.url, "https://api.resend.com/emails");
  assert.equal(calls[0]?.init.method, "POST");

  const headers = new Headers(calls[0]?.init.headers);
  assert.equal(headers.get("Authorization"), `Bearer ${API_KEY}`);
  assert.equal(headers.get("Content-Type"), "application/json");
  assert.equal(headers.get("Idempotency-Key"), "order:abc:confirmation");

  const body = JSON.parse(String(calls[0]?.init.body));
  assert.deepEqual(body, {
    from: FROM,
    to: [RECIPIENT],
    subject: SUBJECT,
    html: HTML_BODY,
    text: TEXT_BODY,
  });
});

test("live send returns sanitized HTTP error on non-2xx without leaking secrets or PII", async () => {
  const result = await sendEmail(baseInput(), {
    env: {
      RESEND_API_KEY: API_KEY,
      EMAIL_FROM: FROM,
      EMAIL_DRY_RUN: "false",
    },
    fetch: async () =>
      new Response(
        JSON.stringify({
          message: `rejected ${RECIPIENT} with key ${API_KEY}`,
          body: HTML_BODY,
        }),
        { status: 422 },
      ),
  });

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.dryRun, false);
    assert.equal(result.error, "Email provider returned HTTP 422.");
    assertNoLeak(result.error);
  }
});

test("live send returns sanitized network errors and redacts bearer tokens, keys, and emails", async () => {
  const result = await sendEmail(baseInput(), {
    env: {
      RESEND_API_KEY: API_KEY,
      EMAIL_FROM: FROM,
      EMAIL_DRY_RUN: "false",
    },
    fetch: async () => {
      throw new Error(
        `fetch failed Authorization Bearer ${API_KEY} for ${RECIPIENT}`,
      );
    },
  });

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.error.includes("Bearer [redacted]"), true);
    assert.equal(result.error.includes("[redacted]"), true);
    assertNoLeak(result.error);
    assert.equal(result.error.includes(API_KEY), false);
    assert.equal(result.error.includes(RECIPIENT), false);
  }
});

test("live send without EMAIL_FROM fails with a generic config error and zero HTTP", async () => {
  let fetchCalls = 0;
  const result = await sendEmail(baseInput(), {
    env: {
      RESEND_API_KEY: API_KEY,
      EMAIL_DRY_RUN: "false",
    },
    fetch: async () => {
      fetchCalls += 1;
      throw new Error("must not fetch");
    },
  });

  assert.deepEqual(result, {
    ok: false,
    dryRun: false,
    error: "Email from address is not configured.",
  });
  assert.equal(fetchCalls, 0);
});

test("sanitizeProviderError never keeps emails, Resend keys, or bearer tokens", () => {
  assert.equal(
    sanitizeProviderError(undefined, 500),
    "Email provider returned HTTP 500.",
  );
  const scrubbed = sanitizeProviderError(
    new Error(`Bearer ${API_KEY} mailed ${RECIPIENT} using re_another_secret`),
  );
  assert.equal(scrubbed.includes(API_KEY), false);
  assert.equal(scrubbed.includes(RECIPIENT), false);
  assert.equal(scrubbed.includes("re_another_secret"), false);
  assert.equal(scrubbed.includes("Bearer [redacted]"), true);
  assert.equal(sanitizeProviderError("plain"), "Email provider request failed.");
});
