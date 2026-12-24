// feature: ops-diagnostics-strip
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";

type FeatureTestState = {
  profile?: { id: string; role: string };
  supabase?: unknown;
  serviceClient?: unknown;
  calls?: string[];
  runOpsJobsResult?: { claimed: number; done: number; retried: number };
  runOpsJobsError?: string;
  enqueueShipmentError?: string;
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

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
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

const PG_SENTINEL = "pg-internal-sentinel-ops-diagnostics";
const WEBHOOK_SECRET = "test-webhook-secret-fake";
const JOBS_SECRET = "test-jobs-secret-fake";
const CRON_SECRET = "test-cron-secret-fake";
const RAZORPAY_ORDER = "order_test_fake_ops";

const envKeys = [
  "JOBS_SECRET",
  "CRON_SECRET",
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "RAZORPAY_WEBHOOK_SECRET",
] as const;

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

function assertNoDbLeak(bodyText: string, parsed: unknown) {
  assert.equal(bodyText.includes(PG_SENTINEL), false, `DB sentinel leaked in body: ${bodyText}`);
  assert.equal(bodyText.includes('"details"'), false, `details key present in body: ${bodyText}`);
  assert.ok(parsed && typeof parsed === "object" && !Array.isArray(parsed), "body must be a plain object");
  const keys = Object.keys(parsed as object);
  assert.deepEqual(keys, ["error"], `expected only { error }, got keys ${keys.join(",")}`);
  assert.equal(typeof (parsed as { error?: unknown }).error, "string");
  assert.equal(String((parsed as { error: string }).error).includes(PG_SENTINEL), false);
}

function chainableOrders(result: { data: unknown; error: { message: string } | null }, thenable = false) {
  const api: Record<string, unknown> = {
    select() {
      return api;
    },
    update() {
      return api;
    },
    eq() {
      return api;
    },
    neq() {
      return api;
    },
    maybeSingle: async () => result,
  };
  if (thenable) {
    api.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject);
  }
  return api;
}

function signWebhook(raw: string) {
  return createHmac("sha256", WEBHOOK_SECRET).update(raw).digest("hex");
}

function webhookRequest(raw: string) {
  return new Request("http://localhost/api/razorpay/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-razorpay-signature": signWebhook(raw),
    },
    body: raw,
  });
}

snapshotEnv();
afterEach(restoreEnv);

let opsJobsGet: typeof import("../../app/api/ops/jobs/route.ts").GET;
let opsJobsPost: typeof import("../../app/api/ops/jobs/route.ts").POST;
let webhookPost: typeof import("../../app/api/razorpay/webhook/route.ts").POST;

before(async () => {
  await enableStubs();
  ({ GET: opsJobsGet, POST: opsJobsPost } = await import("../../app/api/ops/jobs/route.ts"));
  ({ POST: webhookPost } = await import("../../app/api/razorpay/webhook/route.ts"));
  await disableStubs();
});

// --- Operations diagnostics strip (source) ------------------------------------

test("operations page uses connection + requireAdmin and renders the read-only ops diagnostics strip", () => {
  const source = readRepo("app/admin/operations/page.tsx");

  assert.match(source, /await connection\(\)/);
  assert.match(source, /await requireAdmin\(\)/);
  assert.ok(
    source.indexOf("await connection()") < source.indexOf("await requireAdmin()"),
    "connection() must run before requireAdmin()",
  );

  assert.match(source, /aria-label="Ops diagnostics"/);
  assert.match(source, /Ops diagnostics/);
  assert.match(source, /Read-only job queue health/);
  assert.match(source, /no secrets, env values, or stack traces/);

  assert.match(source, /label="Failed \(open\)"/);
  assert.match(source, /failed in the last 24 hours/);
  assert.match(source, /label="Queued"/);
  assert.match(source, /label="Running"/);
  assert.match(source, /label="Latest failure"/);
  assert.match(source, /label="Latest run"/);
  assert.match(source, /From last claim lock/);
  assert.match(source, /formatJobTimestamp\(latestFailureAt\)/);
  assert.match(source, /formatJobTimestamp\(latestRunAt\)/);

  assert.match(source, /\.eq\("status", "failed"\)/);
  assert.match(source, /\.eq\("status", "queued"\)/);
  assert.match(source, /\.eq\("status", "running"\)/);
  assert.match(source, /order\("locked_at", \{ ascending: false, nullsFirst: false \}\)/);
  assert.match(source, /latestFailureResult\.data\?\.locked_at \?\? latestFailureResult\.data\?\.created_at/);
  assert.match(source, /latestRunResult\.data\?\.locked_at/);
});

test("operations page throws a generic desk error on query failure and never exposes secrets in UI", () => {
  const source = readRepo("app/admin/operations/page.tsx");

  assert.match(source, /console\.error\("\[admin\/operations]", error\.message\)/);
  assert.match(source, /throw new Error\("The delivery desk could not load\."\)/);

  // JSX after the generic throw — not the outer Suspense wrapper return.
  const throwAt = source.indexOf('throw new Error("The delivery desk could not load.")');
  assert.ok(throwAt >= 0);
  const jsxReturn = source.slice(source.indexOf("return (", throwAt));
  assert.equal(jsxReturn.includes("error.message"), false);
  assert.equal(jsxReturn.includes("error.stack"), false);
  assert.equal(/process\.env/.test(jsxReturn), false);
  assert.equal(/JOBS_SECRET|CRON_SECRET|SUPABASE_SERVICE_ROLE_KEY/.test(jsxReturn), false);
  assert.equal(jsxReturn.includes(PG_SENTINEL), false);
  assert.equal(/\n\s+at\s+\S+/.test(jsxReturn), false);
  // Thrown message must stay generic — never rethrow raw supabase text.
  assert.equal(/throw new Error\(error\.message\)/.test(source), false);
  assert.equal(/throw error\b/.test(source), false);
});

// --- /api/ops/jobs bearer + generic 5xx --------------------------------------

test("/api/ops/jobs GET and POST return 401 when Authorization is missing or wrong", async () => {
  process.env.JOBS_SECRET = JOBS_SECRET;
  process.env.CRON_SECRET = CRON_SECRET;

  for (const handler of [opsJobsGet, opsJobsPost]) {
    const missing = await handler(new Request("http://localhost/api/ops/jobs", { method: "GET" }));
    assert.equal(missing.status, 401);
    assert.deepEqual(await missing.json(), { error: "Unauthorized" });

    const wrong = await handler(
      new Request("http://localhost/api/ops/jobs", {
        headers: { authorization: "Bearer wrong-token-not-matching" },
      }),
    );
    assert.equal(wrong.status, 401);
    assert.deepEqual(await wrong.json(), { error: "Unauthorized" });
  }
});

test("/api/ops/jobs GET and POST return generic 500 when runOpsJobs throws", async () => {
  process.env.JOBS_SECRET = JOBS_SECRET;
  delete process.env.CRON_SECRET;

  featureGlobal().__featureTest = {
    calls: [],
    runOpsJobsError: PG_SENTINEL,
  };

  await enableStubs();
  try {
    for (const handler of [opsJobsGet, opsJobsPost]) {
      const response = await handler(
        new Request("http://localhost/api/ops/jobs", {
          method: "POST",
          headers: { authorization: `Bearer ${JOBS_SECRET}` },
        }),
      );
      assert.equal(response.status, 500);
      const bodyText = await response.text();
      const parsed = JSON.parse(bodyText) as unknown;
      assertNoDbLeak(bodyText, parsed);
      assert.deepEqual(parsed, { error: "Failed to process ops jobs" });
      assert.equal(bodyText.includes("stack"), false);
      assert.equal(/JOBS_SECRET|CRON_SECRET/.test(bodyText), false);
    }
  } finally {
    await disableStubs();
  }

  assert.ok((featureGlobal().__featureTest?.calls ?? []).some((c) => c.startsWith("runOpsJobs:")));
});

test("ops/jobs route source keeps bearer 401 and exact generic 5xx JSON", () => {
  const source = readRepo("app/api/ops/jobs/route.ts");
  assert.match(source, /return NextResponse\.json\(\{ error: "Unauthorized" \}, \{ status: 401 \}\)/);
  assert.match(
    source,
    /return NextResponse\.json\(\{ error: "Failed to process ops jobs" \}, \{ status: 500 \}\)/,
  );
  assert.match(source, /console\.error\("\[ops\/jobs]"/);
  assert.equal(/error\.stack/.test(source), false);
});

// --- Razorpay webhook 5xx stay plain { error } --------------------------------

test("razorpay webhook 5xx responses return plain generic { error } without Postgres text", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;

  featureGlobal().__featureTest = {
    calls: [],
    serviceClient: {
      from(table: string) {
        assert.equal(table, "orders");
        return chainableOrders({ data: null, error: { message: PG_SENTINEL } });
      },
    },
  };

  await enableStubs();
  try {
    const raw = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_test_fake_ops_1",
            order_id: RAZORPAY_ORDER,
            amount: 19900,
            currency: "INR",
          },
        },
      },
    });
    const response = await webhookPost(webhookRequest(raw));
    assert.equal(response.status, 500);
    const bodyText = await response.text();
    const parsed = JSON.parse(bodyText) as unknown;
    assertNoDbLeak(bodyText, parsed);
    assert.equal((parsed as { error: string }).error, "Database error");
    assert.equal(bodyText.includes("error.message"), false);
  } finally {
    await disableStubs();
  }
});
