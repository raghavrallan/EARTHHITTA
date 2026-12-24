// feature: checkout-promo-ux
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import {
  CART_QTY_MAX,
  CART_QTY_MIN,
  DEFAULT_MINIMUM_ORDER_CENTS,
  POST_DISCOUNT_MINIMUM_MESSAGE,
  evaluateCartLineIssues,
  evaluateCheckoutGate,
  minimumOrderBlockingMessage,
  type CartLineForGate,
} from "../../lib/checkout-ux.ts";
import { formatMoney } from "../../lib/money.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestGlob = {
  __featureTest?: {
    profile?: { id: string; role: string; email?: string; full_name?: string };
    serviceClient?: unknown;
    supabase?: unknown;
    calls?: unknown;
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

const USER_ID = "11111111-1111-4111-8111-111111111111";
const LINE_A = "line-aaaaaaaa-1111-4111-8111-111111111111";
const LINE_B = "line-bbbbbbbb-2222-4222-8222-222222222222";
const LINE_C = "line-cccccccc-3333-4333-8333-333333333333";
const PRODUCT_A = "prod-aaaaaaaa-1111-4111-8111-111111111111";
const PRODUCT_B = "prod-bbbbbbbb-2222-4222-8222-222222222222";

const envKeys = ["SUPABASE_SERVICE_ROLE_KEY"] as const;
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

function setServiceEnv() {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-service-role-for-stub";
}

function line(overrides: Partial<CartLineForGate> & Pick<CartLineForGate, "id">): CartLineForGate {
  return {
    name: "Kumkumadi Oil",
    quantity: 1,
    stock: 10,
    published: true,
    ...overrides,
  };
}

function healthyGate(overrides: {
  lines?: CartLineForGate[];
  subtotalCents?: number;
  totalCents?: number;
  hasDiscount?: boolean;
  minimumOrderCents?: number;
} = {}) {
  const lines = overrides.lines ?? [line({ id: LINE_A })];
  return evaluateCheckoutGate({
    lines,
    subtotalCents: overrides.subtotalCents ?? DEFAULT_MINIMUM_ORDER_CENTS,
    totalCents: overrides.totalCents ?? DEFAULT_MINIMUM_ORDER_CENTS,
    hasDiscount: overrides.hasDiscount,
    minimumOrderCents: overrides.minimumOrderCents,
  });
}

type RpcCall = { name: string; args: Record<string, unknown> };

type CartItemRow = {
  id: string;
  quantity: number;
  products:
    | {
        id: string;
        slug: string;
        name: string;
        price_cents: number;
        stock: number;
        image_url: string;
        image_alt: string;
        published: boolean;
      }
    | null
    | Array<{
        id: string;
        slug: string;
        name: string;
        price_cents: number;
        stock: number;
        image_url: string;
        image_alt: string;
        published: boolean;
      }>;
};

function previewSupabaseStub(options: {
  rpcCalls: RpcCall[];
  userId?: string | null;
  cartQuote?:
    | { subtotal_cents: number; item_count: number }
    | null
    | Array<{ subtotal_cents: number; item_count: number }>;
  cartQuoteError?: { message: string; code?: string } | null;
}) {
  const user =
    options.userId === null
      ? null
      : { id: options.userId ?? USER_ID, email: "buyer@example.com" };

  return {
    auth: {
      async getUser() {
        return { data: { user }, error: null };
      },
    },
    async rpc(name: string, args?: Record<string, unknown>) {
      options.rpcCalls.push({ name, args: args ? { ...args } : {} });
      if (name === "cart_quote") {
        if (options.cartQuoteError) {
          return { data: null, error: options.cartQuoteError };
        }
        if (options.cartQuote === null) {
          return { data: null, error: null };
        }
        const row =
          options.cartQuote ??
          ({ subtotal_cents: 25_000, item_count: 1 } as const);
        return {
          data: Array.isArray(row) ? row : [row],
          error: null,
        };
      }
      throw new Error(`unexpected rpc ${name}`);
    },
    from() {
      throw new Error("previewCheckoutQuote must not query tables via user client");
    },
  };
}

function previewServiceStub(options: {
  rpcCalls: RpcCall[];
  quoteRow?: Record<string, unknown> | null;
  quoteError?: { message: string; code?: string } | null;
}) {
  return {
    async rpc(name: string, args?: Record<string, unknown>) {
      options.rpcCalls.push({ name, args: args ? { ...args } : {} });
      if (name !== "quote_amounts") {
        throw new Error(`unexpected service rpc ${name}`);
      }
      if (options.quoteError) {
        return { data: null, error: options.quoteError };
      }
      const row =
        options.quoteRow === undefined
          ? {
              shipping_cents: 0,
              tax_cents: 450,
              discount_cents: 2_500,
              total_cents: 22_950,
              discount_code: "SAVE10",
            }
          : options.quoteRow;
      return { data: row == null ? null : [row], error: null };
    },
  };
}

function getCartSupabaseStub(options: {
  userId?: string | null;
  cartItems?: CartItemRow[] | null;
  quote?: {
    subtotal_cents: number;
    shipping_cents: number;
    tax_cents: number;
    total_cents: number;
    item_count: number;
  } | null;
  quoteError?: { message: string } | null;
}) {
  const user =
    options.userId === null
      ? null
      : { id: options.userId ?? USER_ID, email: "buyer@example.com" };

  return {
    auth: {
      async getUser() {
        return { data: { user }, error: null };
      },
    },
    from(table: string) {
      assert.equal(table, "carts");
      return {
        select(columns: string) {
          assert.match(columns, /published/);
          assert.match(columns, /stock/);
          return {
            eq(column: string, value: unknown) {
              assert.equal(column, "user_id");
              assert.equal(value, user?.id);
              return {
                async maybeSingle() {
                  if (options.cartItems === null) {
                    return { data: null, error: null };
                  }
                  return {
                    data: {
                      id: "cart-1",
                      cart_items: options.cartItems ?? [],
                    },
                    error: null,
                  };
                },
              };
            },
          };
        },
      };
    },
    async rpc(name: string) {
      assert.equal(name, "cart_quote");
      if (options.quoteError) {
        return { data: null, error: options.quoteError };
      }
      if (options.quote === null) {
        return { data: null, error: null };
      }
      const quote =
        options.quote ??
        ({
          subtotal_cents: 19_900,
          shipping_cents: 0,
          tax_cents: 0,
          total_cents: 19_900,
          item_count: 1,
        } as const);
      return { data: [quote], error: null };
    },
  };
}

/** Mirror of the private cartSnapshotKey formula in checkout-form.tsx. */
function cartSnapshotKey(
  quote: { subtotalCents: number; itemCount: number },
  lines: Array<{ id: string; quantity: number }>,
): string {
  return `${quote.subtotalCents}:${quote.itemCount}:${lines.map((entry) => `${entry.id}:${entry.quantity}`).join(",")}`;
}

snapshotEnv();

let previewCheckoutQuote: typeof import("../../app/checkout/actions.ts").previewCheckoutQuote;
let getCart: typeof import("../../lib/queries/commerce.ts").getCart;

before(async () => {
  await enableStubs();
  ({ previewCheckoutQuote } = await import("../../app/checkout/actions.ts"));
  ({ getCart } = await import("../../lib/queries/commerce.ts"));
  await disableStubs();
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  restoreEnv();
  await disableStubs();
});

// --- Pure helpers: line issues -----------------------------------------------

test("evaluateCartLineIssues returns no issues for an empty bag", () => {
  assert.deepEqual(evaluateCartLineIssues([]), []);
});

test("evaluateCartLineIssues flags unpublished lines even when stock remains", () => {
  const unpublished = line({
    id: LINE_A,
    name: "Retired Serum",
    quantity: 3,
    stock: 8,
    published: false,
  });
  const beforeQty = unpublished.quantity;
  const issues = evaluateCartLineIssues([unpublished]);

  assert.equal(issues.length, 1);
  assert.equal(issues[0]?.kind, "unpublished");
  assert.equal(issues[0]?.lineId, LINE_A);
  assert.equal(issues[0]?.message, "Retired Serum is no longer available");
  assert.equal("availableStock" in (issues[0] ?? {}), false);
  // Quantity is never silently truncated on the caller-owned line.
  assert.equal(unpublished.quantity, beforeQty);
  assert.equal(unpublished.stock, 8);
});

test("evaluateCartLineIssues flags out-of-stock published lines", () => {
  const issues = evaluateCartLineIssues([
    line({ id: LINE_A, name: "Empty Jar", quantity: 1, stock: 0, published: true }),
    line({ id: LINE_B, name: "Negative Shelf", quantity: 2, stock: -3, published: true }),
  ]);

  assert.equal(issues.length, 2);
  assert.equal(issues[0]?.kind, "out_of_stock");
  assert.equal(issues[0]?.availableStock, 0);
  assert.equal(issues[0]?.message, "Empty Jar is out of stock");
  assert.equal(issues[1]?.kind, "out_of_stock");
  assert.equal(issues[1]?.availableStock, 0);
  assert.equal(issues[1]?.message, "Negative Shelf is out of stock");
});

test("evaluateCartLineIssues flags insufficient stock with the exact available count", () => {
  const low = line({
    id: LINE_A,
    name: "Scarce Oil",
    quantity: 5,
    stock: 2,
    published: true,
  });
  const beforeQty = low.quantity;
  const issues = evaluateCartLineIssues([low]);

  assert.equal(issues.length, 1);
  assert.equal(issues[0]?.kind, "insufficient_stock");
  assert.equal(issues[0]?.availableStock, 2);
  assert.equal(issues[0]?.message, "Scarce Oil has only 2 left");
  assert.equal(low.quantity, beforeQty);
});

test("evaluateCartLineIssues flags invalid quantities (<1, >10, 0, negative, non-finite)", () => {
  const cases: Array<{ quantity: number; label: string }> = [
    { quantity: 0, label: "zero" },
    { quantity: -1, label: "negative" },
    { quantity: CART_QTY_MIN - 1, label: "below min" },
    { quantity: CART_QTY_MAX + 1, label: "above max" },
    { quantity: Number.NaN, label: "NaN" },
    { quantity: Number.POSITIVE_INFINITY, label: "Infinity" },
    { quantity: Number.NEGATIVE_INFINITY, label: "-Infinity" },
  ];

  for (const entry of cases) {
    const issues = evaluateCartLineIssues([
      line({ id: LINE_A, name: "Qty Probe", quantity: entry.quantity, stock: 10 }),
    ]);
    assert.equal(issues.length, 1, entry.label);
    assert.equal(issues[0]?.kind, "invalid_quantity", entry.label);
    assert.equal(
      issues[0]?.message,
      `Quantity must be between ${CART_QTY_MIN} and ${CART_QTY_MAX}.`,
      entry.label,
    );
  }
});

test("evaluateCartLineIssues reports every problematic line and leaves healthy lines clean", () => {
  const lines = [
    line({
      id: LINE_A,
      name: "Unpublished Oil",
      quantity: 2,
      stock: 9,
      published: false,
    }),
    line({
      id: LINE_B,
      name: "Low Stock Balm",
      quantity: 4,
      stock: 1,
      published: true,
    }),
    line({
      id: LINE_C,
      name: "Healthy Serum",
      quantity: 2,
      stock: 20,
      published: true,
    }),
  ];
  const issues = evaluateCartLineIssues(lines);

  assert.equal(issues.length, 2);
  assert.deepEqual(
    issues.map((issue) => issue.lineId),
    [LINE_A, LINE_B],
  );
  assert.equal(issues[0]?.kind, "unpublished");
  assert.equal(issues[1]?.kind, "insufficient_stock");
  assert.equal(issues[1]?.availableStock, 1);
  assert.equal(issues[1]?.message, "Low Stock Balm has only 1 left");
  assert.equal(
    issues.some((issue) => issue.lineId === LINE_C),
    false,
  );
});

// --- Pure helpers: checkout gate / minimum floor -----------------------------

test("evaluateCheckoutGate blocks an empty bag before any minimum check", () => {
  const result = evaluateCheckoutGate({
    lines: [],
    subtotalCents: 50_000,
    totalCents: 50_000,
  });
  assert.equal(result.canSubmit, false);
  assert.equal(result.blockingReason, "Your bag is empty.");
  assert.deepEqual(result.lineIssues, []);
});

test("evaluateCheckoutGate blocks on line issues and prefers the first line message", () => {
  const result = healthyGate({
    lines: [
      line({ id: LINE_A, name: "Gone", published: false, stock: 5, quantity: 1 }),
      line({ id: LINE_B, name: "OOS", stock: 0, quantity: 1 }),
    ],
    subtotalCents: 5_000,
    totalCents: 5_000,
  });
  assert.equal(result.canSubmit, false);
  assert.equal(result.lineIssues.length, 2);
  assert.equal(result.blockingReason, "Gone is no longer available");
  // Line issues take precedence over the merchandise minimum floor.
  assert.equal(result.blockingReason?.includes("Minimum order"), false);
});

test("evaluateCheckoutGate blocks merchandise subtotal below ₹199 without a discount", () => {
  const subtotal = 10_000;
  const result = healthyGate({
    subtotalCents: subtotal,
    totalCents: subtotal,
    hasDiscount: false,
  });
  assert.equal(result.canSubmit, false);
  assert.equal(result.blockingReason, minimumOrderBlockingMessage(subtotal));
  assert.match(result.blockingReason ?? "", /Minimum order is ₹199\.00/);
  assert.match(result.blockingReason ?? "", /Add ₹99\.00 more to continue/);
  assert.notEqual(result.blockingReason, POST_DISCOUNT_MINIMUM_MESSAGE);
});

test("evaluateCheckoutGate still blocks on merchandise subtotal when a discount is applied (PR #131 regression)", () => {
  // Unconditional subtotal < minimum check runs before the post-discount total floor.
  const subtotal = 15_000;
  const result = healthyGate({
    subtotalCents: subtotal,
    totalCents: 5_000,
    hasDiscount: true,
  });
  assert.equal(result.canSubmit, false);
  assert.equal(result.blockingReason, minimumOrderBlockingMessage(subtotal));
  assert.notEqual(result.blockingReason, POST_DISCOUNT_MINIMUM_MESSAGE);
  assert.match(result.blockingReason ?? "", /Add ₹49\.00 more to continue/);
});

test("evaluateCheckoutGate blocks post-discount total below ₹199 when merchandise clears the floor", () => {
  const result = healthyGate({
    subtotalCents: DEFAULT_MINIMUM_ORDER_CENTS,
    totalCents: DEFAULT_MINIMUM_ORDER_CENTS - 1,
    hasDiscount: true,
  });
  assert.equal(result.canSubmit, false);
  assert.equal(result.blockingReason, POST_DISCOUNT_MINIMUM_MESSAGE);
  assert.equal(
    result.blockingReason,
    "The order total after discount is below the minimum.",
  );
});

test("evaluateCheckoutGate allows exact ₹199 post-discount boundary", () => {
  const result = healthyGate({
    subtotalCents: 25_000,
    totalCents: DEFAULT_MINIMUM_ORDER_CENTS,
    hasDiscount: true,
  });
  assert.equal(result.canSubmit, true);
  assert.equal(result.blockingReason, null);
  assert.deepEqual(result.lineIssues, []);
});

test("evaluateCheckoutGate allows exact ₹199 merchandise with no discount", () => {
  const result = healthyGate({
    subtotalCents: DEFAULT_MINIMUM_ORDER_CENTS,
    totalCents: DEFAULT_MINIMUM_ORDER_CENTS,
    hasDiscount: false,
  });
  assert.equal(result.canSubmit, true);
  assert.equal(result.blockingReason, null);
});

test("minimumOrderBlockingMessage matches SQL place_order copy via formatMoney", () => {
  assert.equal(
    minimumOrderBlockingMessage(0),
    `Minimum order is ${formatMoney(DEFAULT_MINIMUM_ORDER_CENTS)}. Add ${formatMoney(DEFAULT_MINIMUM_ORDER_CENTS)} more to continue.`,
  );
  assert.equal(
    minimumOrderBlockingMessage(DEFAULT_MINIMUM_ORDER_CENTS),
    `Minimum order is ${formatMoney(DEFAULT_MINIMUM_ORDER_CENTS)}. Add ${formatMoney(0)} more to continue.`,
  );
});

// --- previewCheckoutQuote (stubbed) ------------------------------------------

test("previewCheckoutQuote rejects an unauthenticated caller without calling quote_amounts", async () => {
  const userRpc: RpcCall[] = [];
  const serviceRpc: RpcCall[] = [];
  setServiceEnv();
  featureGlob().__featureTest = {
    // profile omitted → auth stub rejects
    supabase: previewSupabaseStub({ rpcCalls: userRpc }),
    serviceClient: previewServiceStub({ rpcCalls: serviceRpc }),
  };

  await enableStubs();
  try {
    await assert.rejects(
      () => previewCheckoutQuote("SAVE10"),
      /feature stub: profile not set/,
    );
  } finally {
    await disableStubs();
  }

  assert.equal(userRpc.some((call) => call.name === "quote_amounts"), false);
  assert.equal(serviceRpc.some((call) => call.name === "quote_amounts"), false);
  assert.equal(userRpc.some((call) => call.name === "cart_quote"), false);
});

test("previewCheckoutQuote rejects blank codes before quoting", async () => {
  const userRpc: RpcCall[] = [];
  const serviceRpc: RpcCall[] = [];
  setServiceEnv();
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer", email: "buyer@example.com" },
    supabase: previewSupabaseStub({ rpcCalls: userRpc }),
    serviceClient: previewServiceStub({ rpcCalls: serviceRpc }),
  };

  await enableStubs();
  let blank;
  let spaces;
  try {
    blank = await previewCheckoutQuote("");
    spaces = await previewCheckoutQuote("   ");
  } finally {
    await disableStubs();
  }

  assert.deepEqual(blank, { ok: false, error: "Enter a discount code." });
  assert.deepEqual(spaces, { ok: false, error: "Enter a discount code." });
  assert.equal(userRpc.length, 0);
  assert.equal(serviceRpc.length, 0);
});

test("previewCheckoutQuote rejects an empty cart without calling quote_amounts", async () => {
  const userRpc: RpcCall[] = [];
  const serviceRpc: RpcCall[] = [];
  setServiceEnv();
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer", email: "buyer@example.com" },
    supabase: previewSupabaseStub({
      rpcCalls: userRpc,
      cartQuote: { subtotal_cents: 0, item_count: 0 },
    }),
    serviceClient: previewServiceStub({ rpcCalls: serviceRpc }),
  };

  await enableStubs();
  let result;
  try {
    result = await previewCheckoutQuote("SAVE10");
  } finally {
    await disableStubs();
  }

  assert.deepEqual(result, { ok: false, error: "Your bag is empty." });
  assert.equal(userRpc.some((call) => call.name === "cart_quote"), true);
  assert.equal(serviceRpc.some((call) => call.name === "quote_amounts"), false);
});

test("previewCheckoutQuote normalizes mixed-case codes and returns a live quote breakdown", async () => {
  const userRpc: RpcCall[] = [];
  const serviceRpc: RpcCall[] = [];
  setServiceEnv();
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer", email: "buyer@example.com" },
    supabase: previewSupabaseStub({
      rpcCalls: userRpc,
      cartQuote: { subtotal_cents: 25_000, item_count: 2 },
    }),
    serviceClient: previewServiceStub({
      rpcCalls: serviceRpc,
      quoteRow: {
        shipping_cents: 0,
        tax_cents: 450,
        discount_cents: 2_500,
        total_cents: 22_950,
        discount_code: "SAVE10",
      },
    }),
  };

  await enableStubs();
  let result;
  try {
    result = await previewCheckoutQuote("  save10 ");
  } finally {
    await disableStubs();
  }

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.quote, {
    subtotalPaise: 25_000,
    discountPaise: 2_500,
    appliedCode: "SAVE10",
    shippingPaise: 0,
    taxPaise: 450,
    totalPaise: 22_950,
  });

  const quoteCall = serviceRpc.find((call) => call.name === "quote_amounts");
  assert.ok(quoteCall, "quote_amounts was not called");
  assert.equal(quoteCall.args.p_subtotal, 25_000);
  assert.equal(quoteCall.args.p_discount_code, "SAVE10");
  assert.equal(quoteCall.args.p_user_id, USER_ID);
  assert.equal(quoteCall.args.p_customer_email, "buyer@example.com");
  assert.equal(Object.keys(quoteCall.args).sort().join(","), [
    "p_customer_email",
    "p_discount_code",
    "p_subtotal",
    "p_user_id",
  ].join(","));
});

test("previewCheckoutQuote maps discount RPC errors to friendly copy without leaking SQL", async () => {
  setServiceEnv();
  await enableStubs();

  const cases: Array<{ sql: string; expect: string }> = [
    {
      sql: "That discount code is not valid",
      expect: "That discount code is not valid.",
    },
    {
      sql: "That discount code is not active",
      expect: "That discount code is not available.",
    },
    {
      sql: "That discount code has expired",
      expect: "That discount code has expired.",
    },
    {
      sql: "That discount code has been fully used",
      expect: "That discount code has been fully used.",
    },
    {
      sql: "That discount code has reached its limit for this customer",
      expect: "That discount code has reached its limit for your account.",
    },
    {
      sql: "That discount code needs a higher subtotal",
      expect: "That discount code needs a higher bag total.",
    },
    {
      sql: "Order total after discount is below the minimum",
      expect: "The order total after discount is below the minimum.",
    },
    {
      sql: "That discount code is not valid yet",
      expect: "That discount code is not valid yet.",
    },
  ];

  try {
    for (const entry of cases) {
      const userRpc: RpcCall[] = [];
      const serviceRpc: RpcCall[] = [];
      featureGlob().__featureTest = {
        profile: { id: USER_ID, role: "customer", email: "buyer@example.com" },
        supabase: previewSupabaseStub({
          rpcCalls: userRpc,
          cartQuote: { subtotal_cents: 25_000, item_count: 1 },
        }),
        serviceClient: previewServiceStub({
          rpcCalls: serviceRpc,
          quoteError: { message: entry.sql, code: "P0001" },
        }),
      };

      const result = await previewCheckoutQuote("SAVE10");
      assert.equal(result.ok, false, entry.sql);
      if (result.ok) continue;
      assert.equal(result.error, entry.expect, entry.sql);
      assert.equal(/sqlstate|permission denied|stack|postgres|P0001/i.test(result.error), false);
      assert.equal(serviceRpc.some((call) => call.name === "quote_amounts"), true);
    }
  } finally {
    await disableStubs();
  }
});

test("previewCheckoutQuote hides unexpected non-discount RPC errors behind safe copy", async () => {
  const userRpc: RpcCall[] = [];
  const serviceRpc: RpcCall[] = [];
  setServiceEnv();
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer", email: "buyer@example.com" },
    supabase: previewSupabaseStub({
      rpcCalls: userRpc,
      cartQuote: { subtotal_cents: 25_000, item_count: 1 },
    }),
    serviceClient: previewServiceStub({
      rpcCalls: serviceRpc,
      quoteError: {
        message: 'permission denied for function quote_amounts DETAIL: SQLSTATE 42501',
      },
    }),
  };

  await enableStubs();
  let result;
  try {
    result = await previewCheckoutQuote("SAVE10");
  } finally {
    await disableStubs();
  }

  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.error, "That discount code could not be applied.");
  assert.equal(/permission denied|SQLSTATE|42501|stack/i.test(result.error), false);
});

// --- getCart preserves published + live stock --------------------------------

test("getCart preserves published:false with live stock and maps missing products safely", async () => {
  featureGlob().__featureTest = {
    supabase: getCartSupabaseStub({
      cartItems: [
        {
          id: LINE_A,
          quantity: 2,
          products: {
            id: PRODUCT_A,
            slug: "retired-oil",
            name: "Retired Oil",
            price_cents: 12_000,
            stock: 7,
            image_url: "/retired.jpg",
            image_alt: "Retired",
            published: false,
          },
        },
        {
          id: LINE_B,
          quantity: 1,
          products: {
            id: PRODUCT_B,
            slug: "live-balm",
            name: "Live Balm",
            price_cents: 8_000,
            stock: 4,
            image_url: "/live.jpg",
            image_alt: "Live",
            published: true,
          },
        },
        {
          id: LINE_C,
          quantity: 3,
          products: null,
        },
      ],
      quote: {
        subtotal_cents: 32_000,
        shipping_cents: 0,
        tax_cents: 576,
        total_cents: 32_576,
        item_count: 6,
      },
    }),
  };

  await enableStubs();
  let cart;
  try {
    cart = await getCart();
  } finally {
    await disableStubs();
  }

  assert.equal(cart.lines.length, 3);

  const unpublished = cart.lines.find((entry) => entry.id === LINE_A);
  assert.ok(unpublished);
  assert.equal(unpublished.published, false);
  assert.equal(unpublished.stock, 7);
  assert.equal(unpublished.quantity, 2);
  assert.equal(unpublished.name, "Retired Oil");

  const healthy = cart.lines.find((entry) => entry.id === LINE_B);
  assert.ok(healthy);
  assert.equal(healthy.published, true);
  assert.equal(healthy.stock, 4);

  const missing = cart.lines.find((entry) => entry.id === LINE_C);
  assert.ok(missing);
  assert.equal(missing.published, false);
  assert.equal(missing.stock, 0);
  assert.equal(missing.name, "Unknown product");
  assert.equal(missing.productId, "");
  assert.equal(missing.quantity, 3);

  assert.deepEqual(cart.quote, {
    subtotalCents: 32_000,
    shippingCents: 0,
    taxCents: 576,
    totalCents: 32_576,
    itemCount: 6,
  });
});

test("getCart returns an empty bag for signed-out callers", async () => {
  featureGlob().__featureTest = {
    supabase: getCartSupabaseStub({ userId: null }),
  };

  await enableStubs();
  let cart;
  try {
    cart = await getCart();
  } finally {
    await disableStubs();
  }

  assert.deepEqual(cart.lines, []);
  assert.deepEqual(cart.quote, {
    subtotalCents: 0,
    shippingCents: 0,
    taxCents: 0,
    totalCents: 0,
    itemCount: 0,
  });
});

// --- Cart snapshot key / promo invalidation contract -------------------------

test("cartSnapshotKey changes when subtotal, item count, or line id/quantity change", () => {
  // cartSnapshotKey is private in checkout-form.tsx; mirror the exported formula
  // documented there so bag edits invalidate a stale promo quote.
  const form = readRepo("components/storefront/checkout-form.tsx");
  assert.match(
    form,
    /function cartSnapshotKey\(quote: Quote, lines: CartLineForGate\[]\): string/,
  );
  assert.match(
    form,
    /\$\{quote\.subtotalCents\}:\$\{quote\.itemCount\}:\$\{lines\.map\(\(line\) => `\$\{line\.id\}:\$\{line\.quantity\}`\)\.join\(",\"\)\}/,
  );
  assert.match(form, /promoQuote\.cartKey === currentCartKey/);

  const baseQuote = { subtotalCents: 25_000, itemCount: 2 };
  const baseLines = [
    { id: LINE_A, quantity: 1 },
    { id: LINE_B, quantity: 1 },
  ];
  const base = cartSnapshotKey(baseQuote, baseLines);

  assert.notEqual(
    cartSnapshotKey({ ...baseQuote, subtotalCents: 26_000 }, baseLines),
    base,
  );
  assert.notEqual(
    cartSnapshotKey({ ...baseQuote, itemCount: 3 }, baseLines),
    base,
  );
  assert.notEqual(
    cartSnapshotKey(baseQuote, [
      { id: LINE_A, quantity: 2 },
      { id: LINE_B, quantity: 1 },
    ]),
    base,
  );
  assert.notEqual(
    cartSnapshotKey(baseQuote, [
      { id: LINE_C, quantity: 1 },
      { id: LINE_B, quantity: 1 },
    ]),
    base,
  );
  assert.equal(cartSnapshotKey(baseQuote, baseLines), base);
});

test("checkout promo UX wires evaluateCheckoutGate and previewCheckoutQuote without truncating qty", () => {
  const form = readRepo("components/storefront/checkout-form.tsx");
  const editor = readRepo("components/storefront/cart-editor.tsx");
  const actions = readRepo("app/checkout/actions.ts");
  const ux = readRepo("lib/checkout-ux.ts");

  assert.match(form, /evaluateCheckoutGate/);
  assert.match(form, /previewCheckoutQuote/);
  assert.match(form, /POST_DISCOUNT_MINIMUM_MESSAGE|hasDiscount/);
  assert.match(editor, /evaluateCartLineIssues/);
  assert.match(actions, /export async function previewCheckoutQuote/);
  assert.match(actions, /service\.rpc\("quote_amounts"/);
  assert.match(ux, /Never truncates quantity/);
  assert.match(ux, /subtotal < minimum/);
});
