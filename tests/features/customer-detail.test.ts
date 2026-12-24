// feature: customer-detail
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import {
  customerNoteAddSchema,
  customerNoteDeleteSchema,
  mapCustomerNotesError,
  ordersHrefForCustomer,
  parseCustomerUuid,
} from "../../lib/customer-notes.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestGlob = {
  __featureTest?: {
    profile?: { id: string; role: string } | null;
    supabase?: unknown;
    calls?: string[];
  };
  __featureStubControl?: FeatureStubControl;
};

function featureGlob(): FeatureTestGlob {
  return globalThis as FeatureTestGlob;
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

async function enableStubs() {
  const control = featureGlob().__featureStubControl;
  assert.ok(control, "feature stub control missing; load tests/loaders/register.mjs");
  await control.enable();
}

async function disableStubs() {
  const control = featureGlob().__featureStubControl;
  if (control) {
    await control.disable();
  }
}

async function catchRedirect(run: () => Promise<void>): Promise<string> {
  try {
    await run();
    assert.fail("expected redirect");
  } catch (error) {
    assert.ok(error instanceof Error);
    return String((error as { digest?: string }).digest ?? error.message);
  }
}

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const CUSTOMER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const NOTE_ID = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";
const MIGRATION = "supabase/migrations/20261225010000_customer_notes.sql";

type TableCall = {
  op: string;
  table?: string;
  values?: Record<string, unknown>;
  filters?: Array<{ column: string; value: unknown }>;
};

function customerNotesSupabaseStub(options: {
  calls: TableCall[];
  insertError?: { message: string; code?: string } | null;
  deleteError?: { message: string; code?: string } | null;
  updateError?: { message: string; code?: string } | null;
}) {
  return {
    from(table: string) {
      assert.equal(table, "customer_notes");
      return {
        insert(values: Record<string, unknown>) {
          options.calls.push({ op: "insert", table, values: { ...values } });
          return Promise.resolve({ data: null, error: options.insertError ?? null });
        },
        update(values: Record<string, unknown>) {
          const filters: Array<{ column: string; value: unknown }> = [];
          const api: Record<string, unknown> = {
            eq(column: string, value: unknown) {
              filters.push({ column, value });
              return api;
            },
            then(resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) {
              options.calls.push({
                op: "update",
                table,
                values: { ...values },
                filters: [...filters],
              });
              return Promise.resolve({
                data: null,
                error: options.updateError ?? null,
              }).then(resolve, reject);
            },
          };
          return api;
        },
        delete() {
          const filters: Array<{ column: string; value: unknown }> = [];
          const finish = () => {
            options.calls.push({
              op: "delete",
              table,
              filters: [...filters],
            });
            return Promise.resolve({
              data: null,
              error: options.deleteError ?? null,
            });
          };
          const api: Record<string, unknown> = {
            eq(column: string, value: unknown) {
              filters.push({ column, value });
              return api;
            },
            then(resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) {
              return finish().then(resolve, reject);
            },
          };
          return api;
        },
      };
    },
  };
}

function addNoteForm(overrides: Record<string, string | null | undefined> = {}): FormData {
  const form = new FormData();
  const fields: Record<string, string | null | undefined> = {
    customerId: CUSTOMER_ID,
    body: "Call before delivery · allergic to sesame",
    ...overrides,
  };
  for (const [key, value] of Object.entries(fields)) {
    if (value != null) {
      form.set(key, value);
    }
  }
  return form;
}

function deleteNoteForm(overrides: Record<string, string | null | undefined> = {}): FormData {
  const form = new FormData();
  const fields: Record<string, string | null | undefined> = {
    customerId: CUSTOMER_ID,
    noteId: NOTE_ID,
    ...overrides,
  };
  for (const [key, value] of Object.entries(fields)) {
    if (value != null) {
      form.set(key, value);
    }
  }
  return form;
}

let addCustomerNote: typeof import("../../app/admin/customers/[id]/actions.ts").addCustomerNote;
let deleteCustomerNote: typeof import("../../app/admin/customers/[id]/actions.ts").deleteCustomerNote;

before(async () => {
  await enableStubs();
  ({ addCustomerNote, deleteCustomerNote } = await import("../../app/admin/customers/[id]/actions.ts"));
  await disableStubs();
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
});

// --- 1. Pure helpers: parseCustomerUuid --------------------------------------

test("parseCustomerUuid accepts valid UUIDs including trimmed and mixed case", () => {
  assert.equal(parseCustomerUuid(CUSTOMER_ID), CUSTOMER_ID);
  assert.equal(parseCustomerUuid(` ${CUSTOMER_ID} `), CUSTOMER_ID);
  assert.equal(parseCustomerUuid(CUSTOMER_ID.toLowerCase()), CUSTOMER_ID.toLowerCase());
  assert.equal(parseCustomerUuid(CUSTOMER_ID.toUpperCase()), CUSTOMER_ID.toUpperCase());
  assert.equal(
    parseCustomerUuid("AaAaAaAa-BbBb-4CcC-8DdD-EeEeEeEeEeEe"),
    "AaAaAaAa-BbBb-4CcC-8DdD-EeEeEeEeEeEe",
  );
});

test("parseCustomerUuid returns null for empty invalid non-UUID and non-string values", () => {
  assert.equal(parseCustomerUuid(""), null);
  assert.equal(parseCustomerUuid("   "), null);
  assert.equal(parseCustomerUuid("not-a-uuid"), null);
  assert.equal(parseCustomerUuid("11111111-1111-4111-8111-11111111111"), null);
  assert.equal(parseCustomerUuid("11111111-1111-4111-8111-1111111111111"), null);
  assert.equal(parseCustomerUuid(null), null);
  assert.equal(parseCustomerUuid(undefined), null);
  assert.equal(parseCustomerUuid(12), null);
  assert.equal(parseCustomerUuid({ id: CUSTOMER_ID }), null);
});

// --- 2. Pure helpers: note schemas -------------------------------------------

test("customerNoteAddSchema trims a valid body and accepts the 2000-char boundary", () => {
  const parsed = customerNoteAddSchema.safeParse({
    customerId: CUSTOMER_ID,
    body: "  Call before delivery  ",
  });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.customerId, CUSTOMER_ID);
    assert.equal(parsed.data.body, "Call before delivery");
  }

  assert.equal(
    customerNoteAddSchema.safeParse({
      customerId: CUSTOMER_ID,
      body: "a".repeat(2000),
    }).success,
    true,
  );
});

test("customerNoteAddSchema rejects empty whitespace-only overlong body invalid UUID and null/missing FormData values", () => {
  assert.equal(
    customerNoteAddSchema.safeParse({ customerId: CUSTOMER_ID, body: "" }).success,
    false,
  );
  assert.equal(
    customerNoteAddSchema.safeParse({ customerId: CUSTOMER_ID, body: "   " }).success,
    false,
  );
  assert.equal(
    customerNoteAddSchema.safeParse({ customerId: CUSTOMER_ID, body: "\t\n" }).success,
    false,
  );
  assert.equal(
    customerNoteAddSchema.safeParse({
      customerId: CUSTOMER_ID,
      body: "a".repeat(2001),
    }).success,
    false,
  );
  assert.equal(
    customerNoteAddSchema.safeParse({ customerId: "not-a-uuid", body: "Note" }).success,
    false,
  );
  assert.equal(
    customerNoteAddSchema.safeParse({ customerId: CUSTOMER_ID, body: null }).success,
    false,
  );
  assert.equal(customerNoteAddSchema.safeParse({ customerId: null, body: "Note" }).success, false);
  assert.equal(customerNoteAddSchema.safeParse({}).success, false);
  assert.equal(customerNoteAddSchema.safeParse({ customerId: CUSTOMER_ID }).success, false);
});

test("customerNoteDeleteSchema accepts valid ids and rejects invalid or missing note/customer UUIDs", () => {
  const parsed = customerNoteDeleteSchema.safeParse({
    customerId: CUSTOMER_ID,
    noteId: NOTE_ID,
  });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.deepEqual(parsed.data, { customerId: CUSTOMER_ID, noteId: NOTE_ID });
  }

  assert.equal(
    customerNoteDeleteSchema.safeParse({ customerId: "bad", noteId: NOTE_ID }).success,
    false,
  );
  assert.equal(
    customerNoteDeleteSchema.safeParse({ customerId: CUSTOMER_ID, noteId: "bad" }).success,
    false,
  );
  assert.equal(
    customerNoteDeleteSchema.safeParse({ customerId: CUSTOMER_ID, noteId: null }).success,
    false,
  );
  assert.equal(
    customerNoteDeleteSchema.safeParse({ customerId: null, noteId: NOTE_ID }).success,
    false,
  );
  assert.equal(customerNoteDeleteSchema.safeParse({}).success, false);
});

// --- 3. Pure helpers: ordersHrefForCustomer ----------------------------------

test("ordersHrefForCustomer encodes email including plus spaces and special characters", () => {
  assert.equal(
    ordersHrefForCustomer("buyer@earthhitta.test"),
    "/admin/orders?q=buyer%40earthhitta.test",
  );
  assert.equal(
    ordersHrefForCustomer("  a+b c@ex.com  "),
    "/admin/orders?q=a%2Bb%20c%40ex.com",
  );
  assert.equal(
    ordersHrefForCustomer("name&role=admin@ex.com"),
    "/admin/orders?q=name%26role%3Dadmin%40ex.com",
  );
});

test("ordersHrefForCustomer falls back to /admin/orders for null empty or whitespace email", () => {
  assert.equal(ordersHrefForCustomer(null), "/admin/orders");
  assert.equal(ordersHrefForCustomer(undefined), "/admin/orders");
  assert.equal(ordersHrefForCustomer(""), "/admin/orders");
  assert.equal(ordersHrefForCustomer("   "), "/admin/orders");
  assert.equal(ordersHrefForCustomer(12), "/admin/orders");
});

// --- 4. Pure helpers: mapCustomerNotesError ----------------------------------

test("mapCustomerNotesError maps Postgres codes and never leaks raw SQL or stack text", () => {
  const check = mapCustomerNotesError({
    code: "23514",
    message: 'new row for relation "customer_notes" violates check constraint "customer_notes_body_check"',
  });
  assert.equal(check, "Enter a note between 1 and 2000 characters.");
  assert.equal(check.includes("23514"), false);
  assert.equal(/customer_notes_body_check|violates check/i.test(check), false);

  const fk = mapCustomerNotesError({
    code: "23503",
    message: 'insert or update on table "customer_notes" violates foreign key constraint',
  });
  assert.equal(fk, "That customer could not be found.");
  assert.equal(fk.includes("23503"), false);
  assert.equal(/foreign key|customer_notes/i.test(fk), false);

  const rls = mapCustomerNotesError({
    code: "42501",
    message: "permission denied for table customer_notes",
  });
  assert.equal(rls, "You do not have permission to change customer notes.");
  assert.equal(rls.includes("42501"), false);
  assert.equal(rls.includes("permission denied for table"), false);

  const byMessage = mapCustomerNotesError({
    message: "new row violates row-level security policy for table customer_notes",
  });
  assert.equal(byMessage, "You do not have permission to change customer notes.");

  const unknown = mapCustomerNotesError({
    code: "XX000",
    message: "explosion at line 42 SELECT * FROM secrets WHERE 1=1",
  });
  assert.equal(unknown, "That note could not be saved. Try again.");
  assert.equal(unknown.includes("XX000"), false);
  assert.equal(unknown.includes("explosion"), false);
  assert.equal(unknown.includes("SELECT"), false);
  assert.equal(unknown.includes("secrets"), false);

  assert.equal(mapCustomerNotesError(null), "That note could not be saved. Try again.");
  assert.equal(mapCustomerNotesError(undefined), "That note could not be saved. Try again.");
});

// --- 5. Desk wiring contracts ------------------------------------------------

test("customer detail page and actions wire requireAdmin cookie client notes and orders deep-link", () => {
  const page = readRepo("app/admin/customers/[id]/page.tsx");
  const list = readRepo("app/admin/customers/page.tsx");
  const actions = readRepo("app/admin/customers/[id]/actions.ts");
  const migration = readRepo(MIGRATION);

  assert.match(page, /await requireAdmin\(\)/);
  assert.match(page, /ordersHrefForCustomer/);
  assert.match(page, /from\(["']customer_notes["']\)/);
  assert.match(page, /action=\{addCustomerNote\}/);
  assert.match(page, /action=\{deleteCustomerNote\}/);
  assert.match(page, /Internal notes/);
  assert.equal(page.includes("createServiceClient"), false);
  assert.equal(page.includes("createAdminClient"), false);
  assert.equal(/from ["']@\/lib\/supabase\/service["']/.test(page), false);

  assert.match(list, /href=\{`\/admin\/customers\/\$\{person\.id\}`\}/);

  assert.match(actions, /"use server"/);
  assert.match(actions, /requireAdmin\(/);
  assert.match(actions, /createClient\(/);
  assert.match(actions, /from\(["']customer_notes["']\)\.insert/);
  assert.match(actions, /\.delete\(\)/);
  assert.match(actions, /\.eq\(["']id["']/);
  assert.match(actions, /\.eq\(["']customer_id["']/);
  assert.match(actions, /revalidatePath\(`\/admin\/customers\/\$\{parsed\.data\.customerId\}`\)/);
  assert.match(actions, /revalidatePath\(["']\/admin\/customers["']\)/);
  assert.equal(actions.includes("createServiceClient"), false);
  assert.equal(actions.includes("createAdminClient"), false);
  assert.equal(/from ["']@\/lib\/supabase\/service["']/.test(actions), false);

  assert.match(migration, /create table public\.customer_notes/);
  assert.match(migration, /alter table public\.customer_notes enable row level security/);
  assert.match(migration, /revoke all on public\.customer_notes from anon/i);
  assert.match(migration, /set_customer_role is untouched/i);
  assert.equal(/alter table public\.profiles/i.test(migration), false);
});

// --- 6. Server actions: requireAdmin gate ------------------------------------

test("addCustomerNote and deleteCustomerNote reject non-admin and signed-out callers before Supabase", async () => {
  const calls: TableCall[] = [];
  const actions = [
    () => addCustomerNote(addNoteForm()),
    () => deleteCustomerNote(deleteNoteForm()),
  ];

  await enableStubs();
  for (const run of actions) {
    featureGlob().__featureTest = {
      profile: { id: ADMIN_ID, role: "customer" },
      supabase: customerNotesSupabaseStub({ calls }),
      calls: [],
    };
    const digest = await catchRedirect(run);
    assert.match(digest, /not admin|NEXT_REDIRECT|\/account/);
  }
  assert.equal(calls.length, 0);

  for (const run of actions) {
    featureGlob().__featureTest = {
      profile: null,
      supabase: customerNotesSupabaseStub({ calls }),
      calls: [],
    };
    const digest = await catchRedirect(run);
    assert.match(digest, /admin profile not set|NEXT_REDIRECT|login/i);
  }
  assert.equal(calls.length, 0);
});

// --- 7. Server actions: invalid FormData -------------------------------------

test("invalid customerId redirects to /admin/customers?notice= without hitting DB", async () => {
  const calls: TableCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: customerNotesSupabaseStub({ calls }),
    calls: [],
  };

  const badAdd = await catchRedirect(() => addCustomerNote(addNoteForm({ customerId: "not-a-uuid" })));
  assert.match(badAdd, /\/admin\/customers\?notice=/);
  assert.equal(/\/admin\/customers\/[^?]/.test(badAdd), false);

  const badDelete = await catchRedirect(() =>
    deleteCustomerNote(deleteNoteForm({ customerId: "not-a-uuid" })),
  );
  assert.match(badDelete, /\/admin\/customers\?notice=/);

  const omittedId = new FormData();
  omittedId.set("body", "A note without a customer id.");
  const missingAdd = await catchRedirect(() => addCustomerNote(omittedId));
  assert.match(missingAdd, /\/admin\/customers\?notice=/);

  assert.equal(calls.length, 0);
});

test("invalid body or noteId with valid customerId redirects to detail notice without hitting DB", async () => {
  const calls: TableCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: customerNotesSupabaseStub({ calls }),
    calls: [],
  };

  const emptyBody = await catchRedirect(() => addCustomerNote(addNoteForm({ body: "   " })));
  assert.match(emptyBody, new RegExp(`/admin/customers/${CUSTOMER_ID}\\?notice=`));
  assert.match(emptyBody, /Enter(\+|%20| )a(\+|%20| )note|valid(\+|%20| )note/i);

  const tooLong = await catchRedirect(() => addCustomerNote(addNoteForm({ body: "a".repeat(2001) })));
  assert.match(tooLong, new RegExp(`/admin/customers/${CUSTOMER_ID}\\?notice=`));

  const omittedBody = new FormData();
  omittedBody.set("customerId", CUSTOMER_ID);
  const missingBody = await catchRedirect(() => addCustomerNote(omittedBody));
  assert.match(missingBody, new RegExp(`/admin/customers/${CUSTOMER_ID}\\?notice=`));

  const badNoteId = await catchRedirect(() =>
    deleteCustomerNote(deleteNoteForm({ noteId: "not-a-uuid" })),
  );
  assert.match(badNoteId, new RegExp(`/admin/customers/${CUSTOMER_ID}\\?notice=`));

  assert.equal(calls.length, 0);
});

// --- 8. Server actions: happy paths ------------------------------------------

test("addCustomerNote inserts trimmed body with author_id, revalidates both paths, and redirects Note added", async () => {
  const calls: TableCall[] = [];
  const revalidateCalls: string[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: customerNotesSupabaseStub({ calls }),
    calls: revalidateCalls,
  };

  const digest = await catchRedirect(() =>
    addCustomerNote(
      addNoteForm({
        body: "  Call before delivery · allergic to sesame  ",
      }),
    ),
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.op, "insert");
  assert.equal(calls[0]?.table, "customer_notes");
  assert.deepEqual(calls[0]?.values, {
    customer_id: CUSTOMER_ID,
    author_id: ADMIN_ID,
    body: "Call before delivery · allergic to sesame",
  });
  assert.ok(revalidateCalls.includes(`revalidatePath:/admin/customers/${CUSTOMER_ID}`));
  assert.ok(revalidateCalls.includes("revalidatePath:/admin/customers"));
  assert.match(digest, new RegExp(`/admin/customers/${CUSTOMER_ID}\\?notice=`));
  assert.match(digest, /Note(\+|%20| )added/);
});

test("deleteCustomerNote deletes by id and customer_id, revalidates both paths, and redirects Note removed", async () => {
  const calls: TableCall[] = [];
  const revalidateCalls: string[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: customerNotesSupabaseStub({ calls }),
    calls: revalidateCalls,
  };

  const digest = await catchRedirect(() => deleteCustomerNote(deleteNoteForm()));

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.op, "delete");
  assert.equal(calls[0]?.table, "customer_notes");
  assert.deepEqual(calls[0]?.filters, [
    { column: "id", value: NOTE_ID },
    { column: "customer_id", value: CUSTOMER_ID },
  ]);
  assert.ok(revalidateCalls.includes(`revalidatePath:/admin/customers/${CUSTOMER_ID}`));
  assert.ok(revalidateCalls.includes("revalidatePath:/admin/customers"));
  assert.match(digest, new RegExp(`/admin/customers/${CUSTOMER_ID}\\?notice=`));
  assert.match(digest, /Note(\+|%20| )removed/);
});

// --- 9. Server actions: DB error mapping -------------------------------------

test("customer note actions map DB errors via mapCustomerNotesError without leaking raw SQL", async () => {
  await enableStubs();

  const checkCalls: TableCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: customerNotesSupabaseStub({
      calls: checkCalls,
      insertError: {
        code: "23514",
        message: 'new row for relation "customer_notes" violates check constraint "customer_notes_body_check"',
      },
    }),
    calls: [],
  };
  const checkDigest = await catchRedirect(() => addCustomerNote(addNoteForm()));
  assert.equal(checkCalls.length, 1);
  assert.match(checkDigest, /1(\+|%20| )and(\+|%20| )2000|Enter(\+|%20| )a(\+|%20| )note/i);
  assert.equal(checkDigest.includes("23514"), false);
  assert.equal(/customer_notes_body_check|violates check/i.test(checkDigest), false);

  const rlsCalls: TableCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: customerNotesSupabaseStub({
      calls: rlsCalls,
      insertError: { code: "42501", message: "permission denied for table customer_notes" },
    }),
    calls: [],
  };
  const rlsDigest = await catchRedirect(() => addCustomerNote(addNoteForm()));
  assert.equal(rlsCalls.length, 1);
  assert.match(rlsDigest, /permission/i);
  assert.equal(rlsDigest.includes("42501"), false);
  assert.equal(rlsDigest.includes("permission denied for table"), false);

  const boomCalls: TableCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: customerNotesSupabaseStub({
      calls: boomCalls,
      deleteError: { code: "XX000", message: "SELECT * FROM secrets WHERE 1=1" },
    }),
    calls: [],
  };
  const boomDigest = await catchRedirect(() => deleteCustomerNote(deleteNoteForm()));
  assert.equal(boomCalls.length, 1);
  assert.match(boomDigest, /could(\+|%20| )not(\+|%20| )be(\+|%20| )saved/i);
  assert.equal(boomDigest.includes("XX000"), false);
  assert.equal(boomDigest.includes("SELECT"), false);
  assert.equal(boomDigest.includes("secrets"), false);
});
