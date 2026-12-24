// feature: email-outbox-cron-auth
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import { isEmailOutboxCronAuthorized } from "../../lib/email/outbox.ts";

type FeatureTestState = {
  calls?: string[];
  runEmailOutboxBatchResult?: {
    claimed: number;
    sent: number;
    retried: number;
    failed: number;
    skipped: number;
  };
  runEmailOutboxBatchError?: string;
};

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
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

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

const CRON_SECRET = "test-cron-secret-fake-email-outbox";
const RECIPIENT = "secret.buyer@example.com";
const API_KEY = "re_test_live_secret_key_fragment";
const PG_SENTINEL = "pg-internal-sentinel-email-outbox";

const envKeys = ["CRON_SECRET"] as const;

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

function assertNoSecretLeak(text: string) {
  assert.equal(text.includes(CRON_SECRET), false, "CRON_SECRET leaked");
  assert.equal(text.includes(RECIPIENT), false, "recipient leaked");
  assert.equal(text.includes(API_KEY), false, "API key leaked");
  assert.equal(text.includes(PG_SENTINEL), false, "DB sentinel leaked");
}

snapshotEnv();
afterEach(restoreEnv);

let opsEmailGet: typeof import("../../app/api/ops/email/route.ts").GET;
let opsEmailPost: typeof import("../../app/api/ops/email/route.ts").POST;

before(async () => {
  // Route imports `@/lib/email/outbox` → stub; pure helper tests use relative outbox.ts.
  await enableStubs();
  ({ GET: opsEmailGet, POST: opsEmailPost } = await import("../../app/api/ops/email/route.ts"));
  await disableStubs();
});

// --- isEmailOutboxCronAuthorized (real helper via relative import) -----------

test("isEmailOutboxCronAuthorized accepts only Bearer CRON_SECRET", () => {
  assert.equal(
    isEmailOutboxCronAuthorized(`Bearer ${CRON_SECRET}`, CRON_SECRET),
    true,
  );
});

test("isEmailOutboxCronAuthorized rejects missing, blank, wrong, and malformed headers", () => {
  assert.equal(isEmailOutboxCronAuthorized(null, CRON_SECRET), false);
  assert.equal(isEmailOutboxCronAuthorized("", CRON_SECRET), false);
  assert.equal(isEmailOutboxCronAuthorized("Bearer", CRON_SECRET), false);
  assert.equal(isEmailOutboxCronAuthorized("Bearer ", CRON_SECRET), false);
  assert.equal(isEmailOutboxCronAuthorized(`bearer ${CRON_SECRET}`, CRON_SECRET), false);
  assert.equal(isEmailOutboxCronAuthorized(`Bearer wrong-token`, CRON_SECRET), false);
  assert.equal(isEmailOutboxCronAuthorized(CRON_SECRET, CRON_SECRET), false);
  assert.equal(
    isEmailOutboxCronAuthorized(`Basic ${CRON_SECRET}`, CRON_SECRET),
    false,
  );
  assert.equal(
    isEmailOutboxCronAuthorized(`Bearer ${CRON_SECRET} `, CRON_SECRET),
    false,
  );
});

test("isEmailOutboxCronAuthorized rejects missing or blank CRON_SECRET", () => {
  assert.equal(isEmailOutboxCronAuthorized(`Bearer ${CRON_SECRET}`, undefined), false);
  assert.equal(isEmailOutboxCronAuthorized(`Bearer ${CRON_SECRET}`, ""), false);
  assert.equal(isEmailOutboxCronAuthorized(null, undefined), false);
});

test("isEmailOutboxCronAuthorized does not throw on length-mismatched secrets", () => {
  assert.equal(
    isEmailOutboxCronAuthorized("Bearer short", "a-much-longer-cron-secret-value"),
    false,
  );
  assert.equal(
    isEmailOutboxCronAuthorized(`Bearer ${CRON_SECRET}-extra`, CRON_SECRET),
    false,
  );
});

// --- /api/ops/email route (stubbed runEmailOutboxBatch) ----------------------

test("/api/ops/email GET and POST return 401 Unauthorized for missing or wrong bearer", async () => {
  process.env.CRON_SECRET = CRON_SECRET;

  for (const handler of [opsEmailGet, opsEmailPost]) {
    const missing = await handler(new Request("http://localhost/api/ops/email"));
    assert.equal(missing.status, 401);
    const missingBody = await missing.json();
    assert.deepEqual(missingBody, { error: "Unauthorized" });
    assertNoSecretLeak(JSON.stringify(missingBody));

    const wrong = await handler(
      new Request("http://localhost/api/ops/email", {
        headers: { authorization: "Bearer wrong-token-not-matching" },
      }),
    );
    assert.equal(wrong.status, 401);
    assert.deepEqual(await wrong.json(), { error: "Unauthorized" });

    const malformed = await handler(
      new Request("http://localhost/api/ops/email", {
        headers: { authorization: `Token ${CRON_SECRET}` },
      }),
    );
    assert.equal(malformed.status, 401);
    assert.deepEqual(await malformed.json(), { error: "Unauthorized" });
  }
});

test("/api/ops/email GET and POST return 401 when CRON_SECRET is missing", async () => {
  delete process.env.CRON_SECRET;

  for (const handler of [opsEmailGet, opsEmailPost]) {
    const withBearer = await handler(
      new Request("http://localhost/api/ops/email", {
        headers: { authorization: `Bearer ${CRON_SECRET}` },
      }),
    );
    assert.equal(withBearer.status, 401);
    const body = await withBearer.json();
    assert.deepEqual(body, { error: "Unauthorized" });
    assertNoSecretLeak(JSON.stringify(body));

    const without = await handler(new Request("http://localhost/api/ops/email"));
    assert.equal(without.status, 401);
    assert.deepEqual(await without.json(), { error: "Unauthorized" });
  }
});

test("/api/ops/email GET and POST return counts-only JSON when authorized", async () => {
  process.env.CRON_SECRET = CRON_SECRET;

  featureGlobal().__featureTest = {
    calls: [],
    runEmailOutboxBatchResult: {
      claimed: 1,
      sent: 1,
      retried: 0,
      failed: 0,
      skipped: 0,
    },
  };

  await enableStubs();
  try {
    for (const handler of [opsEmailGet, opsEmailPost]) {
      const response = await handler(
        new Request("http://localhost/api/ops/email", {
          method: "POST",
          headers: { authorization: `Bearer ${CRON_SECRET}` },
        }),
      );
      assert.equal(response.status, 200);
      const bodyText = await response.text();
      const parsed = JSON.parse(bodyText) as Record<string, unknown>;
      assert.deepEqual(Object.keys(parsed).sort(), [
        "claimed",
        "failed",
        "retried",
        "sent",
        "skipped",
      ]);
      assert.deepEqual(parsed, {
        claimed: 1,
        sent: 1,
        retried: 0,
        failed: 0,
        skipped: 0,
      });
      assertNoSecretLeak(bodyText);
      assert.equal(bodyText.includes("to_email"), false);
      assert.equal(bodyText.includes("payload"), false);
      assert.equal(bodyText.includes(RECIPIENT), false);
      assert.equal(bodyText.includes(API_KEY), false);
    }
  } finally {
    await disableStubs();
  }

  assert.ok(
    (featureGlobal().__featureTest?.calls ?? []).some((c) =>
      c.startsWith("runEmailOutboxBatch:"),
    ),
  );
});

test("/api/ops/email GET and POST return generic 500 when the batch throws", async () => {
  process.env.CRON_SECRET = CRON_SECRET;

  featureGlobal().__featureTest = {
    calls: [],
    runEmailOutboxBatchError: `claim boom ${PG_SENTINEL} for ${RECIPIENT} key=${API_KEY}`,
  };

  await enableStubs();
  try {
    for (const handler of [opsEmailGet, opsEmailPost]) {
      const response = await handler(
        new Request("http://localhost/api/ops/email", {
          method: "POST",
          headers: { authorization: `Bearer ${CRON_SECRET}` },
        }),
      );
      assert.equal(response.status, 500);
      const bodyText = await response.text();
      const parsed = JSON.parse(bodyText) as unknown;
      assert.deepEqual(parsed, { error: "Failed to process email outbox" });
      assertNoSecretLeak(bodyText);
      assert.equal(bodyText.includes("stack"), false);
      assert.equal(bodyText.includes("details"), false);
    }
  } finally {
    await disableStubs();
  }
});

test("ops/email route source keeps bearer 401 and exact generic 5xx JSON", () => {
  const source = readRepo("app/api/ops/email/route.ts");
  assert.match(source, /isEmailOutboxCronAuthorized/);
  assert.match(source, /return NextResponse\.json\(\{ error: "Unauthorized" \}, \{ status: 401 \}\)/);
  assert.match(
    source,
    /return NextResponse\.json\(\{ error: "Failed to process email outbox" \}, \{ status: 500 \}\)/,
  );
  assert.match(source, /console\.error\("\[ops\/email]"/);
  assert.equal(/error\.stack/.test(source), false);
  assert.equal(source.includes(CRON_SECRET), false);
});
