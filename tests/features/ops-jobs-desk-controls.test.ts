// feature: ops-jobs-desk-controls
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import { parseAdminOrderId } from "../../app/admin/orders/detail.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestState = {
  profile?: { id: string; role: string };
  serviceClient?: unknown;
  calls?: string[];
  retryFailedOpsJobResult?: { outcome: string };
  retryFailedOpsJobError?: string;
  runOpsJobsResult?: { claimed: number; done: number; retried: number };
  runOpsJobsError?: string;
};

type FeatureTestBag = {
  __featureTest?: FeatureTestState;
  __featureStubControl?: FeatureStubControl;
};

function featureBag(): FeatureTestBag {
  return globalThis as FeatureTestBag;
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

async function enableStubs() {
  const control = featureBag().__featureStubControl;
  assert.ok(control, "feature stub control missing; load tests/loaders/register.mjs");
  await control.enable();
}

async function disableStubs() {
  const control = featureBag().__featureStubControl;
  if (control) {
    await control.disable();
  }
}

const JOB_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const ORDER_ID = "11111111-1111-4111-8111-111111111111";
const ADMIN_ID = "22222222-2222-4222-8222-222222222222";
const CUSTOMER_ID = "33333333-3333-4333-8333-333333333333";

/** Mirrors app/admin/operations/page.tsx jobOrderId. */
function jobOrderId(payload: { orderId?: string } | null): string | null {
  const orderId = payload?.orderId;
  if (typeof orderId !== "string") {
    return null;
  }
  return parseAdminOrderId(orderId);
}

const envKeys = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "CRON_SECRET",
  "JOBS_SECRET",
  "SHIPROCKET_EMAIL",
  "SHIPROCKET_PASSWORD",
  "SHIPROCKET_PICKUP_LOCATION",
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
  delete featureBag().__featureTest;
}

function redirectDigest(error: unknown): string {
  assert.ok(error instanceof Error);
  return String((error as { digest?: string }).digest ?? error.message);
}

type OpsJobRow = {
  id: string;
  kind: string;
  status: string;
  payload: { orderId?: string } | null;
  attempts?: number;
};

type UpdateCapture = {
  table: string;
  patch: Record<string, unknown>;
  filters: Array<{ column: string; value: unknown }>;
};

function opsJobsServiceStub(options: {
  job: OpsJobRow | null;
  awb?: string | null;
  /** When true, the status=failed update matches no row (concurrent retry). */
  concurrentMiss?: boolean;
  calls: string[];
  updates: UpdateCapture[];
}) {
  return {
    from(table: string) {
      if (table === "ops_jobs") {
        const selectApi = {
          select() {
            return selectApi;
          },
          eq() {
            return selectApi;
          },
          maybeSingle: async () => ({ data: options.job, error: null }),
        };

        return {
          select(columns: string) {
            options.calls.push(`ops_jobs.select:${columns}`);
            return selectApi;
          },
          update(patch: Record<string, unknown>) {
            const filters: Array<{ column: string; value: unknown }> = [];
            const updateApi = {
              eq(column: string, value: unknown) {
                filters.push({ column, value });
                return updateApi;
              },
              select() {
                return updateApi;
              },
              maybeSingle: async () => {
                options.updates.push({ table: "ops_jobs", patch: { ...patch }, filters: [...filters] });
                options.calls.push(`ops_jobs.update:${String(patch.status)}`);
                if (options.concurrentMiss) {
                  return { data: null, error: null };
                }
                return { data: { id: options.job?.id ?? JOB_ID }, error: null };
              },
            };
            return updateApi;
          },
        };
      }

      if (table === "shipments") {
        return {
          select(columns: string) {
            options.calls.push(`shipments.select:${columns}`);
            return {
              eq(column: string, value: unknown) {
                options.calls.push(`shipments.eq:${column}=${String(value)}`);
                return {
                  maybeSingle: async () => ({
                    data: options.awb === undefined ? null : { awb: options.awb },
                    error: null,
                  }),
                };
              },
            };
          },
        };
      }

      throw new Error(`unexpected table ${table}`);
    },
  };
}

function bookShipmentRunStub(options: {
  orderId: string;
  awb: string | null;
  calls: string[];
  updates: UpdateCapture[];
  fetchCalls: string[];
}) {
  const job: OpsJobRow = {
    id: JOB_ID,
    kind: "book_shipment",
    status: "running",
    payload: { orderId: options.orderId },
    attempts: 1,
  };

  return {
    async rpc(name: string, args: { p_limit?: number }) {
      options.calls.push(`rpc:${name}:${args.p_limit ?? ""}`);
      if (name !== "claim_ops_jobs") {
        throw new Error(`unexpected rpc ${name}`);
      }
      return { data: [job], error: null };
    },
    from(table: string) {
      if (table === "shipments") {
        return {
          select(columns: string) {
            options.calls.push(`shipments.select:${columns}`);
            return {
              eq(column: string, value: unknown) {
                options.calls.push(`shipments.eq:${column}=${String(value)}`);
                return {
                  maybeSingle: async () => ({
                    data: { awb: options.awb },
                    error: null,
                  }),
                };
              },
            };
          },
          upsert() {
            options.calls.push("shipments.upsert");
            throw new Error("bookShipment must not upsert when awb exists");
          },
        };
      }

      if (table === "ops_jobs") {
        return {
          update(patch: Record<string, unknown>) {
            const filters: Array<{ column: string; value: unknown }> = [];
            const updateApi = {
              eq(column: string, value: unknown) {
                filters.push({ column, value });
                options.updates.push({ table: "ops_jobs", patch: { ...patch }, filters: [...filters] });
                options.calls.push(`ops_jobs.update:${String(patch.status)}`);
                return Promise.resolve({ error: null });
              },
            };
            return updateApi;
          },
        };
      }

      if (table === "store_settings") {
        options.calls.push("store_settings.select");
        throw new Error("bookShipment must not read store_settings when awb exists");
      }

      if (table === "orders") {
        options.calls.push("orders.select");
        throw new Error("bookShipment must not read orders when awb exists");
      }

      throw new Error(`unexpected table ${table}`);
    },
  };
}

snapshotEnv();
afterEach(restoreEnv);

let retryFailedOpsJob: typeof import("../../lib/ops/jobs.ts").retryFailedOpsJob;
let runOpsJobs: typeof import("../../lib/ops/jobs.ts").runOpsJobs;
let retryFailedJob: typeof import("../../app/admin/operations/job-actions.ts").retryFailedJob;
let runJobsNow: typeof import("../../app/admin/operations/job-actions.ts").runJobsNow;
let opsJobsGet: typeof import("../../app/api/ops/jobs/route.ts").GET;
let opsJobsPost: typeof import("../../app/api/ops/jobs/route.ts").POST;

before(async () => {
  await enableStubs();
  // Real jobs module via relative path (service client stubbed).
  ({ retryFailedOpsJob, runOpsJobs } = await import("../../lib/ops/jobs.ts"));
  // Desk actions use the ops-jobs stub (records calls) + auth stub.
  ({ retryFailedJob, runJobsNow } = await import("../../app/admin/operations/job-actions.ts"));
  await disableStubs();

  ({ GET: opsJobsGet, POST: opsJobsPost } = await import("../../app/api/ops/jobs/route.ts"));
});

// --- payload.orderId UUID link ------------------------------------------------

test("jobOrderId links only valid UUID payload.orderId values", () => {
  assert.equal(jobOrderId({ orderId: ORDER_ID }), ORDER_ID);
  assert.equal(jobOrderId({ orderId: "AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE" }), "AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE");
});

test("jobOrderId returns null when payload or orderId is missing or not a UUID", () => {
  assert.equal(jobOrderId(null), null);
  assert.equal(jobOrderId({}), null);
  assert.equal(jobOrderId({ orderId: undefined }), null);
  assert.equal(jobOrderId({ orderId: "" }), null);
  assert.equal(jobOrderId({ orderId: "not-a-uuid" }), null);
  assert.equal(jobOrderId({ orderId: "11111111-1111-4111-8111" }), null);
  assert.equal(jobOrderId({ orderId: ORDER_ID.slice(0, 8) }), null);
});

test("operations page selects payload and links UUID orderId to /admin/orders/[id]", () => {
  const source = readRepo("app/admin/operations/page.tsx");
  assert.match(source, /parseAdminOrderId/);
  assert.match(source, /function jobOrderId/);
  assert.match(source, /select\("id, kind, status, attempts, last_error, payload, created_at"\)/);
  assert.match(source, /href=\{`\/admin\/orders\/\$\{orderId\}`\}/);
  assert.match(source, /job\.status === "failed"/);
  assert.match(source, /retryFailedJob/);
  assert.match(source, /runJobsNow/);
  assert.match(source, /label="Run now"/);
  assert.match(source, /label="Retry"/);
});

// --- retryFailedOpsJob (real lib/ops/jobs) ------------------------------------

test("retryFailedOpsJob re-queues a failed job with queued, attempts 0, run_after now", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  const calls: string[] = [];
  const updates: UpdateCapture[] = [];
  const before = Date.now();

  featureBag().__featureTest = {
    serviceClient: opsJobsServiceStub({
      job: {
        id: JOB_ID,
        kind: "sync_tracking",
        status: "failed",
        payload: { orderId: ORDER_ID },
        attempts: 5,
      },
      awb: null,
      calls,
      updates,
    }),
  };

  await enableStubs();
  try {
    const result = await retryFailedOpsJob(JOB_ID);
    assert.deepEqual(result, { outcome: "requeued" });
  } finally {
    await disableStubs();
  }

  assert.equal(updates.length, 1);
  const patch = updates[0].patch;
  assert.equal(patch.status, "queued");
  assert.equal(patch.attempts, 0);
  assert.equal(patch.last_error, null);
  assert.equal(patch.locked_at, null);
  assert.equal(typeof patch.run_after, "string");
  const runAfter = Date.parse(String(patch.run_after));
  assert.ok(Number.isFinite(runAfter));
  assert.ok(runAfter >= before - 1000);
  assert.ok(runAfter <= Date.now() + 1000);
  assert.deepEqual(
    updates[0].filters.filter((f) => f.column === "status"),
    [{ column: "status", value: "failed" }],
  );
  assert.equal(calls.includes("shipments.select:awb"), false);
});

test("retryFailedOpsJob returns not_failed when the row is not failed", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  const calls: string[] = [];
  const updates: UpdateCapture[] = [];

  featureBag().__featureTest = {
    serviceClient: opsJobsServiceStub({
      job: {
        id: JOB_ID,
        kind: "book_shipment",
        status: "queued",
        payload: { orderId: ORDER_ID },
      },
      calls,
      updates,
    }),
  };

  await enableStubs();
  try {
    const result = await retryFailedOpsJob(JOB_ID);
    assert.deepEqual(result, { outcome: "not_failed" });
  } finally {
    await disableStubs();
  }

  assert.equal(updates.length, 0);
});

test("retryFailedOpsJob returns not_failed on concurrent retry that matches no failed row", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  const calls: string[] = [];
  const updates: UpdateCapture[] = [];

  featureBag().__featureTest = {
    serviceClient: opsJobsServiceStub({
      job: {
        id: JOB_ID,
        kind: "sync_tracking",
        status: "failed",
        payload: { orderId: ORDER_ID },
      },
      concurrentMiss: true,
      calls,
      updates,
    }),
  };

  await enableStubs();
  try {
    const result = await retryFailedOpsJob(JOB_ID);
    assert.deepEqual(result, { outcome: "not_failed" });
  } finally {
    await disableStubs();
  }

  assert.equal(updates.length, 1);
  assert.equal(updates[0].patch.status, "queued");
});

test("retryFailedOpsJob marks book_shipment done when shipment already has awb", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  const calls: string[] = [];
  const updates: UpdateCapture[] = [];

  featureBag().__featureTest = {
    serviceClient: opsJobsServiceStub({
      job: {
        id: JOB_ID,
        kind: "book_shipment",
        status: "failed",
        payload: { orderId: ORDER_ID },
      },
      awb: "SR123456789IN",
      calls,
      updates,
    }),
  };

  await enableStubs();
  try {
    const result = await retryFailedOpsJob(JOB_ID);
    assert.deepEqual(result, { outcome: "skipped_awb" });
  } finally {
    await disableStubs();
  }

  assert.equal(updates.length, 1);
  assert.equal(updates[0].patch.status, "done");
  assert.equal(updates[0].patch.attempts, undefined);
  assert.ok(calls.some((c) => c.startsWith("shipments.select:awb")));
  assert.equal(calls.includes("ops_jobs.update:queued"), false);
});

test("retryFailedOpsJob returns not_found when the job row is missing", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  const calls: string[] = [];
  const updates: UpdateCapture[] = [];

  featureBag().__featureTest = {
    serviceClient: opsJobsServiceStub({ job: null, calls, updates }),
  };

  await enableStubs();
  try {
    const result = await retryFailedOpsJob(JOB_ID);
    assert.deepEqual(result, { outcome: "not_found" });
  } finally {
    await disableStubs();
  }

  assert.equal(updates.length, 0);
});

// --- bookShipment short-circuit via runOpsJobs --------------------------------

test("bookShipment short-circuits without Shiprocket when shipment already has awb", async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
  delete process.env.SHIPROCKET_EMAIL;
  delete process.env.SHIPROCKET_PASSWORD;
  delete process.env.SHIPROCKET_PICKUP_LOCATION;

  const calls: string[] = [];
  const updates: UpdateCapture[] = [];
  const fetchCalls: string[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    fetchCalls.push(String(input));
    throw new Error("fetch must not run when awb exists");
  }) as typeof fetch;

  featureBag().__featureTest = {
    serviceClient: bookShipmentRunStub({
      orderId: ORDER_ID,
      awb: "AWB-EXISTING-001",
      calls,
      updates,
      fetchCalls,
    }),
  };

  await enableStubs();
  try {
    const summary = await runOpsJobs(10);
    assert.deepEqual(summary, { claimed: 1, done: 1, retried: 0 });
  } finally {
    globalThis.fetch = originalFetch;
    await disableStubs();
  }

  assert.equal(calls.includes("rpc:claim_ops_jobs:10"), true);
  assert.ok(calls.some((c) => c.startsWith("shipments.select:awb")));
  assert.equal(calls.includes("store_settings.select"), false);
  assert.equal(calls.includes("orders.select"), false);
  assert.equal(calls.includes("shipments.upsert"), false);
  assert.equal(fetchCalls.length, 0);
  assert.equal(updates.some((u) => u.patch.status === "done"), true);
});

// --- desk actions: requireAdmin + wiring --------------------------------------

test("retryFailedJob denies non-admin and does not call retryFailedOpsJob", async () => {
  featureBag().__featureTest = {
    profile: { id: CUSTOMER_ID, role: "customer" },
    calls: [],
  };

  await enableStubs();
  try {
    await assert.rejects(
      () => retryFailedJob(new FormData()),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /not admin|admin profile/);
        return true;
      },
    );
  } finally {
    await disableStubs();
  }

  assert.equal(featureBag().__featureTest?.calls?.some((c) => c.startsWith("retryFailedOpsJob:")), false);
});

test("retryFailedJob requires admin then re-queues via retryFailedOpsJob", async () => {
  featureBag().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    calls: [],
    retryFailedOpsJobResult: { outcome: "requeued" },
  };

  const form = new FormData();
  form.set("jobId", JOB_ID);

  await enableStubs();
  try {
    await retryFailedJob(form);
    assert.fail("retryFailedJob must redirect via back()");
  } catch (error) {
    const digest = redirectDigest(error);
    assert.match(digest, /Job%20re-queued|Job re-queued/);
  } finally {
    await disableStubs();
  }

  const calls = featureBag().__featureTest?.calls ?? [];
  assert.ok(calls.includes(`retryFailedOpsJob:${JOB_ID}`));
  assert.ok(calls.includes("revalidatePath"));
});

test("runJobsNow denies non-admin and does not call runOpsJobs", async () => {
  featureBag().__featureTest = {
    profile: { id: CUSTOMER_ID, role: "customer" },
    calls: [],
  };

  await enableStubs();
  try {
    await assert.rejects(
      () => runJobsNow(),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /not admin|admin profile/);
        return true;
      },
    );
  } finally {
    await disableStubs();
  }

  assert.equal(featureBag().__featureTest?.calls?.some((c) => c.startsWith("runOpsJobs:")), false);
});

test("runJobsNow requires admin and runs runOpsJobs(10)", async () => {
  featureBag().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    calls: [],
    runOpsJobsResult: { claimed: 2, done: 1, retried: 1 },
  };

  await enableStubs();
  try {
    await runJobsNow();
    assert.fail("runJobsNow must redirect via back()");
  } catch (error) {
    const digest = redirectDigest(error);
    assert.match(digest, /claimed%202|claimed 2/);
    assert.match(digest, /done%201|done 1/);
  } finally {
    await disableStubs();
  }

  const calls = featureBag().__featureTest?.calls ?? [];
  assert.ok(calls.includes("runOpsJobs:10"));
  assert.ok(calls.includes("revalidatePath"));
});

test("job-actions source calls requireAdmin before retry and runOpsJobs(10)", () => {
  const source = readRepo("app/admin/operations/job-actions.ts");
  assert.match(source, /await requireAdmin\(\)/);
  assert.match(source, /runOpsJobs\(10\)/);
  assert.match(source, /retryFailedOpsJob/);
  const retryBlock = source.slice(source.indexOf("export async function retryFailedJob"));
  const runBlock = source.slice(source.indexOf("export async function runJobsNow"));
  assert.ok(retryBlock.indexOf("await requireAdmin()") < retryBlock.indexOf("retryFailedOpsJob"));
  assert.ok(runBlock.indexOf("await requireAdmin()") < runBlock.indexOf("runOpsJobs(10)"));
});

// --- /api/ops/jobs bearer auth ------------------------------------------------

test("/api/ops/jobs GET and POST return 401 without Authorization", async () => {
  delete process.env.CRON_SECRET;
  delete process.env.JOBS_SECRET;

  for (const handler of [opsJobsGet, opsJobsPost]) {
    const response = await handler(new Request("http://localhost/api/ops/jobs", { method: "GET" }));
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: "Unauthorized" });
  }
});

test("/api/ops/jobs GET and POST return 401 for invalid bearer token", async () => {
  process.env.CRON_SECRET = "test-cron-secret-fake";
  process.env.JOBS_SECRET = "test-jobs-secret-fake";

  for (const handler of [opsJobsGet, opsJobsPost]) {
    const missing = await handler(new Request("http://localhost/api/ops/jobs"));
    assert.equal(missing.status, 401);

    const wrong = await handler(
      new Request("http://localhost/api/ops/jobs", {
        headers: { authorization: "Bearer wrong-token-not-matching" },
      }),
    );
    assert.equal(wrong.status, 401);
    assert.deepEqual(await wrong.json(), { error: "Unauthorized" });

    const bare = await handler(
      new Request("http://localhost/api/ops/jobs", {
        headers: { authorization: "Bearer " },
      }),
    );
    assert.equal(bare.status, 401);
  }
});
