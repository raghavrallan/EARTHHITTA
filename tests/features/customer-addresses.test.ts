// feature: customer-addresses
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import { requiresSession } from "../../lib/navigation.ts";
import {
  customerAddressCreateSchema,
  customerAddressDeleteSchema,
  customerAddressPhoneDigits,
  customerAddressSetDefaultSchema,
  customerAddressUpdateSchema,
  isValidCustomerAddressPhone,
  parseCustomerAddressCreateInput,
  parseCustomerAddressUpdateInput,
} from "../../lib/validation.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestBag = {
  __featureTest?: {
    profile?: { id: string; role: string; email?: string; full_name?: string };
    supabase?: unknown;
    calls?: string[];
  };
  __featureStubControl?: FeatureStubControl;
};

function featureGlob(): FeatureTestBag {
  return globalThis as FeatureTestBag;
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

const USER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const ADDRESS_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ADDRESS_ID = "22222222-2222-4222-8222-222222222222";
const MIGRATION = "supabase/migrations/20261224170000_customer_addresses.sql";

const validAddress = {
  label: "Home",
  fullName: "Buyer Test",
  line1: "12 Spice Lane",
  city: "Kochi",
  region: "Kerala",
  postalCode: "682001",
  country: "India",
  phone: "9000000001",
  isDefault: false,
};

type AddressMutationCall = {
  op: "insert" | "update" | "delete" | "rpc";
  table?: string;
  values?: Record<string, unknown>;
  filters?: Array<{ column: string; value: unknown }>;
  rpcName?: string;
  rpcArgs?: Record<string, unknown>;
};

type ListQueryCall = {
  table: string;
  select: string | null;
  eq: Array<{ column: string; value: unknown }>;
  orders: Array<{ column: string; ascending: boolean }>;
};

function customerAddressesMutationStub(options: {
  calls: AddressMutationCall[];
  insertError?: { message: string; code?: string } | null;
  updateData?: { id: string } | null;
  updateError?: { message: string; code?: string } | null;
  deleteData?: { id: string } | null;
  deleteError?: { message: string; code?: string } | null;
  rpcError?: { message: string; code?: string } | null;
}) {
  return {
    from(table: string) {
      assert.equal(table, "customer_addresses");
      return {
        insert(values: Record<string, unknown>) {
          options.calls.push({ op: "insert", table, values: { ...values } });
          return Promise.resolve({ data: null, error: options.insertError ?? null });
        },
        update(values: Record<string, unknown>) {
          const filters: Array<{ column: string; value: unknown }> = [];
          const api = {
            eq(column: string, value: unknown) {
              filters.push({ column, value });
              return api;
            },
            select() {
              return api;
            },
            maybeSingle: async () => {
              options.calls.push({
                op: "update",
                table,
                values: { ...values },
                filters: [...filters],
              });
              return {
                data: options.updateData === undefined ? { id: ADDRESS_ID } : options.updateData,
                error: options.updateError ?? null,
              };
            },
          };
          return api;
        },
        delete() {
          const filters: Array<{ column: string; value: unknown }> = [];
          const api = {
            eq(column: string, value: unknown) {
              filters.push({ column, value });
              return api;
            },
            select() {
              return api;
            },
            maybeSingle: async () => {
              options.calls.push({
                op: "delete",
                table,
                filters: [...filters],
              });
              return {
                data: options.deleteData === undefined ? { id: ADDRESS_ID } : options.deleteData,
                error: options.deleteError ?? null,
              };
            },
          };
          return api;
        },
      };
    },
    async rpc(name: string, args: Record<string, unknown>) {
      options.calls.push({ op: "rpc", rpcName: name, rpcArgs: { ...args } });
      return { data: null, error: options.rpcError ?? null };
    },
  };
}

function listAddressesSupabaseStub(options: {
  data?: Array<Record<string, unknown>> | null;
  error?: { message: string } | null;
  calls: ListQueryCall[];
}) {
  const call: ListQueryCall = { table: "", select: null, eq: [], orders: [] };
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
      call.orders.push({ column, ascending: opts?.ascending !== false });
      if (call.orders.length >= 2) {
        options.calls.push({
          table: call.table,
          select: call.select,
          eq: [...call.eq],
          orders: [...call.orders],
        });
        return Promise.resolve({
          data: options.data === undefined ? [] : options.data,
          error: options.error ?? null,
        });
      }
      return api;
    },
  };
  return {
    from(table: string) {
      call.table = table;
      return api;
    },
  };
}

let createCustomerAddress: typeof import("../../app/account/addresses/actions.ts").createCustomerAddress;
let updateCustomerAddress: typeof import("../../app/account/addresses/actions.ts").updateCustomerAddress;
let deleteCustomerAddress: typeof import("../../app/account/addresses/actions.ts").deleteCustomerAddress;
let setDefaultCustomerAddress: typeof import("../../app/account/addresses/actions.ts").setDefaultCustomerAddress;
let listCustomerAddresses: typeof import("../../lib/queries/account.ts").listCustomerAddresses;

before(async () => {
  await enableStubs();
  ({
    createCustomerAddress,
    updateCustomerAddress,
    deleteCustomerAddress,
    setDefaultCustomerAddress,
  } = await import("../../app/account/addresses/actions.ts"));
  ({ listCustomerAddresses } = await import("../../lib/queries/account.ts"));
  await disableStubs();
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
});

// --- 1. Migration contract ---------------------------------------------------

test("customer_addresses migration creates owner-only RLS, one-default index, and set_default RPC", () => {
  const sql = readRepo(MIGRATION);

  assert.match(sql, /create table public\.customer_addresses/);
  assert.match(sql, /user_id uuid not null references auth\.users/);
  assert.match(sql, /is_default boolean not null default false/);
  assert.match(sql, /customer_addresses_phone_digits_chk/);
  assert.match(sql, /length\(regexp_replace\(phone, '\[\^0-9\]', '', 'g'\)\) >= 10/);
  assert.match(sql, /create unique index customer_addresses_one_default_per_user/);
  assert.match(sql, /where \(is_default\)/);
  assert.match(sql, /alter table public\.customer_addresses enable row level security/);

  assert.match(
    sql,
    /create policy customer_addresses_select_own on public\.customer_addresses\s+for select to authenticated\s+using \(\(select auth\.uid\(\)\) = user_id\)/,
  );
  assert.match(
    sql,
    /create policy customer_addresses_insert_own on public\.customer_addresses\s+for insert to authenticated\s+with check \(\(select auth\.uid\(\)\) = user_id\)/,
  );
  assert.match(
    sql,
    /create policy customer_addresses_update_own on public\.customer_addresses\s+for update to authenticated\s+using \(\(select auth\.uid\(\)\) = user_id\)\s+with check \(\(select auth\.uid\(\)\) = user_id\)/,
  );
  assert.match(
    sql,
    /create policy customer_addresses_delete_own on public\.customer_addresses\s+for delete to authenticated\s+using \(\(select auth\.uid\(\)\) = user_id\)/,
  );
  assert.equal(/to anon\b/i.test(sql), false, "anon must not receive a customer_addresses policy");
  assert.match(sql, /grant select, insert, update, delete on public\.customer_addresses to authenticated/);
  assert.match(sql, /revoke all on public\.customer_addresses from anon/);

  assert.match(sql, /create or replace function public\.set_default_customer_address\(p_address_id uuid\)/);
  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path = public, pg_temp/);
  assert.match(sql, /v_owner is distinct from v_uid/);
  assert.match(sql, /revoke all on function public\.set_default_customer_address\(uuid\) from public/);
  assert.match(sql, /revoke all on function public\.set_default_customer_address\(uuid\) from anon/);
  assert.match(sql, /grant execute on function public\.set_default_customer_address\(uuid\) to authenticated/);

  assert.match(sql, /customer_addresses_clear_other_defaults/);
  assert.match(sql, /set_customer_addresses_updated_at/);
  assert.match(sql, /revoke all on function public\.set_customer_addresses_updated_at\(\) from public/);
  assert.match(sql, /revoke all on function public\.customer_addresses_clear_other_defaults\(\) from public/);
  assert.equal(/create table public\.profiles/i.test(sql), false);
  assert.equal(/alter table public\.profiles/i.test(sql), false);
});

// --- 2. Auth / nav / page contracts -----------------------------------------

test("/account/addresses requires a session and the account nav links to it", () => {
  assert.equal(requiresSession("/account/addresses"), true);
  assert.equal(requiresSession("/account/addresses?edit=1"), true);

  const nav = readRepo("components/account/account-nav.tsx");
  assert.match(nav, /href:\s*["']\/account\/addresses["']/);
  assert.match(nav, /label:\s*["']Addresses["']/);

  const profile = readRepo("app/account/profile/page.tsx");
  assert.match(profile, /href=["']\/account\/addresses["']/);
  assert.match(profile, /Saved addresses/);
});

test("addresses page is session-gated, lists owner rows via session RLS, and wires create/edit/delete/set-default", () => {
  const page = readRepo("app/account/addresses/page.tsx");
  const layout = readRepo("app/account/layout.tsx");
  const actions = readRepo("app/account/addresses/actions.ts");

  // Layout (proxy + getOwnProfileFromSession) guards /account/*; page must not re-call requireProfile/getUser.
  assert.match(layout, /getOwnProfileFromSession/);
  assert.match(layout, /redirect\(loginPath\(["']\/account["']\)\)/);
  assert.equal(/requireProfile\s*\(\s*["'`]/m.test(page), false);
  assert.equal(/await\s+requireProfile\s*\(/.test(page), false);
  assert.equal(/supabase\.auth\.getUser|\.auth\.getUser\s*\(/.test(page), false);
  assert.match(page, /listCustomerAddressesFromSession\s*\(/);
  assert.match(page, /No saved addresses yet/);
  assert.match(page, /form action=\{setDefaultCustomerAddress\}/);
  assert.match(page, /form action=\{deleteCustomerAddress\}/);
  assert.match(page, /createCustomerAddress/);
  assert.match(page, /updateCustomerAddress/);
  assert.match(page, /Use as default delivery address/);
  assert.match(page, /at least 10 digits/);

  assert.match(actions, /"use server"/);
  assert.match(actions, /requireProfile\(["']\/account\/addresses["']\)/);
  assert.match(actions, /parseCustomerAddressCreateInput/);
  assert.match(actions, /parseCustomerAddressUpdateInput/);
  assert.match(actions, /customerAddressDeleteSchema/);
  assert.match(actions, /customerAddressSetDefaultSchema/);
  assert.match(actions, /from\(["']customer_addresses["']\)\.insert/);
  assert.match(actions, /rpc\(["']set_default_customer_address["']/);
  assert.match(actions, /\.eq\(["']user_id["'], profile\.id\)/);
  assert.match(actions, /revalidatePath\(["']\/account\/addresses["']\)/);
  assert.equal(actions.includes("createAdminClient"), false);
  assert.equal(actions.includes("createServiceClient"), false);
  assert.equal(/from ["']@\/lib\/supabase\/service["']/.test(actions), false);
});

// --- 3. Zod / phone validation ----------------------------------------------

test("customer address phone helpers require at least 10 digits after stripping non-digits", () => {
  assert.equal(customerAddressPhoneDigits("9000000001"), 10);
  assert.equal(customerAddressPhoneDigits("+91 90000 00002"), 12);
  assert.equal(customerAddressPhoneDigits("12345"), 5);
  assert.equal(isValidCustomerAddressPhone("9000000001"), true);
  assert.equal(isValidCustomerAddressPhone("+91 90000 00002"), true);
  assert.equal(isValidCustomerAddressPhone("123456789"), false);
  assert.equal(isValidCustomerAddressPhone(""), false);
});

test("customerAddressCreateSchema accepts a valid address and rejects short phones and blank fields", () => {
  const ok = customerAddressCreateSchema.safeParse(validAddress);
  assert.equal(ok.success, true);
  if (ok.success) {
    assert.equal(ok.data.label, "Home");
    assert.equal(ok.data.isDefault, false);
    assert.equal(ok.data.country, "India");
  }

  const withDefault = customerAddressCreateSchema.safeParse({ ...validAddress, isDefault: true });
  assert.equal(withDefault.success, true);
  if (withDefault.success) {
    assert.equal(withDefault.data.isDefault, true);
  }

  const shortPhone = customerAddressCreateSchema.safeParse({ ...validAddress, phone: "123456789" });
  assert.equal(shortPhone.success, false);
  if (!shortPhone.success) {
    assert.match(shortPhone.error.issues.map((issue) => issue.message).join(" "), /10 digits/);
  }

  assert.equal(customerAddressCreateSchema.safeParse({ ...validAddress, label: "   " }).success, false);
  assert.equal(customerAddressCreateSchema.safeParse({ ...validAddress, fullName: "A" }).success, false);
  assert.equal(customerAddressCreateSchema.safeParse({ ...validAddress, line1: "ab" }).success, false);
  assert.equal(customerAddressCreateSchema.safeParse({ ...validAddress, city: "A" }).success, false);
  assert.equal(customerAddressCreateSchema.safeParse({ ...validAddress, postalCode: "12" }).success, false);
  assert.equal(
    customerAddressCreateSchema.safeParse({ ...validAddress, label: "L".repeat(41) }).success,
    false,
  );
});

test("parseCustomerAddressCreateInput maps FormData checkbox values and defaults label/country", () => {
  const parsed = parseCustomerAddressCreateInput({
    fullName: " Buyer Test ",
    line1: " 12 Spice Lane ",
    city: "Kochi",
    region: "Kerala",
    postalCode: "682001",
    phone: "+91 90000 00001",
    isDefault: "on",
  });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.label, "Home");
    assert.equal(parsed.data.country, "India");
    assert.equal(parsed.data.fullName, "Buyer Test");
    assert.equal(parsed.data.line1, "12 Spice Lane");
    assert.equal(parsed.data.isDefault, true);
  }

  assert.equal(
    parseCustomerAddressCreateInput({
      ...validAddress,
      phone: "12345",
      isDefault: false,
    }).success,
    false,
  );
  assert.equal(
    parseCustomerAddressCreateInput({
      fullName: "Buyer",
      line1: "12 Spice Lane",
      city: "Kochi",
      region: "Kerala",
      postalCode: "682001",
      phone: "9000000001",
      isDefault: "false",
    }).success,
    true,
  );
  const unchecked = parseCustomerAddressCreateInput({
    fullName: "Buyer",
    line1: "12 Spice Lane",
    city: "Kochi",
    region: "Kerala",
    postalCode: "682001",
    phone: "9000000001",
  });
  assert.equal(unchecked.success, true);
  if (unchecked.success) {
    assert.equal(unchecked.data.isDefault, false);
  }
});

test("update/delete/set-default schemas require a uuid address id", () => {
  assert.equal(
    customerAddressUpdateSchema.safeParse({ ...validAddress, addressId: ADDRESS_ID }).success,
    true,
  );
  assert.equal(
    customerAddressUpdateSchema.safeParse({ ...validAddress, addressId: "not-a-uuid" }).success,
    false,
  );
  assert.equal(customerAddressDeleteSchema.safeParse({ addressId: ADDRESS_ID }).success, true);
  assert.equal(customerAddressDeleteSchema.safeParse({ addressId: "nope" }).success, false);
  assert.equal(customerAddressSetDefaultSchema.safeParse({ addressId: ADDRESS_ID }).success, true);
  assert.equal(customerAddressSetDefaultSchema.safeParse({}).success, false);

  const updateParsed = parseCustomerAddressUpdateInput({
    addressId: ADDRESS_ID,
    ...validAddress,
    isDefault: "true",
  });
  assert.equal(updateParsed.success, true);
  if (updateParsed.success) {
    assert.equal(updateParsed.data.addressId, ADDRESS_ID);
    assert.equal(updateParsed.data.isDefault, true);
  }
  assert.equal(
    parseCustomerAddressUpdateInput({
      addressId: "bad",
      ...validAddress,
    }).success,
    false,
  );
});

// --- 4. listCustomerAddresses mapping ---------------------------------------

test("listCustomerAddresses maps rows, filters by user id, and orders default then newest", async () => {
  const calls: ListQueryCall[] = [];
  featureGlob().__featureTest = {
    supabase: listAddressesSupabaseStub({
      data: [
        {
          id: ADDRESS_ID,
          label: "Home",
          full_name: "Buyer Test",
          line1: "12 Spice Lane",
          city: "Kochi",
          region: "Kerala",
          postal_code: "682001",
          country: "India",
          phone: "9000000001",
          is_default: true,
          created_at: "2026-12-24T10:00:00.000Z",
          updated_at: "2026-12-24T11:00:00.000Z",
        },
      ],
      calls,
    }),
  };

  const rows = await listCustomerAddresses(USER_ID);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], {
    id: ADDRESS_ID,
    label: "Home",
    fullName: "Buyer Test",
    line1: "12 Spice Lane",
    city: "Kochi",
    region: "Kerala",
    postalCode: "682001",
    country: "India",
    phone: "9000000001",
    isDefault: true,
    createdAt: "2026-12-24T10:00:00.000Z",
    updatedAt: "2026-12-24T11:00:00.000Z",
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.table, "customer_addresses");
  assert.equal(calls[0]?.eq[0]?.column, "user_id");
  assert.equal(calls[0]?.eq[0]?.value, USER_ID);
  assert.deepEqual(calls[0]?.orders, [
    { column: "is_default", ascending: false },
    { column: "created_at", ascending: false },
  ]);
});

test("listCustomerAddresses throws when the query fails", async () => {
  const calls: ListQueryCall[] = [];
  featureGlob().__featureTest = {
    supabase: listAddressesSupabaseStub({
      data: null,
      error: { message: "permission denied for table customer_addresses" },
      calls,
    }),
  };

  await assert.rejects(() => listCustomerAddresses(USER_ID), /permission denied for table customer_addresses/);
  assert.equal(calls.length, 1);
});

// --- 5. Server action behavior ----------------------------------------------

test("createCustomerAddress inserts for the signed-in owner and notices success", async () => {
  const calls: AddressMutationCall[] = [];
  const revalidateCalls: string[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer", email: "buyer@example.com", full_name: "Buyer" },
    supabase: customerAddressesMutationStub({ calls }),
    calls: revalidateCalls,
  };

  const form = new FormData();
  form.set("label", "Studio");
  form.set("fullName", "Buyer Test");
  form.set("line1", "12 Spice Lane");
  form.set("city", "Kochi");
  form.set("region", "Kerala");
  form.set("postalCode", "682001");
  form.set("country", "India");
  form.set("phone", "9000000001");
  form.set("isDefault", "on");

  await enableStubs();
  try {
    const digest = await catchRedirect(() => createCustomerAddress(form));
    assert.match(digest, /Address(\+|%20| )saved/);
  } finally {
    await disableStubs();
  }

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.op, "insert");
  assert.deepEqual(calls[0]?.values, {
    user_id: USER_ID,
    label: "Studio",
    full_name: "Buyer Test",
    line1: "12 Spice Lane",
    city: "Kochi",
    region: "Kerala",
    postal_code: "682001",
    country: "India",
    phone: "9000000001",
    is_default: true,
  });
  assert.ok(revalidateCalls.includes("revalidatePath:/account/addresses"));
  assert.ok(revalidateCalls.includes("revalidatePath:/account/profile"));
  assert.ok(revalidateCalls.includes("revalidatePath:/account"));
});

test("createCustomerAddress rejects a short phone without inserting", async () => {
  const calls: AddressMutationCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    supabase: customerAddressesMutationStub({ calls }),
    calls: [],
  };

  const form = new FormData();
  form.set("fullName", "Buyer Test");
  form.set("line1", "12 Spice Lane");
  form.set("city", "Kochi");
  form.set("region", "Kerala");
  form.set("postalCode", "682001");
  form.set("phone", "12345");

  await enableStubs();
  try {
    const digest = await catchRedirect(() => createCustomerAddress(form));
    assert.match(digest, /10(\+|%20| )digits|notice=/);
  } finally {
    await disableStubs();
  }
  assert.equal(calls.length, 0);
});

test("createCustomerAddress surfaces a database error notice without claiming success", async () => {
  const calls: AddressMutationCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    supabase: customerAddressesMutationStub({
      calls,
      insertError: { message: "duplicate key value", code: "23505" },
    }),
    calls: [],
  };

  const form = new FormData();
  form.set("fullName", "Buyer Test");
  form.set("line1", "12 Spice Lane");
  form.set("city", "Kochi");
  form.set("region", "Kerala");
  form.set("postalCode", "682001");
  form.set("phone", "9000000001");

  await enableStubs();
  try {
    const digest = await catchRedirect(() => createCustomerAddress(form));
    assert.match(digest, /already(\+|%20| )exists|notice=/);
  } finally {
    await disableStubs();
  }
  assert.equal(calls.length, 1);
});

test("updateCustomerAddress scopes the update to id + owner user_id", async () => {
  const calls: AddressMutationCall[] = [];
  const revalidateCalls: string[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    supabase: customerAddressesMutationStub({ calls }),
    calls: revalidateCalls,
  };

  const form = new FormData();
  form.set("addressId", ADDRESS_ID);
  form.set("label", "Office");
  form.set("fullName", "Buyer Test");
  form.set("line1", "99 Garden Road");
  form.set("city", "Kochi");
  form.set("region", "Kerala");
  form.set("postalCode", "682002");
  form.set("country", "India");
  form.set("phone", "9000000002");

  await enableStubs();
  try {
    const digest = await catchRedirect(() => updateCustomerAddress(form));
    assert.match(digest, /Address(\+|%20| )updated/);
  } finally {
    await disableStubs();
  }

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.op, "update");
  assert.deepEqual(calls[0]?.values, {
    label: "Office",
    full_name: "Buyer Test",
    line1: "99 Garden Road",
    city: "Kochi",
    region: "Kerala",
    postal_code: "682002",
    country: "India",
    phone: "9000000002",
    is_default: false,
  });
  assert.deepEqual(calls[0]?.filters, [
    { column: "id", value: ADDRESS_ID },
    { column: "user_id", value: USER_ID },
  ]);
  assert.ok(revalidateCalls.includes("revalidatePath:/account/addresses"));
});

test("updateCustomerAddress notices when the owner-scoped row is missing", async () => {
  const calls: AddressMutationCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    supabase: customerAddressesMutationStub({ calls, updateData: null }),
    calls: [],
  };

  const form = new FormData();
  form.set("addressId", OTHER_ADDRESS_ID);
  form.set("fullName", "Buyer Test");
  form.set("line1", "12 Spice Lane");
  form.set("city", "Kochi");
  form.set("region", "Kerala");
  form.set("postalCode", "682001");
  form.set("phone", "9000000001");

  await enableStubs();
  try {
    const digest = await catchRedirect(() => updateCustomerAddress(form));
    assert.match(digest, /could(\+|%20| )not(\+|%20| )be(\+|%20| )found/);
  } finally {
    await disableStubs();
  }
  assert.equal(calls.length, 1);
});

test("deleteCustomerAddress deletes only the owner's address id", async () => {
  const calls: AddressMutationCall[] = [];
  const revalidateCalls: string[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    supabase: customerAddressesMutationStub({ calls }),
    calls: revalidateCalls,
  };

  const form = new FormData();
  form.set("addressId", ADDRESS_ID);

  await enableStubs();
  try {
    const digest = await catchRedirect(() => deleteCustomerAddress(form));
    assert.match(digest, /Address(\+|%20| )removed/);
  } finally {
    await disableStubs();
  }

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.op, "delete");
  assert.deepEqual(calls[0]?.filters, [
    { column: "id", value: ADDRESS_ID },
    { column: "user_id", value: USER_ID },
  ]);
  assert.ok(revalidateCalls.includes("revalidatePath:/account/addresses"));
});

test("deleteCustomerAddress rejects an invalid id without deleting", async () => {
  const calls: AddressMutationCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    supabase: customerAddressesMutationStub({ calls }),
    calls: [],
  };

  const form = new FormData();
  form.set("addressId", "not-a-uuid");

  await enableStubs();
  try {
    const digest = await catchRedirect(() => deleteCustomerAddress(form));
    assert.match(digest, /notice=/);
  } finally {
    await disableStubs();
  }
  assert.equal(calls.length, 0);
});

test("setDefaultCustomerAddress calls the ownership RPC and notices success", async () => {
  const calls: AddressMutationCall[] = [];
  const revalidateCalls: string[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    supabase: customerAddressesMutationStub({ calls }),
    calls: revalidateCalls,
  };

  const form = new FormData();
  form.set("addressId", ADDRESS_ID);

  await enableStubs();
  try {
    const digest = await catchRedirect(() => setDefaultCustomerAddress(form));
    assert.match(digest, /Default(\+|%20| )address(\+|%20| )updated/);
  } finally {
    await disableStubs();
  }

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.op, "rpc");
  assert.equal(calls[0]?.rpcName, "set_default_customer_address");
  assert.deepEqual(calls[0]?.rpcArgs, { p_address_id: ADDRESS_ID });
  assert.ok(revalidateCalls.includes("revalidatePath:/account/addresses"));
});

test("setDefaultCustomerAddress surfaces an RPC ownership failure", async () => {
  const calls: AddressMutationCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    supabase: customerAddressesMutationStub({
      calls,
      rpcError: { message: "Address not found", code: "P0001" },
    }),
    calls: [],
  };

  const form = new FormData();
  form.set("addressId", OTHER_ADDRESS_ID);

  await enableStubs();
  try {
    const digest = await catchRedirect(() => setDefaultCustomerAddress(form));
    assert.match(digest, /Address(\+|%20| )not(\+|%20| )found/);
  } finally {
    await disableStubs();
  }
  assert.equal(calls.length, 1);
});
