// feature: bulk-catalog
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import {
  BULK_PRODUCT_IDS_MAX,
  BULK_STOCK_MAX,
  bulkCatalogActionLabel,
  computeBulkStockDeltas,
  validateBulkCatalogAction,
  validateBulkCatalogMutation,
  validateBulkProductIds,
  validateBulkStockValue,
} from "../../lib/bulk-catalog.ts";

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
const PRODUCT_A = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const PRODUCT_B = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";
const PRODUCT_C = "cccccccc-dddd-4eee-8fff-000000000000";
const PRODUCT_D = "dddddddd-eeee-4fff-8000-111111111111";

type TableCall = {
  op: string;
  table?: string;
  values?: Record<string, unknown>;
  ids?: unknown;
  select?: string;
};

type RpcCall = { name: string; args: Record<string, unknown> };

function bulkCatalogSupabaseStub(options: {
  calls: TableCall[];
  rpcCalls: RpcCall[];
  products?: Array<{ id: string; stock: number }>;
  updateError?: { message: string } | null;
  selectError?: { message: string } | null;
  rpcError?: { message: string } | null;
}) {
  return {
    from(table: string) {
      assert.equal(table, "products");
      return {
        update(values: Record<string, unknown>) {
          const api = {
            in(_column: string, ids: unknown) {
              options.calls.push({
                op: "update",
                table,
                values: { ...values },
                ids: Array.isArray(ids) ? [...ids] : ids,
              });
              return Promise.resolve({ data: null, error: options.updateError ?? null });
            },
          };
          return api;
        },
        select(columns: string) {
          const api = {
            in(_column: string, ids: unknown) {
              options.calls.push({
                op: "select",
                table,
                select: columns,
                ids: Array.isArray(ids) ? [...ids] : ids,
              });
              const wanted = new Set(Array.isArray(ids) ? ids.map(String) : []);
              const rows = (options.products ?? []).filter((row) => wanted.has(row.id));
              return Promise.resolve({
                data: rows,
                error: options.selectError ?? null,
              });
            },
          };
          return api;
        },
      };
    },
    async rpc(name: string, args: Record<string, unknown>) {
      options.rpcCalls.push({ name, args: { ...args } });
      return { data: { ok: true }, error: options.rpcError ?? null };
    },
  };
}

function productIdsForm(ids: string[], stock?: string): FormData {
  const form = new FormData();
  for (const id of ids) {
    form.append("productIds", id);
  }
  if (stock !== undefined) {
    form.set("stock", stock);
  }
  return form;
}

let bulkPublishProducts: typeof import("../../app/admin/actions.ts").bulkPublishProducts;
let bulkArchiveProducts: typeof import("../../app/admin/actions.ts").bulkArchiveProducts;
let bulkSetProductStock: typeof import("../../app/admin/actions.ts").bulkSetProductStock;

before(async () => {
  await enableStubs();
  ({
    bulkPublishProducts,
    bulkArchiveProducts,
    bulkSetProductStock,
  } = await import("../../app/admin/actions.ts"));
  await disableStubs();
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
});

// --- 1. Pure helpers: IDs ----------------------------------------------------

test("validateBulkProductIds accepts valid UUIDs and dedupes while preserving order", () => {
  const ok = validateBulkProductIds([PRODUCT_A, ` ${PRODUCT_B} `, PRODUCT_A, PRODUCT_C]);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.deepEqual(ok.productIds, [PRODUCT_A, PRODUCT_B, PRODUCT_C]);
  }
});

test("validateBulkProductIds rejects invalid malformed empty and non-string selections", () => {
  assert.equal(validateBulkProductIds([]).ok, false);
  assert.equal(validateBulkProductIds(null).ok, false);
  assert.equal(validateBulkProductIds(undefined).ok, false);
  assert.equal(validateBulkProductIds(["not-a-uuid"]).ok, false);
  assert.equal(validateBulkProductIds([PRODUCT_A.slice(0, 8)]).ok, false);
  assert.equal(validateBulkProductIds([PRODUCT_A.toUpperCase().replace(/-/g, "")]).ok, false);
  assert.equal(validateBulkProductIds([123 as unknown as string]).ok, false);
  assert.equal(validateBulkProductIds([PRODUCT_A, null as unknown as string]).ok, false);
  assert.equal(validateBulkProductIds(["   ", "\t"]).ok, false);

  const overMax = Array.from({ length: BULK_PRODUCT_IDS_MAX + 1 }, (_, i) => {
    const hex = i.toString(16).padStart(12, "0");
    return `aaaaaaaa-bbbb-4ccc-8ddd-${hex}`;
  });
  assert.equal(validateBulkProductIds(overMax).ok, false);
});

// --- 2. Pure helpers: stock value -------------------------------------------

test("validateBulkStockValue rejects null undefined booleans arrays objects blanks hex scientific floats negatives above-max NaN Infinity", () => {
  const rejected = [
    null,
    undefined,
    true,
    false,
    [],
    [1],
    {},
    "",
    "   ",
    "\t",
    "0x10",
    "1e2",
    "1.5",
    1.5,
    -1,
    "-1",
    10001,
    "10001",
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ];
  for (const raw of rejected) {
    const result = validateBulkStockValue(raw);
    assert.equal(result.ok, false, `expected reject for ${String(raw)}`);
  }
});

test("validateBulkStockValue accepts bounds 0 and 10000 including trimmed integer strings", () => {
  for (const [raw, expected] of [
    [0, 0],
    ["0", 0],
    [10000, 10000],
    ["10000", 10000],
    [" 42 ", 42],
    [BULK_STOCK_MAX, BULK_STOCK_MAX],
  ] as const) {
    const result = validateBulkStockValue(raw);
    assert.equal(result.ok, true, `expected accept for ${String(raw)}`);
    if (result.ok) {
      assert.equal(result.stock, expected);
    }
  }
});

// --- 3. Pure helpers: deltas / action / mutation ----------------------------

test("computeBulkStockDeltas returns positive and negative deltas and skips zero-delta rows", () => {
  const deltas = computeBulkStockDeltas(
    [
      { id: PRODUCT_A, stock: 3 },
      { id: PRODUCT_B, stock: 10 },
      { id: PRODUCT_C, stock: 7 },
      { id: PRODUCT_A, stock: 99 },
      { id: PRODUCT_D, stock: "bad" },
    ],
    7,
  );
  assert.deepEqual(deltas, [
    { productId: PRODUCT_A, previousStock: 3, nextStock: 7, delta: 4 },
    { productId: PRODUCT_B, previousStock: 10, nextStock: 7, delta: -3 },
  ]);
  assert.equal(
    deltas.some((row) => row.productId === PRODUCT_C),
    false,
    "zero-delta product must be skipped",
  );
  assert.equal(
    deltas.some((row) => row.productId === PRODUCT_D),
    false,
    "non-integer stock rows must be skipped",
  );
});

test("computeBulkStockDeltas only considers the products passed in (selected-IDs-only)", () => {
  const deltas = computeBulkStockDeltas([{ id: PRODUCT_A, stock: 1 }], 5);
  assert.deepEqual(
    deltas.map((row) => row.productId),
    [PRODUCT_A],
  );
  assert.equal(computeBulkStockDeltas([], 5).length, 0);
  assert.throws(() => computeBulkStockDeltas([{ id: PRODUCT_A, stock: 1 }], -1), /non-negative integer/i);
});

test("validateBulkCatalogAction and validateBulkCatalogMutation cover publish archive set_stock", () => {
  assert.deepEqual(validateBulkCatalogAction("publish"), { ok: true, action: "publish" });
  assert.deepEqual(validateBulkCatalogAction(" archive "), { ok: true, action: "archive" });
  assert.deepEqual(validateBulkCatalogAction("set_stock"), { ok: true, action: "set_stock" });
  assert.equal(validateBulkCatalogAction("delete").ok, false);
  assert.equal(validateBulkCatalogAction(null).ok, false);

  const publish = validateBulkCatalogMutation({
    action: "publish",
    productIds: [PRODUCT_A],
  });
  assert.equal(publish.ok, true);
  if (publish.ok) {
    assert.equal(publish.data.action, "publish");
  }

  const stock = validateBulkCatalogMutation({
    action: "set_stock",
    productIds: [PRODUCT_A],
    stock: "12",
  });
  assert.equal(stock.ok, true);
  if (stock.ok && stock.data.action === "set_stock") {
    assert.equal(stock.data.stock, 12);
  }

  assert.equal(
    validateBulkCatalogMutation({ action: "set_stock", productIds: [PRODUCT_A], stock: "0x10" }).ok,
    false,
  );
  assert.equal(bulkCatalogActionLabel("publish"), "Publish selected");
  assert.equal(bulkCatalogActionLabel("archive"), "Archive selected");
  assert.equal(bulkCatalogActionLabel("set_stock"), "Set stock");
});

// --- 4. Wiring / desk surface ----------------------------------------------

test("bulk-catalog desk wires multi-select panel and bulk actions with reason bulk", () => {
  const actions = readRepo("app/admin/actions.ts");
  const panel = readRepo("components/admin/bulk-catalog-panel.tsx");
  const page = readRepo("app/admin/products/page.tsx");
  const helpers = readRepo("lib/bulk-catalog.ts");

  assert.match(page, /BulkCatalogPanel/);
  assert.match(panel, /bulkPublishProducts/);
  assert.match(panel, /bulkArchiveProducts/);
  assert.match(panel, /bulkSetProductStock/);
  assert.match(panel, /Confirm/);
  assert.match(actions, /export async function bulkPublishProducts/);
  assert.match(actions, /export async function bulkArchiveProducts/);
  assert.match(actions, /export async function bulkSetProductStock/);
  assert.match(actions, /requireAdmin\(/);
  assert.match(actions, /p_reason:\s*["']bulk["']/);
  assert.match(actions, /admin_adjust_product_stock/);
  assert.match(actions, /computeBulkStockDeltas/);
  assert.match(helpers, /reason `bulk`/);
  assert.equal(actions.includes("createServiceClient"), false);
  assert.equal(actions.includes("createAdminClient"), false);
});

// --- 5. Server actions: auth + validation ----------------------------------

test("bulkPublishProducts denies non-admin and unauthenticated callers without mutating", async () => {
  const calls: TableCall[] = [];
  const rpcCalls: RpcCall[] = [];

  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "customer" },
    supabase: bulkCatalogSupabaseStub({ calls, rpcCalls }),
    calls: [],
  };
  const customerDigest = await catchRedirect(() =>
    bulkPublishProducts(productIdsForm([PRODUCT_A])),
  );
  assert.match(customerDigest, /not admin|NEXT_REDIRECT|\/account/);
  assert.equal(calls.length, 0);
  assert.equal(rpcCalls.length, 0);

  featureGlob().__featureTest = {
    profile: null,
    supabase: bulkCatalogSupabaseStub({ calls, rpcCalls }),
    calls: [],
  };
  const anonDigest = await catchRedirect(() => bulkPublishProducts(productIdsForm([PRODUCT_A])));
  assert.match(anonDigest, /admin profile not set|NEXT_REDIRECT|login/i);
  assert.equal(calls.length, 0);
  assert.equal(rpcCalls.length, 0);
});

test("bulkArchiveProducts and bulkSetProductStock deny non-admin without mutating", async () => {
  const calls: TableCall[] = [];
  const rpcCalls: RpcCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "customer" },
    supabase: bulkCatalogSupabaseStub({ calls, rpcCalls }),
    calls: [],
  };

  const archiveDigest = await catchRedirect(() =>
    bulkArchiveProducts(productIdsForm([PRODUCT_A])),
  );
  assert.match(archiveDigest, /not admin|NEXT_REDIRECT|\/account/);

  const stockDigest = await catchRedirect(() =>
    bulkSetProductStock(productIdsForm([PRODUCT_A], "5")),
  );
  assert.match(stockDigest, /not admin|NEXT_REDIRECT|\/account/);
  assert.equal(calls.length, 0);
  assert.equal(rpcCalls.length, 0);
});

test("bulk actions reject invalid empty product ids without mutating the database", async () => {
  const calls: TableCall[] = [];
  const rpcCalls: RpcCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: bulkCatalogSupabaseStub({ calls, rpcCalls }),
    calls: [],
  };

  for (const run of [
    () => bulkPublishProducts(productIdsForm([])),
    () => bulkArchiveProducts(productIdsForm(["not-a-uuid"])),
    () => bulkSetProductStock(productIdsForm(["bad-id"], "3")),
  ]) {
    const digest = await catchRedirect(run);
    assert.match(digest, /notice=/);
    assert.equal(calls.length, 0);
    assert.equal(rpcCalls.length, 0);
  }
});

test("bulkSetProductStock rejects null boolean hex negative and above-max stock without mutating", async () => {
  const calls: TableCall[] = [];
  const rpcCalls: RpcCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: bulkCatalogSupabaseStub({
      calls,
      rpcCalls,
      products: [{ id: PRODUCT_A, stock: 4 }],
    }),
    calls: [],
  };

  const invalidStocks: Array<string | undefined> = [
    undefined,
    "null",
    "true",
    "false",
    "0x10",
    "-1",
    "10001",
    "1.5",
    "1e2",
    "",
  ];

  for (const stock of invalidStocks) {
    const form = productIdsForm([PRODUCT_A]);
    if (stock !== undefined) {
      form.set("stock", stock);
    }
    // Booleans / null arrive as FormData string fields from the desk; also probe missing stock.
    if (stock === "null") {
      // Simulate a coerced null-like string from a broken client.
      form.set("stock", "null");
    }
    const digest = await catchRedirect(() => bulkSetProductStock(form));
    assert.match(digest, /notice=/);
    assert.equal(calls.length, 0, `stock=${String(stock)} must not query products`);
    assert.equal(rpcCalls.length, 0, `stock=${String(stock)} must not call RPC`);
  }
});

// --- 6. Server actions: selected-only publish/archive -----------------------

test("bulkPublishProducts updates only the selected product ids", async () => {
  const calls: TableCall[] = [];
  const rpcCalls: RpcCall[] = [];
  const revalidateCalls: string[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: bulkCatalogSupabaseStub({ calls, rpcCalls }),
    calls: revalidateCalls,
  };

  const digest = await catchRedirect(() =>
    bulkPublishProducts(productIdsForm([PRODUCT_A, PRODUCT_B])),
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.op, "update");
  assert.deepEqual(calls[0]?.values, { published: true });
  assert.deepEqual(calls[0]?.ids, [PRODUCT_A, PRODUCT_B]);
  assert.equal(rpcCalls.length, 0);
  assert.ok(revalidateCalls.includes("revalidatePath:/admin/products"));
  assert.ok(revalidateCalls.includes("revalidatePath:/shop"));
  assert.match(digest, /2(\+|%20| )formulations(\+|%20| )are(\+|%20| )on(\+|%20| )the(\+|%20| )shop(\+|%20| )again/);
  assert.equal(
    Array.isArray(calls[0]?.ids) && (calls[0]?.ids as string[]).includes(PRODUCT_C),
    false,
    "unselected product must not be in the update filter",
  );
});

test("bulkArchiveProducts updates only the selected product ids", async () => {
  const calls: TableCall[] = [];
  const rpcCalls: RpcCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: bulkCatalogSupabaseStub({ calls, rpcCalls }),
    calls: [],
  };

  const digest = await catchRedirect(() =>
    bulkArchiveProducts(productIdsForm([PRODUCT_B])),
  );
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0]?.values, { published: false });
  assert.deepEqual(calls[0]?.ids, [PRODUCT_B]);
  assert.equal(rpcCalls.length, 0);
  assert.match(digest, /1(\+|%20| )formulation(\+|%20| )archived/);
});

// --- 7. Server actions: bulk stock + ledger reason --------------------------

test("bulkSetProductStock calls admin_adjust_product_stock with reason bulk only for non-zero deltas", async () => {
  const calls: TableCall[] = [];
  const rpcCalls: RpcCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: bulkCatalogSupabaseStub({
      calls,
      rpcCalls,
      products: [
        { id: PRODUCT_A, stock: 3 },
        { id: PRODUCT_B, stock: 10 },
        { id: PRODUCT_C, stock: 7 },
      ],
    }),
    calls: [],
  };

  const digest = await catchRedirect(() =>
    bulkSetProductStock(productIdsForm([PRODUCT_A, PRODUCT_B, PRODUCT_C], "7")),
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.op, "select");
  assert.deepEqual(calls[0]?.ids, [PRODUCT_A, PRODUCT_B, PRODUCT_C]);

  assert.equal(rpcCalls.length, 2);
  assert.deepEqual(
    rpcCalls.map((call) => call.name),
    ["admin_adjust_product_stock", "admin_adjust_product_stock"],
  );
  assert.deepEqual(rpcCalls[0]?.args, {
    p_product_id: PRODUCT_A,
    p_new_stock: 7,
    p_reason: "bulk",
  });
  assert.deepEqual(rpcCalls[1]?.args, {
    p_product_id: PRODUCT_B,
    p_new_stock: 7,
    p_reason: "bulk",
  });
  assert.equal(
    rpcCalls.some((call) => call.args.p_product_id === PRODUCT_C),
    false,
    "zero-delta product must not call admin_adjust_product_stock",
  );
  assert.match(digest, /2(\+|%20| )formulation(\+|%20| )stock(\+|%20| )levels(\+|%20| )set(\+|%20| )to(\+|%20| )7/);
});

test("bulkSetProductStock skips every product when stock is unchanged (no RPC or ledger write)", async () => {
  const calls: TableCall[] = [];
  const rpcCalls: RpcCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: bulkCatalogSupabaseStub({
      calls,
      rpcCalls,
      products: [
        { id: PRODUCT_A, stock: 5 },
        { id: PRODUCT_B, stock: 5 },
      ],
    }),
    calls: [],
  };

  const digest = await catchRedirect(() =>
    bulkSetProductStock(productIdsForm([PRODUCT_A, PRODUCT_B], "5")),
  );
  assert.equal(calls.length, 1);
  assert.equal(rpcCalls.length, 0);
  assert.match(digest, /Stock(\+|%20| )was(\+|%20| )already(\+|%20| )at(\+|%20| )that(\+|%20| )level/);
});
