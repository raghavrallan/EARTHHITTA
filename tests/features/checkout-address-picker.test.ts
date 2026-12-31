// feature: checkout-address-picker
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import type { CustomerAddress } from "../../lib/queries/account.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestBag = {
  __featureTest?: {
    profile?: { id: string; role: string; email?: string; full_name?: string };
    chargesCard?: boolean;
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

async function catchRedirect(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
    assert.fail("expected redirect");
  } catch (error) {
    assert.ok(error instanceof Error);
    return String((error as { digest?: string }).digest ?? error.message);
  }
}

const USER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const HOME_ID = "11111111-1111-4111-8111-111111111111";
const OFFICE_ID = "22222222-2222-4222-8222-222222222222";
const ORDER_ID = "33333333-3333-4333-8333-333333333333";

const homeAddress: CustomerAddress = {
  id: HOME_ID,
  label: "Home",
  fullName: "Buyer Home",
  line1: "12 Spice Lane",
  city: "Kochi",
  region: "Kerala",
  postalCode: "682001",
  country: "India",
  phone: "9000000001",
  isDefault: true,
  createdAt: "2026-12-20T10:00:00.000Z",
  updatedAt: "2026-12-20T10:00:00.000Z",
};

const officeAddress: CustomerAddress = {
  id: OFFICE_ID,
  label: "Office",
  fullName: "Buyer Office",
  line1: "99 Garden Road",
  city: "Mumbai",
  region: "MH",
  postalCode: "400001",
  country: "India",
  phone: "9000000002",
  isDefault: false,
  createdAt: "2026-12-22T10:00:00.000Z",
  updatedAt: "2026-12-22T10:00:00.000Z",
};

type ListQueryCall = {
  table: string;
  select: string | null;
  eq: Array<{ column: string; value: unknown }>;
  orders: Array<{ column: string; ascending: boolean }>;
};

type PlaceOrderRpcCall = {
  name: string;
  args: Record<string, unknown>;
};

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

function placeOrderSupabaseStub(options: {
  orderId: string;
  rpcCalls: PlaceOrderRpcCall[];
  quoteItemCount?: number;
}) {
  return {
    async rpc(name: string, args?: Record<string, unknown>) {
      options.rpcCalls.push({ name, args: args ? { ...args } : {} });
      if (name === "cart_quote") {
        return { data: [{ item_count: options.quoteItemCount ?? 1 }], error: null };
      }
      if (name === "place_order") {
        return { data: options.orderId, error: null };
      }
      throw new Error(`unexpected rpc ${name}`);
    },
    from() {
      throw new Error("place_order stub should not read tables when chargesCard is false");
    },
  };
}

/**
 * Load the non-exported picker helpers from checkout-form.tsx so tests exercise
 * the real selection/prefill logic without exporting app symbols.
 */
function loadPickerHelpersFromSource(): {
  NEW_ADDRESS: string;
  initialSelection: (addresses: CustomerAddress[]) => string;
  shippingDefaults: (
    selection: string,
    addresses: CustomerAddress[],
    defaultName: string,
  ) => {
    fullName: string;
    line1: string;
    city: string;
    region: string;
    postalCode: string;
    country: string;
    phone: string;
  };
  addressSummary: (address: CustomerAddress) => string;
} {
  const source = readRepo("components/storefront/checkout-form.tsx");
  const start = source.indexOf("function initialSelection");
  const end = source.indexOf("export function CheckoutForm");
  assert.ok(start >= 0 && end > start, "picker helpers missing from checkout-form.tsx");

  let chunk = `const NEW_ADDRESS = "new";\n${source.slice(start, end)}`;
  chunk = chunk
    .replace(/: CustomerAddress\[\]/g, "")
    .replace(/: CustomerAddress/g, "")
    .replace(/: ShippingDefaults/g, "")
    .replace(/: string/g, "");

  return new Function(`${chunk}\nreturn { NEW_ADDRESS, initialSelection, shippingDefaults, addressSummary };`)();
}

/** Cart/checkout page contract: empty when signed out or when list fails. */
async function loadSavedAddresses(
  userId: string | undefined,
  listFn: (userId: string) => Promise<CustomerAddress[]>,
): Promise<CustomerAddress[]> {
  if (!userId) return [];
  try {
    return await listFn(userId);
  } catch {
    return [];
  }
}

let listCustomerAddresses: typeof import("../../lib/queries/account.ts").listCustomerAddresses;
let placeOrder: typeof import("../../app/checkout/actions.ts").placeOrder;
let pickerHelpers: ReturnType<typeof loadPickerHelpersFromSource>;

before(async () => {
  pickerHelpers = loadPickerHelpersFromSource();
  await enableStubs();
  ({ listCustomerAddresses } = await import("../../lib/queries/account.ts"));
  ({ placeOrder } = await import("../../app/checkout/actions.ts"));
  await disableStubs();
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
});

// --- 1. Page load wiring -----------------------------------------------------

test("checkout and cart pages load owner addresses with failure-safe empty fallbacks", () => {
  const checkout = readRepo("app/checkout/page.tsx");
  const cart = readRepo("app/cart/page.tsx");

  // Checkout still gates with requireProfile and loads addresses by profile.id.
  assert.match(checkout, /requireProfile\(["']\/checkout["']\)/);
  assert.match(checkout, /listCustomerAddresses/);
  assert.match(checkout, /loadSavedAddresses\(profile\.id\)/);
  assert.match(checkout, /savedAddresses=\{savedAddresses\}/);
  assert.match(checkout, /async function loadSavedAddresses/);
  assert.match(checkout, /try\s*\{[\s\S]*listCustomerAddresses\(userId\)[\s\S]*\}\s*catch\s*\{[\s\S]*return\s*\[\];/);

  // Cart is behind the proxy session gate + SessionChrome; session-RLS helper, no page-level getUser/requireProfile.
  assert.match(cart, /listCustomerAddressesFromSession/);
  assert.match(cart, /getOwnProfileFromSession/);
  assert.match(cart, /getCartFromSession/);
  assert.equal(/requireProfile\s*\(\s*["'`]/m.test(cart), false);
  assert.equal(/await\s+requireProfile\s*\(/.test(cart), false);
  assert.equal(/supabase\.auth\.getUser|\.auth\.getUser\s*\(/.test(cart), false);
  assert.match(cart, /async function loadSavedAddresses\s*\(\s*\)/);
  assert.match(cart, /savedAddresses=\{savedAddresses\}/);
  assert.match(cart, /try\s*\{[\s\S]*listCustomerAddressesFromSession\(\)[\s\S]*\}\s*catch\s*\{[\s\S]*return\s*\[\];/);
  assert.match(cart, /minimumCents\s*=\s*19900/);
});

test("loadSavedAddresses contract returns [] when signed out or when the query fails", async () => {
  const rows = [homeAddress, officeAddress];
  assert.deepEqual(await loadSavedAddresses(undefined, async () => rows), []);

  assert.deepEqual(
    await loadSavedAddresses(USER_ID, async (userId) => {
      assert.equal(userId, USER_ID);
      return rows;
    }),
    rows,
  );

  assert.deepEqual(
    await loadSavedAddresses(USER_ID, async () => {
      throw new Error("permission denied for table customer_addresses");
    }),
    [],
  );
});

// --- 2. listCustomerAddresses (default first, then newest) -------------------

test("listCustomerAddresses filters by owner and orders default first then newest", async () => {
  const calls: ListQueryCall[] = [];
  featureGlob().__featureTest = {
    supabase: listAddressesSupabaseStub({
      data: [
        {
          id: HOME_ID,
          label: "Home",
          full_name: "Buyer Home",
          line1: "12 Spice Lane",
          city: "Kochi",
          region: "Kerala",
          postal_code: "682001",
          country: "India",
          phone: "9000000001",
          is_default: true,
          created_at: "2026-12-20T10:00:00.000Z",
          updated_at: "2026-12-20T10:00:00.000Z",
        },
        {
          id: OFFICE_ID,
          label: "Office",
          full_name: "Buyer Office",
          line1: "99 Garden Road",
          city: "Mumbai",
          region: "MH",
          postal_code: "400001",
          country: "India",
          phone: "9000000002",
          is_default: false,
          created_at: "2026-12-22T10:00:00.000Z",
          updated_at: "2026-12-22T10:00:00.000Z",
        },
      ],
      calls,
    }),
  };

  const mapped = await listCustomerAddresses(USER_ID);
  assert.equal(mapped.length, 2);
  assert.equal(mapped[0]?.id, HOME_ID);
  assert.equal(mapped[0]?.isDefault, true);
  assert.equal(mapped[0]?.fullName, "Buyer Home");
  assert.equal(mapped[0]?.postalCode, "682001");
  assert.equal(mapped[1]?.id, OFFICE_ID);
  assert.equal(mapped[1]?.isDefault, false);

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.table, "customer_addresses");
  assert.equal(calls[0]?.eq[0]?.column, "user_id");
  assert.equal(calls[0]?.eq[0]?.value, USER_ID);
  assert.deepEqual(calls[0]?.orders, [
    { column: "is_default", ascending: false },
    { column: "created_at", ascending: false },
  ]);
});

test("listCustomerAddresses throws when the address query fails so pages can catch to []", async () => {
  const calls: ListQueryCall[] = [];
  featureGlob().__featureTest = {
    supabase: listAddressesSupabaseStub({
      data: null,
      error: { message: "permission denied for table customer_addresses" },
      calls,
    }),
  };

  await assert.rejects(
    () => listCustomerAddresses(USER_ID),
    /permission denied for table customer_addresses/,
  );
  assert.equal(calls.length, 1);
});

// --- 3. Picker helpers (auto-select + prefill) -------------------------------

test("initialSelection prefers the default address, else the first, else new", () => {
  const { NEW_ADDRESS, initialSelection } = pickerHelpers;
  assert.equal(NEW_ADDRESS, "new");
  assert.equal(initialSelection([]), NEW_ADDRESS);
  assert.equal(initialSelection([homeAddress, officeAddress]), HOME_ID);
  assert.equal(initialSelection([officeAddress, homeAddress]), HOME_ID);
  assert.equal(initialSelection([officeAddress]), OFFICE_ID);
});

test("shippingDefaults prefills every shipping field from the selected address", () => {
  const { NEW_ADDRESS, shippingDefaults } = pickerHelpers;

  assert.deepEqual(shippingDefaults(HOME_ID, [homeAddress, officeAddress], "Profile Name"), {
    fullName: "Buyer Home",
    line1: "12 Spice Lane",
    city: "Kochi",
    region: "Kerala",
    postalCode: "682001",
    country: "India",
    phone: "9000000001",
  });

  assert.deepEqual(shippingDefaults(OFFICE_ID, [homeAddress, officeAddress], "Profile Name"), {
    fullName: "Buyer Office",
    line1: "99 Garden Road",
    city: "Mumbai",
    region: "MH",
    postalCode: "400001",
    country: "India",
    phone: "9000000002",
  });

  assert.deepEqual(shippingDefaults(NEW_ADDRESS, [homeAddress], "Profile Name"), {
    fullName: "Profile Name",
    line1: "",
    city: "",
    region: "",
    postalCode: "",
    country: "",
    phone: "",
  });

  assert.deepEqual(shippingDefaults("missing-id", [homeAddress], "Profile Name"), {
    fullName: "Profile Name",
    line1: "",
    city: "",
    region: "",
    postalCode: "",
    country: "",
    phone: "",
  });
});

test("addressSummary formats line1, city, region, and postal code", () => {
  assert.equal(
    pickerHelpers.addressSummary(homeAddress),
    "12 Spice Lane, Kochi, Kerala 682001",
  );
  assert.equal(
    pickerHelpers.addressSummary(officeAddress),
    "99 Garden Road, Mumbai, MH 400001",
  );
});

// --- 4. CheckoutForm picker UI + edit-before-submit wiring -------------------

test("CheckoutForm auto-selects, prefills, remounts on switch, and links to /account/addresses", () => {
  const form = readRepo("components/storefront/checkout-form.tsx");

  assert.match(form, /savedAddresses\s*=\s*\[\]/);
  assert.match(form, /useState\(\(\)\s*=>\s*initialSelection\(savedAddresses\)\)/);
  assert.match(form, /shippingDefaults\(selection,\s*savedAddresses,\s*defaultName\)/);
  assert.match(form, /showPicker\s*=\s*savedAddresses\.length\s*>\s*0/);
  assert.match(form, /const NEW_ADDRESS\s*=\s*["']new["']/);
  assert.match(form, /Enter a new address/);
  assert.match(form, /href=["']\/account\/addresses["']/);
  assert.match(form, /Manage saved addresses/);
  assert.match(form, /role=["']radiogroup["']/);
  assert.match(form, /aria-label=["']Saved address["']/);

  assert.match(form, /function selectAddress\(next:\s*string\)/);
  assert.match(form, /setFieldsKey\(\(key\)\s*=>\s*key\s*\+\s*1\)/);
  assert.match(form, /key=\{fieldsKey\}/);

  assert.match(form, /defaultValue=\{defaults\.fullName\}/);
  assert.match(form, /defaultValue=\{defaults\.line1\}/);
  assert.match(form, /defaultValue=\{defaults\.city\}/);
  assert.match(form, /defaultValue=\{defaults\.region\}/);
  assert.match(form, /defaultValue=\{defaults\.postalCode\}/);
  assert.match(form, /defaultValue=\{defaults\.country\}/);
  assert.match(form, /defaultValue=\{defaults\.phone\}/);

  // Uncontrolled defaults: edits before submit stay in the DOM until fields remount.
  assert.equal(form.includes("value={defaults."), false);
  assert.equal(/\bvalue=\{defaults\./.test(form), false);
  assert.match(form, /name=["']fullName["']/);
  assert.match(form, /name=["']line1["']/);
  assert.match(form, /name=["']city["']/);
  assert.match(form, /name=["']region["']/);
  assert.match(form, /name=["']postalCode["']/);
  assert.match(form, /name=["']country["']/);
  assert.match(form, /name=["']phone["']/);
  assert.match(form, /name=["']idempotencyKey["']/);

  assert.equal(form.includes("address_id"), false);
  assert.equal(form.includes("addressId"), false);
  assert.equal(form.includes("p_address_id"), false);
  assert.match(form, /placeOrder/);
});

test("CheckoutForm keeps picker hidden when no saved addresses and still offers manage link", () => {
  const form = readRepo("components/storefront/checkout-form.tsx");
  assert.match(form, /showPicker\s*\?\s*\(/);
  assert.match(
    form,
    /:\s*\(\s*<p>\s*<Link[\s\S]*href=["']\/account\/addresses["'][\s\S]*Manage saved addresses/,
  );
});

// --- 5. place_order still takes a plain-text shipping snapshot ---------------

test("placeOrder submits edited plain-text shipping fields into place_order with no address FK", async () => {
  const rpcCalls: PlaceOrderRpcCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer", email: "buyer@example.com", full_name: "Buyer Home" },
    chargesCard: false,
    supabase: placeOrderSupabaseStub({ orderId: ORDER_ID, rpcCalls }),
    calls: [],
  };

  const form = new FormData();
  // Edited snapshot (differs from homeAddress) — picker must not force the saved row.
  form.set("fullName", "Buyer Edited");
  form.set("line1", "7 Edited Street");
  form.set("city", "Bengaluru");
  form.set("region", "KA");
  form.set("postalCode", "560001");
  form.set("country", "India");
  form.set("phone", "9888888888");
  form.set("idempotencyKey", "idem-checkout-address-picker-edit");
  // Even if a client wrongly sent an address id, placeOrder must ignore it.
  form.set("addressId", HOME_ID);
  form.set("address_id", HOME_ID);

  await enableStubs();
  try {
    const digest = await catchRedirect(() => placeOrder({ status: "idle", message: "" }, form));
    assert.match(digest, new RegExp(ORDER_ID));
  } finally {
    await disableStubs();
  }

  const place = rpcCalls.find((call) => call.name === "place_order");
  assert.ok(place, "place_order rpc was not called");
  assert.deepEqual(place.args, {
    p_full_name: "Buyer Edited",
    p_line1: "7 Edited Street",
    p_city: "Bengaluru",
    p_region: "KA",
    p_postal_code: "560001",
    p_country: "India",
    p_phone: "9888888888",
    p_idempotency_key: "idem-checkout-address-picker-edit",
  });
  assert.equal("p_address_id" in place.args, false);
  assert.equal("address_id" in place.args, false);
  assert.equal("addressId" in place.args, false);
});

test("placeOrder still validates the shipping snapshot and rejects a short phone without calling place_order", async () => {
  const rpcCalls: PlaceOrderRpcCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    chargesCard: false,
    supabase: placeOrderSupabaseStub({ orderId: ORDER_ID, rpcCalls }),
    calls: [],
  };

  const form = new FormData();
  form.set("fullName", "Buyer Home");
  form.set("line1", "12 Spice Lane");
  form.set("city", "Kochi");
  form.set("region", "Kerala");
  form.set("postalCode", "682001");
  form.set("country", "India");
  form.set("phone", "12345");
  form.set("idempotencyKey", "idem-checkout-address-picker-short-phone");

  await enableStubs();
  try {
    const result = await placeOrder({ status: "idle", message: "" }, form);
    assert.equal(result.status, "error");
    assert.match(result.message ?? "", /10 digits|phone|Complete the address/i);
  } finally {
    await disableStubs();
  }

  assert.equal(rpcCalls.some((call) => call.name === "place_order"), false);
});

test("checkout actions still parse plain address fields and call place_order without an address FK", () => {
  const actions = readRepo("app/checkout/actions.ts");
  assert.match(actions, /addressSchema\.safeParse/);
  assert.match(actions, /textField\(formData,\s*["']fullName["']\)/);
  assert.match(actions, /textField\(formData,\s*["']line1["']\)/);
  assert.match(actions, /textField\(formData,\s*["']city["']\)/);
  assert.match(actions, /textField\(formData,\s*["']region["']\)/);
  assert.match(actions, /textField\(formData,\s*["']postalCode["']\)/);
  assert.match(actions, /textField\(formData,\s*["']country["']\)/);
  assert.match(actions, /textField\(formData,\s*["']phone["']\)/);
  assert.match(actions, /rpc\(\s*["']place_order["']/);
  assert.match(actions, /p_full_name:\s*parsed\.data\.fullName/);
  assert.match(actions, /p_line1:\s*parsed\.data\.line1/);
  assert.match(actions, /p_postal_code:\s*parsed\.data\.postalCode/);
  assert.match(actions, /p_idempotency_key:/);
  assert.equal(actions.includes("p_address_id"), false);
  assert.equal(actions.includes("address_id"), false);
  assert.equal(actions.includes("addressId"), false);
});

test("₹199 minimum and stock-reservation messaging stay on the checkout path", () => {
  const cart = readRepo("app/cart/page.tsx");
  const form = readRepo("components/storefront/checkout-form.tsx");
  const actions = readRepo("app/checkout/actions.ts");

  assert.match(cart, /minimumCents\s*=\s*19900/);
  assert.match(form, /reserves stock|stock is reserved/i);
  assert.match(actions, /stock is reserved/);
});
