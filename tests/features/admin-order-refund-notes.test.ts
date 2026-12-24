// feature: admin-order-refund-notes
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import { orderRefundNoteFormSchema } from "../../lib/validation.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestBag = {
  __featureTest?: { supabase?: unknown };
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

const VALID_ORDER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const MIGRATION = "supabase/migrations/20261224120000_order_refund_notes.sql";
const RAZORPAY_IMPORT =
  /from ["']@\/lib\/payments(?:\/razorpay|\/checkout)?["']|from ["']razorpay["']|createRazorpay|refundPayment|payments\.refund/i;

type NotesQueryCall = {
  table: string;
  select: string | null;
  eq: Array<{ column: string; value: unknown }>;
  order: { column: string; ascending: boolean } | null;
};

function refundNotesSupabaseStub(options: {
  data?: Array<Record<string, unknown>> | null;
  error?: { message: string } | null;
  calls: NotesQueryCall[];
}) {
  const call: NotesQueryCall = { table: "", select: null, eq: [], order: null };
  const api = {
    select(columns: string) {
      call.select = columns;
      return api;
    },
    eq(column: string, value: unknown) {
      call.eq.push({ column, value });
      return api;
    },
    order(column: string, opts?: { ascending?: boolean }) {
      call.order = { column, ascending: opts?.ascending !== false };
      options.calls.push({
        ...call,
        eq: [...call.eq],
        order: call.order ? { ...call.order } : null,
      });
      return Promise.resolve({
        data: options.data === undefined ? [] : options.data,
        error: options.error ?? null,
      });
    },
  };
  return {
    from(table: string) {
      call.table = table;
      return api;
    },
  };
}

let getAdminOrderRefundNotes: typeof import("../../app/admin/orders/refund-notes.ts").getAdminOrderRefundNotes;

before(async () => {
  await enableStubs();
  ({ getAdminOrderRefundNotes } = await import("../../app/admin/orders/refund-notes.ts"));
  await disableStubs();
});

afterEach(() => {
  delete featureBag().__featureTest;
});

// --- 1. Migration RLS -------------------------------------------------------

test("order_refund_notes migration enables RLS with admin-only select and insert", () => {
  const sql = readRepo(MIGRATION);

  assert.match(sql, /create table public\.order_refund_notes/);
  assert.match(sql, /alter table public\.order_refund_notes enable row level security/);

  assert.match(
    sql,
    /create policy order_refund_notes_admin_select on public\.order_refund_notes\s+for select to authenticated\s+using \(\(select public\.is_admin\(\)\)\)/,
  );
  assert.match(
    sql,
    /create policy order_refund_notes_admin_insert on public\.order_refund_notes\s+for insert to authenticated\s+with check \(\(select public\.is_admin\(\)\)\)/,
  );

  assert.equal(/for update\b/i.test(sql), false, "notes must stay append-only: no UPDATE policy");
  assert.equal(/for delete\b/i.test(sql), false, "notes must stay append-only: no DELETE policy");
  assert.equal(/to anon\b/i.test(sql), false, "anon must not receive a policy");
  assert.match(sql, /grant select, insert on public\.order_refund_notes to authenticated/);
  assert.match(sql, /revoke all on public\.order_refund_notes from anon/);
  assert.match(sql, /revoke update, delete on public\.order_refund_notes from authenticated/);
  assert.match(sql, /manual\/out-of-band/i);
  assert.match(sql, /does not trigger Razorpay refunds/i);
});

// --- 2. Copy: manual / out-of-band, no Razorpay refund ----------------------

test("order detail mounts the refund-notes ledger after requireAdmin", () => {
  const page = readRepo("app/admin/orders/[id]/page.tsx");
  assert.match(page, /requireAdmin\(/);
  assert.match(page, /getAdminOrderRefundNotes/);
  assert.match(page, /OrderRefundNotesLedger/);
  assert.equal(page.includes("createAdminClient"), false);
  assert.equal(page.includes("createServiceClient"), false);
  assert.equal(/from ["']@\/lib\/supabase\/service["']/.test(page), false);
  assert.equal(RAZORPAY_IMPORT.test(page), false);
});

test("refund-notes UI copy says the ledger is manual, out-of-band, and does not trigger a Razorpay refund", () => {
  const component = readRepo("components/admin/order-refund-notes.tsx");
  const page = readRepo("app/admin/orders/[id]/page.tsx");
  const copy = `${page}\n${component}`;

  assert.match(component, /Manual refund notes/);
  assert.match(copy, /out-of-band/);
  assert.match(copy, /does not\s+trigger an automated Razorpay refund/i);
  assert.match(component, /form action=\{appendOrderRefundNote\}/);
  assert.match(component, /Record refund note/);
  assert.equal(RAZORPAY_IMPORT.test(component), false);
});

// --- 3. Append action -------------------------------------------------------

test("appendOrderRefundNote uses requireAdmin, zod, and inserts into order_refund_notes without Razorpay", () => {
  const source = readRepo("app/admin/orders/actions.ts");

  assert.match(source, /"use server"/);
  assert.match(source, /from ["']@\/lib\/auth["']/);
  assert.match(source, /requireAdmin\(/);
  assert.match(source, /orderRefundNoteFormSchema/);
  assert.match(source, /safeParse\(/);
  assert.match(source, /from ["']@\/lib\/supabase\/server["']/);
  assert.match(source, /createClient\(/);
  assert.match(source, /from\(["']order_refund_notes["']\)\.insert\(/);
  assert.match(source, /amount_paise/);
  assert.match(source, /created_by:\s*admin\.id/);
  assert.match(source, /never calls Razorpay/i);

  assert.equal(source.includes("createAdminClient"), false);
  assert.equal(source.includes("createServiceClient"), false);
  assert.equal(/from ["']@\/lib\/supabase\/service["']/.test(source), false);
  assert.equal(RAZORPAY_IMPORT.test(source), false);
  assert.equal(/RAZORPAY_/.test(source), false);
});

test("orderRefundNoteFormSchema requires a uuid order id, a rupee amount, and a note under 2000 characters", () => {
  const valid = {
    orderId: VALID_ORDER_ID,
    amount: "32.00",
    note: "Issued by bank transfer after desk review.",
  };
  assert.equal(orderRefundNoteFormSchema.safeParse(valid).success, true);
  assert.equal(orderRefundNoteFormSchema.safeParse({ ...valid, orderId: "not-a-uuid" }).success, false);
  assert.equal(orderRefundNoteFormSchema.safeParse({ ...valid, amount: "" }).success, false);
  assert.equal(orderRefundNoteFormSchema.safeParse({ ...valid, note: "   " }).success, false);
  assert.equal(orderRefundNoteFormSchema.safeParse({ ...valid, note: "n".repeat(2001) }).success, false);
});

// --- 4. Loader cookie-session client ----------------------------------------

test("refund-notes loader uses the cookie-session createClient and never the service-role client", () => {
  const source = readRepo("app/admin/orders/refund-notes.ts");
  assert.match(source, /from ["']@\/lib\/supabase\/server["']/);
  assert.match(source, /createClient\(/);
  assert.match(source, /from\(["']order_refund_notes["']\)/);
  assert.match(source, /cookie-session client/);
  assert.match(source, /The refund notes could not load\./);
  assert.equal(source.includes("createAdminClient"), false);
  assert.equal(source.includes("createServiceClient"), false);
  assert.equal(/from ["']@\/lib\/supabase\/service["']/.test(source), false);
  assert.equal(RAZORPAY_IMPORT.test(source), false);
});

test("getAdminOrderRefundNotes returns mapped notes newest-first from order_refund_notes", async () => {
  const calls: NotesQueryCall[] = [];
  featureBag().__featureTest = {
    supabase: refundNotesSupabaseStub({
      data: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          amount_paise: 3200,
          note: "Bank transfer recorded.",
          created_at: "2026-12-21T10:00:00.000Z",
          created_by: "22222222-2222-4222-8222-222222222222",
        },
      ],
      calls,
    }),
  };

  const notes = await getAdminOrderRefundNotes(VALID_ORDER_ID);
  assert.equal(notes.length, 1);
  assert.deepEqual(notes[0], {
    id: "11111111-1111-4111-8111-111111111111",
    amountPaise: 3200,
    note: "Bank transfer recorded.",
    createdAt: "2026-12-21T10:00:00.000Z",
    createdBy: "22222222-2222-4222-8222-222222222222",
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.table, "order_refund_notes");
  assert.equal(calls[0]?.eq[0]?.column, "order_id");
  assert.equal(calls[0]?.eq[0]?.value, VALID_ORDER_ID);
  assert.deepEqual(calls[0]?.order, { column: "created_at", ascending: false });
});

test("getAdminOrderRefundNotes returns an empty list for a malformed id without querying", async () => {
  const calls: NotesQueryCall[] = [];
  featureBag().__featureTest = {
    supabase: refundNotesSupabaseStub({ data: [], calls }),
  };

  const notes = await getAdminOrderRefundNotes("not-a-uuid");
  assert.deepEqual(notes, []);
  assert.equal(calls.length, 0);
});

test("getAdminOrderRefundNotes throws a generic message on query error without leaking internals", async () => {
  const calls: NotesQueryCall[] = [];
  featureBag().__featureTest = {
    supabase: refundNotesSupabaseStub({
      data: null,
      error: { message: "permission denied for table order_refund_notes" },
      calls,
    }),
  };

  await assert.rejects(
    () => getAdminOrderRefundNotes(VALID_ORDER_ID),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, "The refund notes could not load.");
      assert.equal(error.message.includes("permission denied"), false);
      assert.equal(error.message.includes("order_refund_notes"), false);
      return true;
    },
  );
  assert.equal(calls.length, 1);
});
