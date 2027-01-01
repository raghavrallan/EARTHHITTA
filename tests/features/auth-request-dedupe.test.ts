// feature: auth-request-dedupe
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import {
  adminPath,
  requiresSession,
  roleMayEnterDesk,
} from "../../lib/navigation.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestGlob = {
  __featureTest?: {
    profile?: { id: string; role: string; email?: string; full_name?: string };
    supabase?: unknown;
    serviceClient?: unknown;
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

/** Enable stubs, run the body, and always disable — even when an assert throws. */
async function withStubs(run: () => Promise<void>) {
  await enableStubs();
  try {
    await run();
  } finally {
    await disableStubs();
  }
}

const envKeys = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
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
}

snapshotEnv();

afterEach(async () => {
  delete featureGlob().__featureTest;
  restoreEnv();
  await disableStubs();
});

const ADMIN_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const CUSTOMER_ID = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";
const ADMIN_ORDER_ID = "11111111-1111-4111-8111-111111111111";
const CUSTOMER_ORDER_ID = "22222222-2222-4222-8222-222222222222";
const ADMIN_REVIEW_ID = "33333333-3333-4333-8333-333333333333";
const CUSTOMER_REVIEW_ID = "44444444-4444-4444-8444-444444444444";
const PRODUCT_ID = "b0000000-0000-4000-8000-000000000004";
const ADMIN_ADDRESS_ID = "55555555-5555-4555-8555-555555555555";
const CUSTOMER_ADDRESS_ID = "66666666-6666-4666-8666-666666666666";
const ADMIN_WISHLIST_ID = "77777777-7777-4777-8777-777777777777";
const CUSTOMER_WISHLIST_ID = "88888888-8888-4888-8888-888888888888";
const ADMIN_RETURN_ID = "99999999-9999-4999-8999-999999999999";
const CUSTOMER_RETURN_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

type EqFilter = { column: string; value: unknown };
type QueryCall = {
  table: string;
  eqs: EqFilter[];
  limit?: number;
  usedLimitWithoutIdEq?: boolean;
};

type SessionOptions = {
  userId: string | null;
  track: {
    getSessionCalls: number;
    getUserCalls: number;
    fromCalls: string[];
    queries: QueryCall[];
    rpcCalls: Array<{ name: string; args: Record<string, unknown> }>;
  };
};

/**
 * Cookie-session client stub. Rows for both admin and customer are present so a
 * missing own-id filter (RLS `or is_admin()` style) would leak customer rows.
 * Intended helpers must `.eq` the session user id from `getSession()`.
 */
function sessionScopedSupabase(options: SessionOptions) {
  const { userId, track } = options;

  // Customer first on purpose: an unfiltered limit(1) / maybeSingle must not
  // accidentally return the admin row (that was the #176 admin /account leak).
  const profiles = [
    {
      id: CUSTOMER_ID,
      email: "buyer@example.com",
      full_name: "Buyer Customer",
      role: "customer",
      created_at: new Date(Date.now() - 172_800_000).toISOString(),
    },
    {
      id: ADMIN_ID,
      email: "admin@example.com",
      full_name: "Desk Admin",
      role: "admin",
      created_at: new Date(Date.now() - 86_400_000).toISOString(),
    },
  ];

  const orderBase = (id: string, owner: string) => ({
    id,
    user_id: owner,
    status: "placed",
    total_cents: 19_900,
    subtotal_cents: 19_900,
    shipping_cents: 0,
    tax_cents: 0,
    created_at: new Date(Date.now() - 3_600_000).toISOString(),
    full_name: owner === ADMIN_ID ? "Desk Admin" : "Buyer Customer",
    line1: "12 Spice Lane",
    city: "Kochi",
    region: "Kerala",
    postal_code: "682001",
    country: "India",
    phone: "9000000001",
    payment_status: "paid",
    expired_at: null,
    razorpay_order_id: null,
    returned_at: null,
    order_items: [
      {
        name: "Mindful Herbal Tea",
        quantity: 1,
        unit_price_cents: 19_900,
        products: {
          slug: "mindful-herbal-tea",
          image_url: "https://example.com/tea.png",
          image_alt: "Tea",
          summary: "Evening tin",
        },
      },
    ],
  });

  const orders = [orderBase(ADMIN_ORDER_ID, ADMIN_ID), orderBase(CUSTOMER_ORDER_ID, CUSTOMER_ID)];

  const reviews = [
    {
      id: ADMIN_REVIEW_ID,
      user_id: ADMIN_ID,
      product_id: PRODUCT_ID,
      rating: 5,
      body: "Admin's own tin note",
      created_at: new Date(Date.now() - 7_200_000).toISOString(),
      products: { name: "Mindful Herbal Tea", slug: "mindful-herbal-tea" },
    },
    {
      id: CUSTOMER_REVIEW_ID,
      user_id: CUSTOMER_ID,
      product_id: PRODUCT_ID,
      rating: 4,
      body: "Customer's tin note",
      created_at: new Date(Date.now() - 10_800_000).toISOString(),
      products: { name: "Mindful Herbal Tea", slug: "mindful-herbal-tea" },
    },
  ];

  const addresses = [
    {
      id: ADMIN_ADDRESS_ID,
      user_id: ADMIN_ID,
      label: "Desk",
      full_name: "Desk Admin",
      line1: "1 Admin Road",
      city: "Kochi",
      region: "Kerala",
      postal_code: "682001",
      country: "India",
      phone: "9000000099",
      is_default: true,
      created_at: new Date(Date.now() - 86_400_000).toISOString(),
      updated_at: new Date(Date.now() - 86_400_000).toISOString(),
    },
    {
      id: CUSTOMER_ADDRESS_ID,
      user_id: CUSTOMER_ID,
      label: "Home",
      full_name: "Buyer Customer",
      line1: "12 Spice Lane",
      city: "Kochi",
      region: "Kerala",
      postal_code: "682001",
      country: "India",
      phone: "9000000001",
      is_default: true,
      created_at: new Date(Date.now() - 86_400_000).toISOString(),
      updated_at: new Date(Date.now() - 86_400_000).toISOString(),
    },
  ];

  const wishlist = [
    {
      id: ADMIN_WISHLIST_ID,
      user_id: ADMIN_ID,
      product_id: PRODUCT_ID,
      created_at: new Date(Date.now() - 86_400_000).toISOString(),
      products: {
        id: PRODUCT_ID,
        name: "Mindful Herbal Tea",
        slug: "mindful-herbal-tea",
        price_cents: 19_900,
        image_url: "https://example.com/tea.png",
        image_alt: "Tea",
        stock: 12,
        published: true,
      },
    },
    {
      id: CUSTOMER_WISHLIST_ID,
      user_id: CUSTOMER_ID,
      product_id: PRODUCT_ID,
      created_at: new Date(Date.now() - 86_400_000).toISOString(),
      products: {
        id: PRODUCT_ID,
        name: "Mindful Herbal Tea",
        slug: "mindful-herbal-tea",
        price_cents: 19_900,
        image_url: "https://example.com/tea.png",
        image_alt: "Tea",
        stock: 12,
        published: true,
      },
    },
  ];

  const returns = [
    {
      id: ADMIN_RETURN_ID,
      user_id: ADMIN_ID,
      order_id: ADMIN_ORDER_ID,
      reason: "Admin return",
      status: "open",
      admin_note: null,
      created_at: new Date(Date.now() - 86_400_000).toISOString(),
      updated_at: new Date(Date.now() - 86_400_000).toISOString(),
      resolved_at: null,
    },
    {
      id: CUSTOMER_RETURN_ID,
      user_id: CUSTOMER_ID,
      order_id: CUSTOMER_ORDER_ID,
      reason: "Customer return",
      status: "open",
      admin_note: null,
      created_at: new Date(Date.now() - 86_400_000).toISOString(),
      updated_at: new Date(Date.now() - 86_400_000).toISOString(),
      resolved_at: null,
    },
  ];

  function applyEqs<T extends Record<string, unknown>>(rows: T[], eqs: EqFilter[]): T[] {
    return rows.filter((row) => eqs.every((eq) => row[eq.column] === eq.value));
  }

  function tableRows(table: string): Record<string, unknown>[] {
    switch (table) {
      case "profiles":
        return profiles;
      case "orders":
        return orders;
      case "product_reviews":
        return reviews;
      case "customer_addresses":
        return addresses;
      case "wishlist_items":
        return wishlist;
      case "return_requests":
        return returns;
      case "carts":
        return [
          {
            id: "cart-admin",
            user_id: ADMIN_ID,
            cart_items: [{ quantity: 1 }],
          },
          {
            id: "cart-customer",
            user_id: CUSTOMER_ID,
            cart_items: [{ quantity: 3 }],
          },
        ];
      default:
        return [];
    }
  }

  function from(table: string) {
    track.fromCalls.push(table);
    const call: QueryCall = { table, eqs: [] };
    track.queries.push(call);

    const api: Record<string, unknown> = {
      select() {
        return api;
      },
      eq(column: string, value: unknown) {
        call.eqs.push({ column, value });
        return api;
      },
      neq() {
        return api;
      },
      order() {
        return api;
      },
      limit(n: number) {
        call.limit = n;
        return api;
      },
      maybeSingle: async () => {
        const filtered = applyEqs(tableRows(table), call.eqs);
        const hasIdEq = call.eqs.some((eq) => eq.column === "id" || eq.column === "user_id");
        if (call.limit != null && !hasIdEq) {
          call.usedLimitWithoutIdEq = true;
        }
        return { data: filtered[0] ?? null, error: null };
      },
      single: async () => {
        const filtered = applyEqs(tableRows(table), call.eqs);
        const hasIdEq = call.eqs.some((eq) => eq.column === "id" || eq.column === "user_id");
        if (call.limit != null && !hasIdEq) {
          call.usedLimitWithoutIdEq = true;
        }
        if (!filtered[0]) {
          return { data: null, error: { message: "Row not found" } };
        }
        return { data: filtered[0], error: null };
      },
      then(
        resolve: (value: { data: unknown; error: unknown }) => unknown,
        reject?: (reason: unknown) => unknown,
      ) {
        const filtered = applyEqs(tableRows(table), call.eqs);
        const hasIdEq = call.eqs.some((eq) => eq.column === "id" || eq.column === "user_id");
        if (call.limit != null && !hasIdEq) {
          call.usedLimitWithoutIdEq = true;
        }
        return Promise.resolve({ data: filtered, error: null }).then(resolve, reject);
      },
    };
    return api;
  }

  return {
    auth: {
      async getSession() {
        track.getSessionCalls += 1;
        if (!userId) {
          return { data: { session: null }, error: null };
        }
        return {
          data: {
            session: {
              user: { id: userId, email: `${userId}@example.com` },
              access_token: "test-access-token-not-for-headers",
            },
          },
          error: null,
        };
      },
      async getUser() {
        track.getUserCalls += 1;
        if (!userId) {
          return { data: { user: null }, error: null };
        }
        return { data: { user: { id: userId, email: `${userId}@example.com` } }, error: null };
      },
    },
    from,
    rpc(name: string, args?: Record<string, unknown>) {
      track.rpcCalls.push({ name, args: args ? { ...args } : {} });
      if (name === "get_own_order_shipment") {
        return {
          maybeSingle: async () => ({
            data: { status: "queued", courier: null, awb: null },
            error: null,
          }),
        };
      }
      if (name === "cart_quote") {
        const payload = {
          data: [{ subtotal_cents: 0, shipping_cents: 0, tax_cents: 0, total_cents: 0, item_count: 0 }],
          error: null,
        };
        return {
          then(
            resolve: (value: typeof payload) => unknown,
            reject?: (reason: unknown) => unknown,
          ) {
            return Promise.resolve(payload).then(resolve, reject);
          },
        };
      }
      const empty = { data: null, error: null };
      return {
        then(resolve: (value: typeof empty) => unknown, reject?: (reason: unknown) => unknown) {
          return Promise.resolve(empty).then(resolve, reject);
        },
        maybeSingle: async () => empty,
      };
    },
  };
}

function assertOwnIdFilter(track: SessionOptions["track"], table: string, column: "id" | "user_id", userId: string) {
  const hits = track.queries.filter((q) => q.table === table);
  assert.ok(hits.length > 0, `expected a query on ${table}`);
  for (const hit of hits) {
    assert.ok(
      hit.eqs.some((eq) => eq.column === column && eq.value === userId),
      `${table} must .eq('${column}', session user id); saw ${JSON.stringify(hit.eqs)}`,
    );
  }
}

let getOwnProfileFromSession: typeof import("../../lib/auth.ts").getOwnProfileFromSession;
let getSessionUserId: typeof import("../../lib/auth.ts").getSessionUserId;
let listAccountOrdersFromSession: typeof import("../../lib/queries/account.ts").listAccountOrdersFromSession;
let getAccountOrderFromSession: typeof import("../../lib/queries/account.ts").getAccountOrderFromSession;
let listAccountReviewsFromSession: typeof import("../../lib/queries/account.ts").listAccountReviewsFromSession;
let listCustomerAddressesFromSession: typeof import("../../lib/queries/account.ts").listCustomerAddressesFromSession;
let listWishlistItemsFromSession: typeof import("../../lib/queries/account.ts").listWishlistItemsFromSession;
let listWishlistProductIdsFromSession: typeof import("../../lib/queries/account.ts").listWishlistProductIdsFromSession;
let listAccountReturnRequestsFromSession: typeof import("../../lib/queries/account.ts").listAccountReturnRequestsFromSession;
let listAccountReturnRequestsForOrder: typeof import("../../lib/queries/account.ts").listAccountReturnRequestsForOrder;
let proxy: typeof import("../../proxy.ts").proxy;
let NextRequest: typeof import("next/server.js").NextRequest;

before(async () => {
  await withStubs(async () => {
    // Real modules via relative paths so @/lib/auth is NOT the stub — we exercise
    // the intended FromSession helpers against the supabase stub only.
    // account.ts still resolves getSessionUserId via @/lib/auth → stub (must export it).
    ({ getOwnProfileFromSession, getSessionUserId } = await import("../../lib/auth.ts"));
    ({
      listAccountOrdersFromSession,
      getAccountOrderFromSession,
      listAccountReviewsFromSession,
      listCustomerAddressesFromSession,
      listWishlistItemsFromSession,
      listWishlistProductIdsFromSession,
      listAccountReturnRequestsFromSession,
      listAccountReturnRequestsForOrder,
    } = await import("../../lib/queries/account.ts"));
  });

  ({ proxy } = await import("../../proxy.ts"));
  ({ NextRequest } = await import("next/server.js"));
});

// --- React cache() dedupe (subprocess under react-server condition) ----------

test("getAuthUser/getProfile/getCartCount share one auth.getUser via React cache() in one request", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--conditions=react-server",
      "--experimental-strip-types",
      "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
      "--import",
      "./tests/loaders/auth-cache-probe-register.mjs",
      "./tests/features/auth-request-dedupe-cache-probe.mjs",
    ],
    {
      cwd: repoRoot,
      encoding: "utf8",
    },
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const line = (result.stdout || "")
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .find((entry) => entry.startsWith("{") && entry.includes("getUserCalls"));
  assert.ok(line, `cache probe produced no JSON line; stdout=${result.stdout}`);
  const parsed = JSON.parse(line) as { getUserCalls: number };
  assert.equal(parsed.getUserCalls, 1);
});

test("getAuthUser, getProfile, getCart, and getCartCount are wrapped in React cache()", () => {
  const auth = readRepo("lib/auth.ts");
  const commerce = readRepo("lib/queries/commerce.ts");
  assert.match(auth, /export const getAuthUser = cache\(/);
  assert.match(auth, /export const getProfile = cache\(/);
  assert.match(auth, /export const getSessionUserId = cache\(/);
  assert.match(auth, /auth\.getSession\s*\(/);
  assert.match(commerce, /export const getCartCount = cache\(/);
  assert.match(commerce, /export const getCart = cache\(/);
});

/** True when proxy.ts matcher would run for this pathname (not skipped). */
function proxyMatcherRuns(pathname: string): boolean {
  const source = readRepo("proxy.ts");
  const match = source.match(/matcher:\s*\[[\s\S]*?("(?:\\.|[^"\\])*")/);
  assert.ok(match?.[1], "proxy matcher string missing");
  const pattern = JSON.parse(match[1]) as string;
  return new RegExp(`^${pattern}$`).test(pathname);
}

// --- Proxy: getUser (not getClaims), matcher, no auth header forwarding ------

test("proxy.ts still calls getUser (not getClaims) and never forwards user id/email/token headers", () => {
  const source = readRepo("proxy.ts");
  assert.match(source, /auth\.getUser\s*\(/);
  // Comment may mention getClaims; the call site must not.
  assert.equal(/\.getClaims\s*\(/.test(source), false);
  assert.equal(/headers\.set\(\s*["']x-/i.test(source), false);
  assert.equal(/x-user-id|x-user-email/i.test(source), false);
  assert.match(source, /Never forward auth\/user id via request headers/i);
});

test("proxy matcher still runs on account/cart/checkout/admin/auth/callback and skips public api + static assets", () => {
  const source = readRepo("proxy.ts");
  // Anchored public API prefixes: /api/home and /api/home/… skip; /api/homeX must still run.
  assert.match(
    source,
    /api\/home\(\?:\/\|\$\)\|api\/newsletter\(\?:\/\|\$\)\|api\/razorpay\(\?:\/\|\$\)\|api\/ops\(\?:\/\|\$\)/,
  );
  assert.match(source, /_next\/static\|_next\/image\|favicon\.ico/);

  for (const path of ["/account", "/cart", "/checkout", "/admin", "/auth/callback", "/api/cart"]) {
    assert.equal(proxyMatcherRuns(path), true, `matcher must run on ${path}`);
  }
  for (const path of ["/api/home", "/api/home/", "/api/newsletter", "/api/razorpay", "/api/ops", "/api/ops/jobs", "/favicon.ico", "/_next/static/chunk.js"]) {
    assert.equal(proxyMatcherRuns(path), false, `matcher must skip ${path}`);
  }
  assert.equal(proxyMatcherRuns("/api/homeX"), true, "/api/homeX must NOT be skipped by api/home(?:/|$)");
  assert.equal(proxyMatcherRuns("/api/newsletterX"), true, "/api/newsletterX must NOT be skipped");

  for (const path of ["/account", "/cart", "/checkout", "/admin", "/auth/callback"]) {
    assert.equal(requiresSession(path) || adminPath(path) || path === "/auth/callback", true, path);
  }
  assert.equal(requiresSession("/api/home"), false);
  assert.equal(requiresSession("/shop"), false);
});

test("guests on /cart and /account still redirect to login; /admin stays admin-only", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:9";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-public-key";
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  const cart = await proxy(new NextRequest("http://localhost:3000/cart"));
  assert.equal(cart.status, 307);
  assert.match(String(cart.headers.get("location")), /\/login\?next=%2Fcart/);

  const account = await proxy(new NextRequest("http://localhost:3000/account"));
  assert.equal(account.status, 307);
  assert.match(String(account.headers.get("location")), /\/login\?next=%2Faccount/);

  // Existing navigation guards unchanged (proxy uses roleMayEnterDesk for /admin).
  assert.equal(adminPath("/admin"), true);
  assert.equal(roleMayEnterDesk("customer"), false);
  assert.equal(roleMayEnterDesk("admin"), true);
  assert.equal(requiresSession("/admin"), true);

  const proxySource = readRepo("proxy.ts");
  assert.match(proxySource, /adminPath\(path\)/);
  assert.match(proxySource, /roleMayEnterDesk/);
});

test("proxy response does not set headers carrying user id, email, or auth token", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:9";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-public-key";
  const response = await proxy(new NextRequest("http://localhost:3000/shop"));
  for (const [key, value] of response.headers.entries()) {
    const blob = `${key}:${value}`.toLowerCase();
    assert.equal(/x-user-id|x-user-email|access_token|refresh_token|bearer\s+\S+/i.test(blob), false, blob);
  }
});

// --- Account shipments use the caller's session client (not service role) ----

test("account order shipments are fetched with the caller's session client, not service role", async () => {
  const track: SessionOptions["track"] = {
    getSessionCalls: 0,
    getUserCalls: 0,
    fromCalls: [],
    queries: [],
    rpcCalls: [],
  };
  await withStubs(async () => {
    featureGlob().__featureTest = {
      supabase: sessionScopedSupabase({ userId: ADMIN_ID, track }),
      serviceClient: {
        rpc() {
          throw new Error("service role must not fetch own order shipments");
        },
        from() {
          throw new Error("service role must not fetch own order shipments");
        },
      },
    };

    const orders = await listAccountOrdersFromSession();
    assert.ok(orders.length >= 1);
    assert.ok(track.rpcCalls.some((call) => call.name === "get_own_order_shipment"));
    const accountSource = readRepo("lib/queries/account.ts");
    assert.match(accountSource, /fetchOwnOrderShipment\(supabase,/);
    assert.equal(accountSource.includes("createServiceClient"), false);
    assert.equal(accountSource.includes("createAdminClient"), false);
  });
});

// --- Intended own-id filter on *FromSession helpers (admin must not see others) -

test("getOwnProfileFromSession filters by session user id and never uses limit(1) without an id filter", async () => {
  const track: SessionOptions["track"] = {
    getSessionCalls: 0,
    getUserCalls: 0,
    fromCalls: [],
    queries: [],
    rpcCalls: [],
  };
  await withStubs(async () => {
    featureGlob().__featureTest = {
      supabase: sessionScopedSupabase({ userId: ADMIN_ID, track }),
    };

    assert.equal(await getSessionUserId(), ADMIN_ID);
    const profile = await getOwnProfileFromSession();
    assert.ok(profile);
    assert.equal(profile.id, ADMIN_ID);
    assert.equal(profile.role, "admin");
    assert.ok(track.getSessionCalls >= 1, "must read the local cookie session via getSessionUserId");
    assert.equal(track.getUserCalls, 0, "own-data narrowing must use getSession, not getUser");
    assertOwnIdFilter(track, "profiles", "id", ADMIN_ID);
    const profileQuery = track.queries.find((q) => q.table === "profiles");
    assert.ok(profileQuery);
    assert.equal(
      Boolean(profileQuery.usedLimitWithoutIdEq),
      false,
      "getOwnProfileFromSession must not rely on limit(1) without an id filter",
    );
    assert.equal(
      profileQuery.eqs.some((eq) => eq.column === "id" && eq.value === ADMIN_ID),
      true,
    );
  });
});

test("admin *FromSession account helpers return only the admin's rows (orders, reviews, addresses, wishlist, returns)", async () => {
  const track: SessionOptions["track"] = {
    getSessionCalls: 0,
    getUserCalls: 0,
    fromCalls: [],
    queries: [],
    rpcCalls: [],
  };
  await withStubs(async () => {
    featureGlob().__featureTest = {
      supabase: sessionScopedSupabase({ userId: ADMIN_ID, track }),
    };

    const orders = await listAccountOrdersFromSession();
    assert.deepEqual(
      orders.map((row) => row.id).sort(),
      [ADMIN_ORDER_ID],
    );
    assertOwnIdFilter(track, "orders", "user_id", ADMIN_ID);

    const reviews = await listAccountReviewsFromSession();
    assert.deepEqual(
      reviews.map((row) => row.id).sort(),
      [ADMIN_REVIEW_ID],
    );
    assertOwnIdFilter(track, "product_reviews", "user_id", ADMIN_ID);

    const addresses = await listCustomerAddressesFromSession();
    assert.deepEqual(
      addresses.map((row) => row.id).sort(),
      [ADMIN_ADDRESS_ID],
    );
    assertOwnIdFilter(track, "customer_addresses", "user_id", ADMIN_ID);

    const wishlist = await listWishlistItemsFromSession();
    assert.deepEqual(
      wishlist.map((row) => row.id).sort(),
      [ADMIN_WISHLIST_ID],
    );
    assertOwnIdFilter(track, "wishlist_items", "user_id", ADMIN_ID);

    const wishIds = await listWishlistProductIdsFromSession();
    assert.deepEqual([...wishIds], [PRODUCT_ID]);
    assertOwnIdFilter(track, "wishlist_items", "user_id", ADMIN_ID);

    const returns = await listAccountReturnRequestsFromSession(ADMIN_ORDER_ID);
    assert.deepEqual(
      returns.map((row) => row.id).sort(),
      [ADMIN_RETURN_ID],
    );
    assertOwnIdFilter(track, "return_requests", "user_id", ADMIN_ID);

    // Foreign order id under the admin session must not surface the customer's return.
    const foreignReturns = await listAccountReturnRequestsFromSession(CUSTOMER_ORDER_ID);
    assert.equal(foreignReturns.length, 0);
  });
});

test("getAccountOrderFromSession loads the admin's own order and returns null for another user's order id", async () => {
  const track: SessionOptions["track"] = {
    getSessionCalls: 0,
    getUserCalls: 0,
    fromCalls: [],
    queries: [],
    rpcCalls: [],
  };
  await withStubs(async () => {
    featureGlob().__featureTest = {
      supabase: sessionScopedSupabase({ userId: ADMIN_ID, track }),
    };

    const own = await getAccountOrderFromSession(ADMIN_ORDER_ID);
    assert.ok(own);
    assert.equal(own.id, ADMIN_ORDER_ID);

    const foreign = await getAccountOrderFromSession(CUSTOMER_ORDER_ID);
    assert.equal(foreign, null);

    const orderQueries = track.queries.filter((q) => q.table === "orders");
    assert.ok(orderQueries.length >= 2);
    for (const query of orderQueries) {
      assert.ok(
        query.eqs.some((eq) => eq.column === "user_id" && eq.value === ADMIN_ID),
        `order detail must .eq('user_id', uid); saw ${JSON.stringify(query.eqs)}`,
      );
      assert.ok(
        query.eqs.some((eq) => eq.column === "id"),
        `order detail must .eq('id', orderId); saw ${JSON.stringify(query.eqs)}`,
      );
    }
    assert.ok(
      orderQueries.some(
        (q) =>
          q.eqs.some((eq) => eq.column === "id" && eq.value === ADMIN_ORDER_ID) &&
          q.eqs.some((eq) => eq.column === "user_id" && eq.value === ADMIN_ID),
      ),
    );
    assert.ok(
      orderQueries.some(
        (q) =>
          q.eqs.some((eq) => eq.column === "id" && eq.value === CUSTOMER_ORDER_ID) &&
          q.eqs.some((eq) => eq.column === "user_id" && eq.value === ADMIN_ID),
      ),
    );

    const page = readRepo("app/account/orders/[id]/page.tsx");
    assert.match(page, /getAccountOrderFromSession/);
    assert.match(page, /notFound\s*\(/);
    assert.match(page, /listAccountReturnRequestsFromSession/);
  });
});

test("listAccountReturnRequestsForOrder filters by user_id and order_id", async () => {
  const track: SessionOptions["track"] = {
    getSessionCalls: 0,
    getUserCalls: 0,
    fromCalls: [],
    queries: [],
    rpcCalls: [],
  };
  await withStubs(async () => {
    featureGlob().__featureTest = {
      supabase: sessionScopedSupabase({ userId: ADMIN_ID, track }),
    };

    const own = await listAccountReturnRequestsForOrder(ADMIN_ID, ADMIN_ORDER_ID);
    assert.deepEqual(
      own.map((row) => row.id),
      [ADMIN_RETURN_ID],
    );
    const foreignOrder = await listAccountReturnRequestsForOrder(ADMIN_ID, CUSTOMER_ORDER_ID);
    assert.equal(foreignOrder.length, 0);
    const foreignUser = await listAccountReturnRequestsForOrder(CUSTOMER_ID, CUSTOMER_ORDER_ID);
    assert.deepEqual(
      foreignUser.map((row) => row.id),
      [CUSTOMER_RETURN_ID],
    );

    const returnQueries = track.queries.filter((q) => q.table === "return_requests");
    assert.ok(returnQueries.length >= 3);
    for (const query of returnQueries) {
      assert.ok(query.eqs.some((eq) => eq.column === "user_id"), `missing user_id eq: ${JSON.stringify(query.eqs)}`);
      assert.ok(query.eqs.some((eq) => eq.column === "order_id"), `missing order_id eq: ${JSON.stringify(query.eqs)}`);
    }
  });
});

test("loadCanReviewFromSession scopes orders and reviews to the session user id", () => {
  const pdp = readRepo("app/products/[slug]/page.tsx");
  const start = pdp.indexOf("async function loadCanReviewFromSession");
  assert.ok(start >= 0, "loadCanReviewFromSession missing");
  const end = pdp.indexOf("\nasync function Product", start);
  const body = pdp.slice(start, end > start ? end : undefined);

  assert.match(body, /getSessionUserId\s*\(/);
  assert.match(body, /\.eq\(\s*["']user_id["']/);
  // Both the paid-orders lookup and the existing-review lookup must be own-scoped.
  const userIdEqCount = (body.match(/\.eq\(\s*["']user_id["']/g) ?? []).length;
  assert.ok(userIdEqCount >= 2, `expected ≥2 user_id filters in loadCanReviewFromSession, saw ${userIdEqCount}`);
});

test("session helpers make no query when there is no session user id", async () => {
  const track: SessionOptions["track"] = {
    getSessionCalls: 0,
    getUserCalls: 0,
    fromCalls: [],
    queries: [],
    rpcCalls: [],
  };
  await withStubs(async () => {
    featureGlob().__featureTest = {
      supabase: sessionScopedSupabase({ userId: null, track }),
    };

    assert.equal(await getSessionUserId(), null);
    assert.equal(await getOwnProfileFromSession(), null);
    assert.deepEqual(await listAccountOrdersFromSession(), []);
    assert.equal(await getAccountOrderFromSession(ADMIN_ORDER_ID), null);
    assert.deepEqual(await listAccountReviewsFromSession(), []);
    assert.deepEqual(await listCustomerAddressesFromSession(), []);
    assert.deepEqual(await listWishlistItemsFromSession(), []);
    assert.deepEqual(await listWishlistProductIdsFromSession(), new Set());
    assert.deepEqual(await listAccountReturnRequestsFromSession(ADMIN_ORDER_ID), []);

    assert.ok(track.getSessionCalls >= 1);
    assert.equal(track.fromCalls.length, 0, `expected no table queries without a session; saw ${track.fromCalls.join(",")}`);
    assert.equal(track.queries.length, 0);
    assert.equal(track.rpcCalls.length, 0);
  });
});

test("account session helpers call getSessionUserId before querying", () => {
  const account = readRepo("lib/queries/account.ts");
  const auth = readRepo("lib/auth.ts");
  assert.match(auth, /export const getSessionUserId = cache\(/);
  assert.match(auth, /getOwnProfileFromSession[\s\S]*getSessionUserId\s*\(/);
  for (const name of [
    "listAccountOrdersFromSession",
    "getAccountOrderFromSession",
    "listAccountReviewsFromSession",
    "listCustomerAddressesFromSession",
    "listWishlistItemsFromSession",
    "listWishlistProductIdsFromSession",
    "listAccountReturnRequestsFromSession",
  ]) {
    const start = account.indexOf(`export async function ${name}`);
    assert.ok(start >= 0, `${name} missing`);
    const next = account.indexOf("export async function", start + 1);
    const body = account.slice(start, next > start ? next : undefined);
    assert.match(body, /getSessionUserId\s*\(/, `${name} must call getSessionUserId`);
  }
  assert.match(account, /export async function listAccountReturnRequestsForOrder/);
  assert.match(
    account,
    /listAccountReturnRequestsForOrder[\s\S]*?\.eq\(\s*["']user_id["'][\s\S]*?\.eq\(\s*["']order_id["']/,
  );
  assert.match(
    account,
    /getAccountOrder[\s\S]*?\.eq\(\s*["']user_id["'][\s\S]*?\.eq\(\s*["']id["']/,
  );
});

test("account layout and profile page stay behind session helpers (no page-level getUser)", () => {
  const layout = readRepo("app/account/layout.tsx");
  const profile = readRepo("app/account/profile/page.tsx");
  const orders = readRepo("app/account/orders/page.tsx");

  assert.match(layout, /getOwnProfileFromSession/);
  assert.match(layout, /listAccountOrdersFromSession/);
  assert.match(layout, /redirect\(loginPath\(["']\/account["']\)\)/);
  assert.equal(/supabase\.auth\.getUser|\.auth\.getUser\s*\(/.test(layout), false);
  assert.equal(/requireProfile\s*\(\s*["'`]/m.test(layout), false);
  assert.equal(/await\s+requireProfile\s*\(/.test(layout), false);

  assert.match(profile, /getOwnProfileFromSession/);
  assert.match(profile, /listAccountOrdersFromSession/);
  assert.match(profile, /listAccountReviewsFromSession/);
  assert.equal(/requireProfile\s*\(\s*["'`]/m.test(profile), false);
  assert.equal(/await\s+requireProfile\s*\(/.test(profile), false);
  assert.equal(/supabase\.auth\.getUser|\.auth\.getUser\s*\(/.test(profile), false);

  assert.match(orders, /listAccountOrdersFromSession/);
  assert.equal(/requireProfile\s*\(\s*["'`]/m.test(orders), false);
  assert.equal(/await\s+requireProfile\s*\(/.test(orders), false);
});
