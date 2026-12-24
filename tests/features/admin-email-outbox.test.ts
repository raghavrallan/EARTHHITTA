// feature: admin-email-outbox
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import {
  buildResendEmailOutboxInput,
  emailOutboxStatusFilterSchema,
  emailOutboxStatusFilterToDb,
  emailOutboxStatusLabel,
  parseEmailOutboxStatusFilter,
  resendEmailIdempotencyKey,
  resendEmailOutboxFormSchema,
} from "../../lib/email/admin-outbox.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestGlobal = {
  __featureTest?: {
    profile?: { id: string; role: string };
    supabase?: unknown;
    calls?: string[];
    enqueueEmailOutboxInputs?: unknown[];
    enqueueEmailOutboxError?: string;
    enqueueEmailOutboxResult?: { id: string };
  };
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

const SOURCE_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const ORDER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const NEW_OUTBOX_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const BUYER_EMAIL = "buyer@example.com";
const FIXED_NOW = new Date("2026-12-24T12:34:56.789Z");

afterEach(() => {
  delete featureGlobal().__featureTest;
});

async function catchRedirect(run: () => Promise<void>): Promise<string> {
  try {
    await run();
    assert.fail("expected redirect");
  } catch (error) {
    assert.ok(error instanceof Error);
    return String((error as { digest?: string }).digest ?? error.message);
  }
}

function outboxLoadStub(options: {
  row?: {
    id: string;
    template: string;
    to_email: string;
    order_id: string | null;
    payload: Record<string, unknown>;
  } | null;
  error?: { message: string } | null;
  calls: string[];
}) {
  return {
    from(table: string) {
      assert.equal(table, "email_outbox");
      options.calls.push("email_outbox.select");
      return {
        select(columns: string) {
          options.calls.push(`email_outbox.select:${columns}`);
          return {
            eq(column: string, value: unknown) {
              options.calls.push(`email_outbox.eq:${column}=${String(value)}`);
              return {
                maybeSingle: async () => ({
                  data:
                    options.row === undefined
                      ? {
                          id: SOURCE_ID,
                          template: "order_confirmation",
                          to_email: BUYER_EMAIL,
                          order_id: ORDER_ID,
                          payload: { orderId: ORDER_ID, orderIdText: "EH-42" },
                        }
                      : options.row,
                  error: options.error ?? null,
                }),
              };
            },
          };
        },
      };
    },
  };
}

let resendEmailOutbox: typeof import("../../app/admin/email/actions.ts").resendEmailOutbox;

before(async () => {
  await enableStubs();
  ({ resendEmailOutbox } = await import("../../app/admin/email/actions.ts"));
  await disableStubs();
});

// --- Status filter helpers ---------------------------------------------------

test("parseEmailOutboxStatusFilter accepts valid filters and defaults invalid or blank to all", () => {
  assert.equal(parseEmailOutboxStatusFilter("all"), "all");
  assert.equal(parseEmailOutboxStatusFilter("queued"), "queued");
  assert.equal(parseEmailOutboxStatusFilter("sending"), "sending");
  assert.equal(parseEmailOutboxStatusFilter("sent"), "sent");
  assert.equal(parseEmailOutboxStatusFilter("failed"), "failed");
  assert.equal(parseEmailOutboxStatusFilter("SENDING"), "sending");
  assert.equal(parseEmailOutboxStatusFilter("  sent  "), "sent");
  assert.equal(parseEmailOutboxStatusFilter(""), "all");
  assert.equal(parseEmailOutboxStatusFilter("   "), "all");
  assert.equal(parseEmailOutboxStatusFilter(null), "all");
  assert.equal(parseEmailOutboxStatusFilter(undefined), "all");
  assert.equal(parseEmailOutboxStatusFilter("processing"), "all");
  assert.equal(parseEmailOutboxStatusFilter("bogus"), "all");
  assert.equal(emailOutboxStatusFilterSchema.safeParse("sending").success, true);
  assert.equal(emailOutboxStatusFilterSchema.safeParse("processing").success, false);
});

test("emailOutboxStatusFilterToDb maps sending to processing and all to null", () => {
  assert.equal(emailOutboxStatusFilterToDb("all"), null);
  assert.equal(emailOutboxStatusFilterToDb("queued"), "queued");
  assert.equal(emailOutboxStatusFilterToDb("sending"), "processing");
  assert.equal(emailOutboxStatusFilterToDb("sent"), "sent");
  assert.equal(emailOutboxStatusFilterToDb("failed"), "failed");
});

test("emailOutboxStatusLabel shows Sending for processing", () => {
  assert.equal(emailOutboxStatusLabel("processing"), "Sending");
  assert.equal(emailOutboxStatusLabel("queued"), "Queued");
  assert.equal(emailOutboxStatusLabel("sent"), "Sent");
  assert.equal(emailOutboxStatusLabel("failed"), "Failed");
  assert.equal(emailOutboxStatusLabel("mystery"), "mystery");
});

// --- Resend input builders ---------------------------------------------------

test("resendEmailIdempotencyKey uses resend:{sourceId}:{iso} and never reuses the source key", () => {
  const key = resendEmailIdempotencyKey(SOURCE_ID, FIXED_NOW);
  assert.equal(key, `resend:${SOURCE_ID}:${FIXED_NOW.toISOString()}`);
  assert.equal(key.includes(`order:${SOURCE_ID}`), false);
  assert.notEqual(key, `order:${SOURCE_ID}:confirmation`);
});

test("buildResendEmailOutboxInput copies template recipient order payload with a fresh key", () => {
  const input = buildResendEmailOutboxInput(
    {
      id: SOURCE_ID,
      template: "shipment_booked",
      to_email: BUYER_EMAIL,
      order_id: ORDER_ID,
      payload: { orderId: ORDER_ID, awb: "AWB-1" },
    },
    FIXED_NOW,
  );
  assert.deepEqual(input, {
    template: "shipment_booked",
    toEmail: BUYER_EMAIL,
    idempotencyKey: `resend:${SOURCE_ID}:${FIXED_NOW.toISOString()}`,
    orderId: ORDER_ID,
    payload: { orderId: ORDER_ID, awb: "AWB-1" },
  });
});

test("resendEmailOutboxFormSchema requires a uuid outbox id", () => {
  assert.equal(resendEmailOutboxFormSchema.safeParse({ outboxId: SOURCE_ID }).success, true);
  assert.equal(resendEmailOutboxFormSchema.safeParse({ outboxId: "not-a-uuid" }).success, false);
  assert.equal(resendEmailOutboxFormSchema.safeParse({ outboxId: "" }).success, false);
  assert.equal(resendEmailOutboxFormSchema.safeParse({}).success, false);
});

// --- Page / nav / RLS wiring -------------------------------------------------

test("admin email page and nav require requireAdmin and show the PII-safe outbox table", () => {
  const page = readRepo("app/admin/email/page.tsx");
  const actions = readRepo("app/admin/email/actions.ts");
  const chrome = readRepo("app/admin/desk-chrome.tsx");
  const migration = readRepo("supabase/migrations/20261224140000_email_outbox.sql");

  assert.match(page, /requireAdmin\(/);
  assert.match(page, /parseEmailOutboxStatusFilter/);
  assert.match(page, /emailOutboxStatusFilterToDb/);
  assert.match(page, /Status/);
  assert.match(page, /Template/);
  assert.match(page, /Recipient/);
  assert.match(page, /Order/);
  assert.match(page, /Attempts/);
  assert.match(page, /Last error/);
  assert.match(page, /Created/);
  assert.match(page, /Run after/);
  assert.match(page, /resendEmailOutbox/);
  assert.match(page, /ConfirmSubmit/);

  assert.match(actions, /"use server"/);
  assert.match(actions, /requireAdmin\(/);
  assert.match(actions, /buildResendEmailOutboxInput/);
  assert.match(actions, /enqueueEmailOutbox/);
  assert.match(actions, /resendEmailOutboxFormSchema/);

  assert.match(chrome, /href: ["']\/admin\/email["']/);
  assert.match(chrome, /label: ["']Email["']/);
  assert.match(chrome, /pathname\.startsWith\(["']\/admin\/email["']\)/);

  // RLS not weakened: admin select only; anon revoked; no authenticated write.
  assert.match(migration, /create policy email_outbox_admin_select/);
  assert.match(migration, /using \(\(select public\.is_admin\(\)\)\)/);
  assert.match(migration, /revoke all on public\.email_outbox from anon/);
  assert.match(migration, /revoke insert, update, delete on public\.email_outbox from authenticated/);
  assert.equal(/create policy email_outbox_.*insert/i.test(migration), false);
  assert.equal(/for insert to (authenticated|anon)/i.test(migration), false);
});

// --- resendEmailOutbox action ------------------------------------------------

test("resendEmailOutbox denies a non-admin before loading or enqueueing", async () => {
  const calls: string[] = [];
  const inputs: unknown[] = [];
  featureGlobal().__featureTest = {
    profile: { id: ADMIN_ID, role: "customer" },
    supabase: outboxLoadStub({ calls }),
    calls,
    enqueueEmailOutboxInputs: inputs,
  };

  const form = new FormData();
  form.set("outboxId", SOURCE_ID);

  await enableStubs();
  try {
    await assert.rejects(
      () => resendEmailOutbox(form),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /not admin|admin profile/);
        return true;
      },
    );
  } finally {
    await disableStubs();
  }

  assert.equal(calls.includes("email_outbox.select"), false);
  assert.equal(inputs.length, 0);
});

test("resendEmailOutbox rejects an invalid or missing outbox id without enqueueing", async () => {
  const calls: string[] = [];
  const inputs: unknown[] = [];
  featureGlobal().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: outboxLoadStub({ calls }),
    calls,
    enqueueEmailOutboxInputs: inputs,
  };

  await enableStubs();
  try {
    const missing = new FormData();
    const digestMissing = await catchRedirect(() => resendEmailOutbox(missing));
    assert.match(digestMissing, /Choose(\+|%20| )an(\+|%20| )outbox(\+|%20| )row/);

    const invalid = new FormData();
    invalid.set("outboxId", "not-a-uuid");
    const digestInvalid = await catchRedirect(() => resendEmailOutbox(invalid));
    assert.match(digestInvalid, /Choose(\+|%20| )an(\+|%20| )outbox(\+|%20| )row/);
  } finally {
    await disableStubs();
  }

  assert.equal(calls.includes("email_outbox.select"), false);
  assert.equal(inputs.length, 0);
});

test("resendEmailOutbox inserts a new outbox row with resend:{sourceId}:{iso} without overwriting the source", async () => {
  const calls: string[] = [];
  const inputs: Array<{
    template?: string;
    toEmail?: string;
    idempotencyKey?: string;
    orderId?: string | null;
    payload?: Record<string, unknown>;
  }> = [];
  featureGlobal().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: outboxLoadStub({ calls }),
    calls,
    enqueueEmailOutboxInputs: inputs,
    enqueueEmailOutboxResult: { id: NEW_OUTBOX_ID },
  };

  const form = new FormData();
  form.set("outboxId", SOURCE_ID);
  form.set("status", "failed");

  await enableStubs();
  try {
    const digest = await catchRedirect(() => resendEmailOutbox(form));
    assert.match(digest, /Email(\+|%20| )re-queued/);
    assert.match(digest, /status=failed/);
  } finally {
    await disableStubs();
  }

  assert.equal(inputs.length, 1);
  assert.equal(inputs[0]?.template, "order_confirmation");
  assert.equal(inputs[0]?.toEmail, BUYER_EMAIL);
  assert.equal(inputs[0]?.orderId, ORDER_ID);
  assert.deepEqual(inputs[0]?.payload, { orderId: ORDER_ID, orderIdText: "EH-42" });
  assert.match(String(inputs[0]?.idempotencyKey), new RegExp(`^resend:${SOURCE_ID}:`));
  assert.equal(String(inputs[0]?.idempotencyKey).startsWith(`order:${SOURCE_ID}`), false);
  assert.ok(calls.includes(`enqueueEmailOutbox:order_confirmation:${String(inputs[0]?.idempotencyKey)}`));
  assert.ok(calls.includes("revalidatePath:/admin/email"));
  // Load uses maybeSingle by id — never update/delete the source row.
  assert.equal(calls.some((c) => c.includes("update") || c.includes("delete")), false);
});

test("resendEmailOutbox notices when the source row is missing", async () => {
  const calls: string[] = [];
  const inputs: unknown[] = [];
  featureGlobal().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: outboxLoadStub({ row: null, calls }),
    calls,
    enqueueEmailOutboxInputs: inputs,
  };

  const form = new FormData();
  form.set("outboxId", SOURCE_ID);

  await enableStubs();
  try {
    const digest = await catchRedirect(() => resendEmailOutbox(form));
    assert.match(digest, /not(\+|%20| )found/);
  } finally {
    await disableStubs();
  }

  assert.equal(inputs.length, 0);
});

test("resendEmailOutbox notices when enqueue fails without weakening the source row", async () => {
  const calls: string[] = [];
  const inputs: unknown[] = [];
  featureGlobal().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: outboxLoadStub({ calls }),
    calls,
    enqueueEmailOutboxInputs: inputs,
    enqueueEmailOutboxError: "outbox unavailable",
  };

  const form = new FormData();
  form.set("outboxId", SOURCE_ID);

  await enableStubs();
  try {
    const digest = await catchRedirect(() => resendEmailOutbox(form));
    assert.match(digest, /could(\+|%20| )not(\+|%20| )be(\+|%20| )re-queued/);
  } finally {
    await disableStubs();
  }

  assert.equal(inputs.length, 1);
  assert.equal(calls.includes("revalidatePath:/admin/email"), false);
});
