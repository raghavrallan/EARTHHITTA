// feature: public-catalog-cache
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import {
  CACHE_TAG_CATEGORIES,
  CACHE_TAG_HOME,
  CACHE_TAG_JOURNAL,
  CACHE_TAG_PRODUCTS,
  CACHE_TAG_SEO,
} from "../../lib/cache/public-catalog-tags.ts";
import {
  CACHEABLE_PUBLIC_API_PATHS,
  routeCachePolicy,
} from "../../lib/cwv-config.ts";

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
const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const PRODUCT_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const PRODUCT_SLUG = "cache-test-oil";
const REVIEW_ID = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";
const COLLECTION_ID = "cccccccc-dddd-4eee-8fff-000000000000";

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

function walkSourceFiles(dir: string, skipDirs: Set<string>): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue;
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) {
      out.push(...walkSourceFiles(path, skipDirs));
      continue;
    }
    if (!/\.(ts|tsx|js|jsx|mjs)$/.test(name)) continue;
    out.push(path);
  }
  return out;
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

function updateTagCalls(calls: string[]): string[] {
  return calls.filter((entry) => entry.startsWith("updateTag:"));
}

function cacheTagCalls(calls: string[]): string[] {
  return calls.filter((entry) => entry.startsWith("cacheTag:"));
}

/** Minimal thenable query builder that records filters and returns canned rows. */
function queryBuilder(options: {
  calls: Array<Record<string, unknown>>;
  table: string;
  rows?: unknown[];
  count?: number;
  error?: { message: string } | null;
  single?: unknown | null;
}) {
  const state: {
    filters: Array<{ op: string; args: unknown[] }>;
    select?: string;
  } = { filters: [] };

  const api: Record<string, unknown> = {
    select(columns: string, opts?: { count?: string }) {
      state.select = columns;
      options.calls.push({
        op: "select",
        table: options.table,
        columns,
        count: opts?.count ?? null,
      });
      return api;
    },
    eq(column: string, value: unknown) {
      state.filters.push({ op: "eq", args: [column, value] });
      options.calls.push({ op: "eq", table: options.table, column, value });
      return api;
    },
    neq(column: string, value: unknown) {
      state.filters.push({ op: "neq", args: [column, value] });
      options.calls.push({ op: "neq", table: options.table, column, value });
      return api;
    },
    gt(column: string, value: unknown) {
      state.filters.push({ op: "gt", args: [column, value] });
      options.calls.push({ op: "gt", table: options.table, column, value });
      return api;
    },
    in(column: string, value: unknown) {
      state.filters.push({ op: "in", args: [column, value] });
      options.calls.push({ op: "in", table: options.table, column, value });
      return api;
    },
    or(value: unknown) {
      state.filters.push({ op: "or", args: [value] });
      options.calls.push({ op: "or", table: options.table, value });
      return api;
    },
    order() {
      return api;
    },
    range() {
      return Promise.resolve({
        data: options.rows ?? [],
        count: options.count ?? (options.rows ?? []).length,
        error: options.error ?? null,
      });
    },
    limit() {
      return Promise.resolve({
        data: options.rows ?? [],
        error: options.error ?? null,
      });
    },
    maybeSingle() {
      return Promise.resolve({
        data: options.single ?? null,
        error: options.error ?? null,
      });
    },
    single() {
      return Promise.resolve({
        data: options.single ?? null,
        error: options.error ?? null,
      });
    },
    then(resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) {
      return Promise.resolve({
        data: options.rows ?? [],
        count: options.count ?? (options.rows ?? []).length,
        error: options.error ?? null,
        filters: state.filters,
      }).then(resolve, reject);
    },
  };
  return api;
}

function catalogSupabaseStub(options: {
  calls: Array<Record<string, unknown>>;
  products?: Array<Record<string, unknown>>;
  productBySlug?: Record<string, unknown> | null;
  stockById?: Map<string, number>;
  journalPosts?: Array<Record<string, unknown>>;
  reviews?: unknown[];
  ratings?: Array<{ product_id: string; rating: number }>;
}) {
  return {
    from(table: string) {
      if (table === "products") {
        return {
          select(columns: string, opts?: { count?: string }) {
            options.calls.push({ op: "select", table, columns, count: opts?.count ?? null });
            const api: Record<string, unknown> = {
              eq(column: string, value: unknown) {
                options.calls.push({ op: "eq", table, column, value });
                return api;
              },
              gt(column: string, value: unknown) {
                options.calls.push({ op: "gt", table, column, value });
                return api;
              },
              neq(column: string, value: unknown) {
                options.calls.push({ op: "neq", table, column, value });
                return api;
              },
              or(value: unknown) {
                options.calls.push({ op: "or", table, value });
                return api;
              },
              in(column: string, ids: string[]) {
                options.calls.push({ op: "in", table, column, ids: [...ids] });
                const stocks = options.stockById ?? new Map();
                const rows = ids.map((id) => ({
                  id,
                  stock: stocks.get(id) ?? 0,
                }));
                return Promise.resolve({ data: rows, error: null });
              },
              order() {
                return api;
              },
              range() {
                return Promise.resolve({
                  data: options.products ?? [],
                  count: (options.products ?? []).length,
                  error: null,
                });
              },
              limit() {
                return Promise.resolve({ data: options.products ?? [], error: null });
              },
              maybeSingle() {
                return Promise.resolve({
                  data: options.productBySlug ?? null,
                  error: null,
                });
              },
            };
            return api;
          },
        };
      }
      if (table === "journal_posts") {
        return queryBuilder({
          calls: options.calls,
          table,
          rows: options.journalPosts ?? [],
        });
      }
      if (table === "collections") {
        return queryBuilder({
          calls: options.calls,
          table,
          rows: [{ slug: "face-oils", name: "Face oils" }],
          single: {
            id: COLLECTION_ID,
            slug: "face-oils",
            name: "Face oils",
            eyebrow: "Oils",
            headline: null,
            description: "Warm face oils.",
            image_url: "https://lh3.googleusercontent.com/x",
            image_alt: "Oils",
          },
        });
      }
      if (table === "product_images" || table === "product_variants") {
        return queryBuilder({
          calls: options.calls,
          table,
          rows: table === "product_variants"
            ? [{ id: "v1", label: "30ml", price_cents: 3200, sku: "SKU", sort_order: 0, active: true }]
            : [],
        });
      }
      return queryBuilder({ calls: options.calls, table, rows: [] });
    },
    async rpc(name: string, args?: Record<string, unknown>) {
      options.calls.push({ op: "rpc", name, args: args ?? {} });
      if (name === "review_rating_rows") {
        return { data: options.ratings ?? [], error: null };
      }
      if (name === "list_reviews") {
        return { data: options.reviews ?? [], error: null };
      }
      return { data: null, error: null };
    },
  };
}

function actionSupabaseStub(options: {
  calls: Array<Record<string, unknown>>;
  productSlug?: string;
  productId?: string;
  reviewProductId?: string;
  updateError?: { message: string } | null;
}) {
  return {
    from(table: string) {
      options.calls.push({ op: "from", table });
      const chain: Record<string, unknown> = {
        select(columns: string) {
          options.calls.push({ op: "select", table, columns });
          return chain;
        },
        update(values: Record<string, unknown>) {
          options.calls.push({ op: "update", table, values: { ...values } });
          return chain;
        },
        insert(values: Record<string, unknown>) {
          options.calls.push({ op: "insert", table, values: { ...values } });
          return chain;
        },
        delete() {
          options.calls.push({ op: "delete", table });
          return chain;
        },
        eq(column: string, value: unknown) {
          options.calls.push({ op: "eq", table, column, value });
          return chain;
        },
        in(column: string, ids: unknown) {
          options.calls.push({
            op: "in",
            table,
            column,
            ids: Array.isArray(ids) ? [...ids] : ids,
          });
          return Promise.resolve({ data: null, error: options.updateError ?? null });
        },
        maybeSingle() {
          if (table === "products") {
            return Promise.resolve({
              data: { slug: options.productSlug ?? PRODUCT_SLUG, stock: 5 },
              error: null,
            });
          }
          if (table === "product_reviews") {
            return Promise.resolve({
              data: { product_id: options.reviewProductId ?? PRODUCT_ID },
              error: null,
            });
          }
          return Promise.resolve({ data: null, error: null });
        },
        single() {
          return Promise.resolve({
            data: { id: options.productId ?? PRODUCT_ID },
            error: null,
          });
        },
        then(resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) {
          return Promise.resolve({
            data: table === "store_settings" || table === "seo_entries" ? [{ id: 1 }] : null,
            error: options.updateError ?? null,
          }).then(resolve, reject);
        },
      };
      return chain;
    },
    async rpc(name: string, args: Record<string, unknown>) {
      options.calls.push({ op: "rpc", name, args: { ...args } });
      return { data: { ok: true }, error: null };
    },
  };
}

let updatePublicCatalogTags: typeof import("../../lib/cache/public-catalog.ts").updatePublicCatalogTags;
let revalidatePublicCatalogTags: typeof import("../../lib/cache/public-catalog.ts").revalidatePublicCatalogTags;
let listCatalog: typeof import("../../lib/queries/catalog.ts").listCatalog;
let getProductBySlug: typeof import("../../lib/queries/catalog.ts").getProductBySlug;
let listPosts: typeof import("../../lib/queries/content.ts").listPosts;
let CACHED_STOCK_PLACEHOLDER: typeof import("../../lib/queries/live-stock.ts").CACHED_STOCK_PLACEHOLDER;
let withLiveStock: typeof import("../../lib/queries/live-stock.ts").withLiveStock;
let withLiveProductStock: typeof import("../../lib/queries/live-stock.ts").withLiveProductStock;
let bulkPublishProducts: typeof import("../../app/admin/actions.ts").bulkPublishProducts;
let bulkArchiveProducts: typeof import("../../app/admin/actions.ts").bulkArchiveProducts;
let bulkSetProductStock: typeof import("../../app/admin/actions.ts").bulkSetProductStock;
let setProductListed: typeof import("../../app/admin/actions.ts").setProductListed;
let deleteProduct: typeof import("../../app/admin/actions.ts").deleteProduct;
let saveCollection: typeof import("../../app/admin/actions.ts").saveCollection;
let saveSeo: typeof import("../../app/admin/actions.ts").saveSeo;
let deleteSeo: typeof import("../../app/admin/actions.ts").deleteSeo;
let saveSettings: typeof import("../../app/admin/actions.ts").saveSettings;
let deleteReviewAction: typeof import("../../app/admin/actions.ts").deleteReviewAction;
let submitReview: typeof import("../../app/checkout/actions.ts").submitReview;
let createBotanical: typeof import("../../app/admin/content/actions.ts").createBotanical;

before(async () => {
  await enableStubs();
  ({
    updatePublicCatalogTags,
    revalidatePublicCatalogTags,
  } = await import("../../lib/cache/public-catalog.ts"));
  ({ listCatalog, getProductBySlug } = await import("../../lib/queries/catalog.ts"));
  ({ listPosts } = await import("../../lib/queries/content.ts"));
  ({
    CACHED_STOCK_PLACEHOLDER,
    withLiveStock,
    withLiveProductStock,
  } = await import("../../lib/queries/live-stock.ts"));
  ({
    bulkPublishProducts,
    bulkArchiveProducts,
    bulkSetProductStock,
    setProductListed,
    deleteProduct,
    saveCollection,
    saveSeo,
    deleteSeo,
    saveSettings,
    deleteReviewAction,
  } = await import("../../app/admin/actions.ts"));
  ({ submitReview } = await import("../../app/checkout/actions.ts"));
  ({ createBotanical } = await import("../../app/admin/content/actions.ts"));
  await disableStubs();
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
});

// --- Tag helpers -------------------------------------------------------------

test("public catalog tag constants are the five broad invalidation names", () => {
  assert.equal(CACHE_TAG_PRODUCTS, "products");
  assert.equal(CACHE_TAG_CATEGORIES, "categories");
  assert.equal(CACHE_TAG_HOME, "home");
  assert.equal(CACHE_TAG_JOURNAL, "journal");
  assert.equal(CACHE_TAG_SEO, "seo");
});

test("next-cache stub records cacheLife cacheTag updateTag and revalidateTag calls", async () => {
  const calls: string[] = [];
  await enableStubs();
  featureGlob().__featureTest = { calls };

  const cache = await import("next/cache");
  cache.cacheLife("hours");
  cache.cacheTag("products", "home");
  cache.updateTag("seo");
  cache.revalidateTag("products", "max");

  assert.deepEqual(calls, [
    "cacheLife",
    "cacheLife:hours",
    "cacheTag",
    "cacheTag:products",
    "cacheTag:home",
    "updateTag",
    "updateTag:seo",
    "revalidateTag",
    "revalidateTag:products:max",
  ]);
});

test("updatePublicCatalogTags and revalidatePublicCatalogTags forward to recorded next/cache APIs", async () => {
  const calls: string[] = [];
  await enableStubs();
  featureGlob().__featureTest = { calls };

  updatePublicCatalogTags(CACHE_TAG_PRODUCTS, CACHE_TAG_HOME);
  revalidatePublicCatalogTags(CACHE_TAG_SEO, CACHE_TAG_JOURNAL);

  assert.deepEqual(updateTagCalls(calls), [
    "updateTag:products",
    "updateTag:home",
  ]);
  assert.ok(calls.includes("revalidateTag:seo:max"));
  assert.ok(calls.includes("revalidateTag:journal:max"));
  assert.equal(
    calls.some((entry) => entry.startsWith("revalidateTag:") && !entry.endsWith(":max")),
    false,
    "route-handler helper must use revalidateTag(tag, 'max')",
  );
});

// --- "use cache" + createPublicClient guard ---------------------------------

test("every use-cache module imports createPublicClient and never cookie createClient", () => {
  const skip = new Set(["node_modules", ".git", ".next", "tests", "docs", "supabase", "scripts"]);
  const useCacheRe = /["']use cache["']/;
  const files = walkSourceFiles(repoRoot, skip).filter((path) => useCacheRe.test(readFileSync(path, "utf8")));
  assert.ok(files.length >= 5, "expected multiple use-cache modules");

  for (const file of files) {
    const rel = relative(repoRoot, file);
    const source = readFileSync(file, "utf8");
    assert.equal(
      /from\s+["']@\/lib\/supabase\/server["']/.test(source),
      false,
      `${rel} must not import @/lib/supabase/server`,
    );
    if (/\.from\s*\(|\.rpc\s*\(/.test(source)) {
      assert.match(source, /createPublicClient/, `${rel} queries Supabase without createPublicClient`);
    }
  }
});

test("check-use-cache-public-client passes on the tree and fails on a violating fixture", () => {
  const script = join(repoRoot, "scripts/check-use-cache-public-client.mjs");
  const ok = spawnSync(process.execPath, [script], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  assert.equal(ok.status, 0, ok.stderr || ok.stdout);
  assert.match(ok.stdout, /check-use-cache-public-client: ok/);

  // Guard only walks the repo tree. Unique dir avoids colliding with a parallel
  // walk of lib/ if another test process runs at the same time.
  const fixtureName = `__cache_guard_fixture_probe__${process.pid}_${Date.now()}`;
  const fixtureDir = join(repoRoot, "lib", fixtureName);
  const fixtureFile = join(fixtureDir, "bad-use-cache.ts");
  mkdirSync(fixtureDir, { recursive: true });
  writeFileSync(
    fixtureFile,
    [
      'import { createClient } from "@/lib/supabase/server";',
      'export async function leak() {',
      '  "use cache";',
      "  const supabase = await createClient();",
      '  return supabase.from("products").select("id");',
      "}",
      "",
    ].join("\n"),
    "utf8",
  );

  try {
    const bad = spawnSync(process.execPath, [script], {
      cwd: repoRoot,
      encoding: "utf8",
    });
    assert.notEqual(bad.status, 0, "guard must fail on cookie createClient inside use cache");
    assert.match(bad.stderr, /use cache/i);
    assert.match(bad.stderr, /supabase\/server|createClient/);
  } finally {
    rmSync(fixtureDir, { recursive: true, force: true });
  }

  assert.equal(existsSync(fixtureFile), false);
});

test("cart checkout account admin order and quote_amounts paths never use use cache cacheLife or revalidateTag for catalog caching", () => {
  const forbiddenRoots = [
    "app/cart",
    "app/account",
    "app/admin",
    "lib/queries/account.ts",
    "lib/queries/commerce.ts",
  ];
  const useCacheRe = /["']use cache["']/;
  const cacheApiRe = /\bcacheLife\s*\(|\bcacheTag\s*\(/;

  for (const root of forbiddenRoots) {
    const abs = join(repoRoot, root);
    const files = statSync(abs).isDirectory()
      ? walkSourceFiles(abs, new Set())
      : [abs];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      const rel = relative(repoRoot, file);
      assert.equal(useCacheRe.test(source), false, `${rel} must not contain "use cache"`);
      assert.equal(cacheApiRe.test(source), false, `${rel} must not call cacheLife/cacheTag`);
    }
  }

  const checkout = readRepo("app/checkout/actions.ts");
  assert.equal(useCacheRe.test(checkout), false);
  assert.equal(cacheApiRe.test(checkout), false);
  assert.match(checkout, /quote_amounts/);
  // submitReview may invalidate catalog tags; money quote path must stay live.
  const quoteBlock = checkout.slice(
    checkout.indexOf("quote_amounts") - 400,
    checkout.indexOf("quote_amounts") + 400,
  );
  assert.equal(/\bupdateTag\b|\bcacheTag\b|\bcacheLife\b/.test(quoteBlock), false);

  const placeOrderSql = walkSourceFiles(join(repoRoot, "supabase/migrations"), new Set())
    .map((path) => readFileSync(path, "utf8"))
    .join("\n");
  assert.equal(/\bupdateTag\b|\brevalidateTag\b|\bcacheTag\b/.test(placeOrderSql), false);
});

// --- Live stock --------------------------------------------------------------

test("live-stock module stays outside use cache and overlays shelf units onto cached placeholders", async () => {
  const liveStockSource = readRepo("lib/queries/live-stock.ts");
  // Directive form only — JSDoc may mention the phrase.
  assert.equal(/^\s*["']use cache["']\s*;?\s*$/m.test(liveStockSource), false);
  assert.equal(/\bcacheLife\s*\(|\bcacheTag\s*\(/.test(liveStockSource), false);
  assert.equal(CACHED_STOCK_PLACEHOLDER, 0);

  const calls: Array<Record<string, unknown>> = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: catalogSupabaseStub({
      calls,
      stockById: new Map([
        [PRODUCT_ID, 0],
        ["other-id", 4],
      ]),
    }),
    calls: [],
  };

  const overlaid = await withLiveStock([
    { id: PRODUCT_ID, stock: 99, name: "Cached as in stock" },
    { id: "other-id", stock: 0, name: "Cached sold out" },
  ]);
  assert.deepEqual(
    overlaid.map((row) => ({ id: row.id, stock: row.stock })),
    [
      { id: PRODUCT_ID, stock: 0 },
      { id: "other-id", stock: 4 },
    ],
  );

  const single = await withLiveProductStock({
    id: PRODUCT_ID,
    slug: PRODUCT_SLUG,
    name: "Cached oil",
    priceCents: 3200,
    ritual: "skincare",
    latin: "Test",
    badge: "Batch",
    badgeTone: "primary",
    rating: null,
    reviewCount: 0,
    summary: "Summary text for the oil.",
    image: "https://lh3.googleusercontent.com/x",
    imageAlt: "Oil",
    stock: 12,
  });
  assert.equal(single.stock, 0);

  const addButton = readRepo("components/storefront/add-button.tsx");
  assert.match(addButton, /soldOut = stock < 1/);
  assert.match(addButton, /Sold through/);
  assert.match(addButton, /disabled=\{pending \|\| soldOut\}/);

  const detail = readRepo("components/storefront/product-detail.tsx");
  assert.match(detail, /stock <= 0 \? "Out of stock"/);
  assert.match(detail, /AddButton[\s\S]*stock=\{product\.stock\}/);

  const shopCards = readRepo("app/shop/page.tsx");
  assert.match(shopCards, /\{product\.stock\} in this batch/);
  assert.match(shopCards, /AddButton productId=\{product\.id\} productName=\{product\.name\} stock=\{product\.stock\}/);

  const collectionView = readRepo("components/storefront/collection-view.tsx");
  assert.match(collectionView, /\{product\.stock\} in this batch/);
  assert.match(collectionView, /AddButton/);

  const pdp = readRepo("app/products/[slug]/page.tsx");
  assert.match(pdp, /withLiveProductStock/);
  assert.match(pdp, /withLiveStock/);
  assert.equal(/^\s*["']use cache["']\s*;?\s*$/m.test(pdp), false);

  const shop = readRepo("app/shop/page.tsx");
  assert.match(shop, /withLiveStock/);
  assert.equal(/^\s*["']use cache["']\s*;?\s*$/m.test(shop), false);
});

test("listCatalog with inStock bypasses the cache while cached rows use the stock placeholder", async () => {
  const catalogSource = readRepo("lib/queries/catalog.ts");
  assert.match(catalogSource, /if \(query\.inStock\)/);
  assert.match(catalogSource, /return fetchCatalogPage\(query\)/);
  assert.match(catalogSource, /withoutCachedStock/);
  assert.match(catalogSource, /CACHED_STOCK_PLACEHOLDER/);

  const productRow = {
    id: PRODUCT_ID,
    slug: PRODUCT_SLUG,
    name: "Cache Test Oil",
    ritual: "skincare",
    latin: "Testus",
    badge: "Batch",
    badge_tone: "primary",
    price_cents: 3200,
    stock: 9,
    summary: "A short summary for the oil.",
    description: "A longer description for the oil.",
    image_url: "https://lh3.googleusercontent.com/x",
    image_alt: "Oil bottle",
  };

  const liveCalls: string[] = [];
  const dbCalls: Array<Record<string, unknown>> = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: catalogSupabaseStub({
      calls: dbCalls,
      products: [productRow],
      ratings: [],
    }),
    calls: liveCalls,
  };

  const livePage = await listCatalog({ inStock: true });
  assert.equal(livePage.products.length, 1);
  assert.equal(livePage.products[0]?.stock, 9);
  assert.equal(cacheTagCalls(liveCalls).length, 0);
  assert.ok(dbCalls.some((call) => call.op === "gt" && call.column === "stock"));

  const cachedCalls: string[] = [];
  const cachedDb: Array<Record<string, unknown>> = [];
  featureGlob().__featureTest = {
    supabase: catalogSupabaseStub({
      calls: cachedDb,
      products: [productRow],
      ratings: [],
    }),
    calls: cachedCalls,
  };

  const cachedPage = await listCatalog({ page: 1 });
  assert.equal(cachedPage.products.length, 1);
  assert.equal(cachedPage.products[0]?.stock, CACHED_STOCK_PLACEHOLDER);
  assert.ok(cacheTagCalls(cachedCalls).includes("cacheTag:products"));
  assert.ok(cacheTagCalls(cachedCalls).includes("cacheTag:categories"));
  assert.ok(cachedCalls.includes("cacheLife:hours"));
  assert.equal(
    cachedDb.some((call) => call.op === "gt" && call.column === "stock"),
    false,
  );
});

test("cached product and journal reads filter published true and active variants", async () => {
  const catalog = readRepo("lib/queries/catalog.ts");
  assert.match(catalog, /\.eq\(["']published["'],\s*true\)/);
  assert.match(catalog, /\.eq\(["']active["'],\s*true\)/);

  const content = readRepo("lib/queries/content.ts");
  assert.match(content, /\.eq\(["']published["'],\s*true\)/);

  const home = readRepo("lib/queries/home.ts");
  assert.match(home, /\.eq\(["']published["'],\s*true\)/);

  const calls: string[] = [];
  const dbCalls: Array<Record<string, unknown>> = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: catalogSupabaseStub({
      calls: dbCalls,
      productBySlug: {
        id: PRODUCT_ID,
        slug: PRODUCT_SLUG,
        name: "Cache Test Oil",
        ritual: "skincare",
        latin: "Testus",
        badge: "Batch",
        badge_tone: "primary",
        price_cents: 3200,
        stock: 3,
        summary: "A short summary for the oil.",
        description: "A longer description for the oil.",
        image_url: "https://lh3.googleusercontent.com/x",
        image_alt: "Oil bottle",
        collection_id: COLLECTION_ID,
      },
      journalPosts: [
        {
          slug: "published-essay",
          category: "Tea",
          title: "Published",
          author: "Desk",
          excerpt: "Published excerpt text.",
          read_minutes: 3,
          image_url: "https://lh3.googleusercontent.com/x",
          image_alt: "Tea",
          published_at: new Date(Date.now() - 60_000).toISOString(),
        },
      ],
      ratings: [],
    }),
    calls,
  };

  const product = await getProductBySlug(PRODUCT_SLUG);
  assert.ok(product);
  assert.equal(product.stock, CACHED_STOCK_PLACEHOLDER);
  assert.ok(
    dbCalls.some(
      (call) => call.op === "eq" && call.table === "products" && call.column === "published" && call.value === true,
    ),
  );
  assert.ok(
    dbCalls.some(
      (call) =>
        call.op === "eq" &&
        call.table === "product_variants" &&
        call.column === "active" &&
        call.value === true,
    ),
  );

  const posts = await listPosts();
  assert.equal(posts.some((post) => post.slug === "cache-leak-proof-draft-essay"), false);
  assert.ok(
    dbCalls.some(
      (call) =>
        call.op === "eq" &&
        call.table === "journal_posts" &&
        call.column === "published" &&
        call.value === true,
    ),
    "listPosts must filter published=true",
  );
  assert.ok(cacheTagCalls(calls).includes("cacheTag:journal"));
});

// --- routeCachePolicy --------------------------------------------------------

test("routeCachePolicy carves out /api/home as cacheable while other /api routes stay dynamic", () => {
  assert.deepEqual([...CACHEABLE_PUBLIC_API_PATHS], ["/api/home"]);
  assert.equal(routeCachePolicy("/api/home"), "cacheable");
  assert.equal(routeCachePolicy("/api/home/"), "cacheable");
  assert.equal(routeCachePolicy("/api/home?x=1"), "cacheable");

  for (const path of [
    "/api",
    "/api/health",
    "/api/newsletter",
    "/api/ops/jobs",
    "/api/razorpay/webhook",
    "/api/homes",
  ]) {
    assert.equal(routeCachePolicy(path), "dynamic", path);
  }
});

// --- Admin / content invalidation map ---------------------------------------

test("admin product publish archive delete and bulk mutations updateTag the products home map", async () => {
  const actions = readRepo("app/admin/actions.ts");
  assert.match(actions, /invalidateProductCatalog\(\[\s*CACHE_TAG_PRODUCTS,\s*CACHE_TAG_HOME,\s*CACHE_TAG_CATEGORIES\]/);
  assert.match(actions, /updatePublicCatalogTags\(CACHE_TAG_PRODUCTS,\s*CACHE_TAG_HOME\)/);

  await enableStubs();

  {
    const calls: string[] = [];
    const dbCalls: Array<Record<string, unknown>> = [];
    featureGlob().__featureTest = {
      profile: { id: ADMIN_ID, role: "admin" },
      supabase: actionSupabaseStub({ calls: dbCalls, productSlug: PRODUCT_SLUG }),
      calls,
    };
    const form = new FormData();
    form.set("id", PRODUCT_ID);
    form.set("published", "true");
    await catchRedirect(() => setProductListed(form));
    assert.ok(updateTagCalls(calls).includes("updateTag:products"));
    assert.ok(updateTagCalls(calls).includes("updateTag:home"));
  }

  {
    const calls: string[] = [];
    const dbCalls: Array<Record<string, unknown>> = [];
    featureGlob().__featureTest = {
      profile: { id: ADMIN_ID, role: "admin" },
      supabase: actionSupabaseStub({ calls: dbCalls, productSlug: PRODUCT_SLUG }),
      calls,
    };
    const form = new FormData();
    form.set("id", PRODUCT_ID);
    await catchRedirect(() => deleteProduct(form));
    assert.ok(updateTagCalls(calls).includes("updateTag:products"));
    assert.ok(updateTagCalls(calls).includes("updateTag:home"));
  }

  {
    const calls: string[] = [];
    const dbCalls: Array<Record<string, unknown>> = [];
    featureGlob().__featureTest = {
      profile: { id: ADMIN_ID, role: "admin" },
      supabase: actionSupabaseStub({ calls: dbCalls }),
      calls,
    };
    const form = new FormData();
    form.append("productIds", PRODUCT_ID);
    await catchRedirect(() => bulkPublishProducts(form));
    assert.deepEqual(updateTagCalls(calls).sort(), ["updateTag:home", "updateTag:products"].sort());
  }

  {
    const calls: string[] = [];
    const dbCalls: Array<Record<string, unknown>> = [];
    featureGlob().__featureTest = {
      profile: { id: ADMIN_ID, role: "admin" },
      supabase: actionSupabaseStub({ calls: dbCalls }),
      calls,
    };
    const form = new FormData();
    form.append("productIds", PRODUCT_ID);
    await catchRedirect(() => bulkArchiveProducts(form));
    assert.deepEqual(updateTagCalls(calls).sort(), ["updateTag:home", "updateTag:products"].sort());
  }
});

test("collection seo settings content and review mutations updateTag the documented tags", async () => {
  const actions = readRepo("app/admin/actions.ts");
  assert.match(actions, /updatePublicCatalogTags\(CACHE_TAG_CATEGORIES,\s*CACHE_TAG_HOME,\s*CACHE_TAG_PRODUCTS\)/);
  assert.match(actions, /updatePublicCatalogTags\(CACHE_TAG_SEO\)/);
  assert.match(actions, /updatePublicCatalogTags\(CACHE_TAG_HOME\)/);
  assert.match(actions, /updatePublicCatalogTags\(CACHE_TAG_JOURNAL,\s*CACHE_TAG_HOME\)/);
  assert.match(actions, /updatePublicCatalogTags\(CACHE_TAG_PRODUCTS,\s*CACHE_TAG_HOME\)/);

  const contentActions = readRepo("app/admin/content/actions.ts");
  assert.match(contentActions, /updatePublicCatalogTags\(CACHE_TAG_HOME\)/);

  const checkout = readRepo("app/checkout/actions.ts");
  assert.match(checkout, /updatePublicCatalogTags\(\s*CACHE_TAG_PRODUCTS,\s*CACHE_TAG_HOME/);

  await enableStubs();

  {
    const calls: string[] = [];
    const dbCalls: Array<Record<string, unknown>> = [];
    featureGlob().__featureTest = {
      profile: { id: ADMIN_ID, role: "admin" },
      supabase: actionSupabaseStub({ calls: dbCalls }),
      calls,
    };
    const form = new FormData();
    form.set("id", COLLECTION_ID);
    form.set("slug", "face-oils-ubtans");
    form.set("name", "Face Oils & Ubtans");
    form.set("headline", "Warm oils");
    form.set("eyebrow", "Skincare");
    form.set("description", "Face oils and ubtans from the workshop.");
    form.set("imageUrl", "https://lh3.googleusercontent.com/earthhitta-collection.jpg");
    form.set("imageAlt", "Collection image");
    form.set("sortOrder", "1");
    await catchRedirect(() => saveCollection(form));
    assert.deepEqual(updateTagCalls(calls).sort(), [
      "updateTag:categories",
      "updateTag:home",
      "updateTag:products",
    ].sort());
  }

  {
    const calls: string[] = [];
    const dbCalls: Array<Record<string, unknown>> = [];
    featureGlob().__featureTest = {
      profile: { id: ADMIN_ID, role: "admin" },
      supabase: actionSupabaseStub({ calls: dbCalls }),
      calls,
    };
    const form = new FormData();
    form.set("path", "/shop");
    form.set("title", "Shop all");
    form.set("description", "Every published Earthhitta formulation.");
    await catchRedirect(() => saveSeo(form));
    assert.deepEqual(updateTagCalls(calls), ["updateTag:seo"]);

    const deleteForm = new FormData();
    deleteForm.set("path", "/shop");
    const deleteCalls: string[] = [];
    featureGlob().__featureTest = {
      profile: { id: ADMIN_ID, role: "admin" },
      supabase: actionSupabaseStub({ calls: [] }),
      calls: deleteCalls,
    };
    await catchRedirect(() => deleteSeo(deleteForm));
    assert.deepEqual(updateTagCalls(deleteCalls), ["updateTag:seo"]);
  }

  {
    const calls: string[] = [];
    const dbCalls: Array<Record<string, unknown>> = [];
    featureGlob().__featureTest = {
      profile: { id: ADMIN_ID, role: "admin" },
      supabase: actionSupabaseStub({ calls: dbCalls }),
      calls,
    };
    const form = new FormData();
    form.set("announcement", "Free delivery over the threshold.");
    form.set("freeShipping", "75");
    form.set("shipping", "8");
    form.set("minimumOrder", "199");
    form.set("taxRateBps", "0");
    form.set("lowStockThreshold", "8");
    await catchRedirect(() => saveSettings(form));
    assert.deepEqual(updateTagCalls(calls), ["updateTag:home"]);
  }

  {
    const calls: string[] = [];
    const dbCalls: Array<Record<string, unknown>> = [];
    featureGlob().__featureTest = {
      profile: { id: ADMIN_ID, role: "admin" },
      supabase: {
        from(table: string) {
          assert.equal(table, "botanicals");
          return {
            insert(values: Record<string, unknown>) {
              dbCalls.push({ op: "insert", table, values: { ...values } });
              return Promise.resolve({ data: null, error: null });
            },
          };
        },
      },
      calls,
    };
    const form = new FormData();
    form.set("origin", "Western Ghats");
    form.set("name", "Amla");
    form.set("latin", "Phyllanthus emblica");
    form.set("body", "Vitamin C rich berry.");
    form.set("icon", "spa");
    form.set("sortOrder", "0");
    await catchRedirect(() => createBotanical(form));
    assert.deepEqual(updateTagCalls(calls), ["updateTag:home"]);
  }

  {
    const calls: string[] = [];
    const dbCalls: Array<Record<string, unknown>> = [];
    featureGlob().__featureTest = {
      profile: { id: ADMIN_ID, role: "admin" },
      supabase: actionSupabaseStub({ calls: dbCalls, reviewProductId: PRODUCT_ID }),
      calls,
    };
    const form = new FormData();
    form.set("reviewId", REVIEW_ID);
    await catchRedirect(() => deleteReviewAction(form));
    assert.ok(updateTagCalls(calls).includes("updateTag:products"));
    assert.ok(updateTagCalls(calls).includes("updateTag:home"));
  }

  {
    const calls: string[] = [];
    const dbCalls: Array<Record<string, unknown>> = [];
    featureGlob().__featureTest = {
      profile: { id: ADMIN_ID, role: "customer" },
      supabase: actionSupabaseStub({ calls: dbCalls }),
      calls,
    };
    const form = new FormData();
    form.set("productId", PRODUCT_ID);
    form.set("rating", "5");
    form.set("body", "This cup was calm and short enough to pass.");
    form.set("location", "Kochi");
    const result = await submitReview({ status: "idle", message: "" }, form);
    assert.equal(result.status, "success");
    assert.ok(updateTagCalls(calls).includes("updateTag:products"));
    assert.ok(updateTagCalls(calls).includes("updateTag:home"));
  }
});

test("stock-only SQL movers do not call updateTag; admin bulk stock still invalidates via shared helper", async () => {
  const checkout = readRepo("app/checkout/actions.ts");
  // Only submitReview invalidates catalog tags; place_order / quote_amounts do not.
  const placeOrderIdx = checkout.indexOf('.rpc("place_order"');
  const quoteIdx = checkout.indexOf('.rpc("quote_amounts"');
  const reviewInvalidateIdx = checkout.indexOf("updatePublicCatalogTags(", checkout.indexOf("export async function submitReview"));
  assert.ok(placeOrderIdx >= 0);
  assert.ok(quoteIdx >= 0);
  assert.ok(reviewInvalidateIdx >= 0);
  assert.ok(
    reviewInvalidateIdx > placeOrderIdx && reviewInvalidateIdx > quoteIdx,
    "updatePublicCatalogTags must not sit in the place_order / quote_amounts paths",
  );
  assert.equal(
    checkout.includes("updatePublicCatalogTags") &&
      /export async function submitReview[\s\S]*updatePublicCatalogTags\(/.test(checkout),
    true,
  );

  const liveStock = readRepo("lib/queries/live-stock.ts");
  assert.equal(/updatePublicCatalogTags|\bupdateTag\s*\(|\brevalidateTag\s*\(/.test(liveStock), false);

  const calls: string[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: {
      from(table: string) {
        assert.equal(table, "products");
        return {
          select() {
            return {
              in() {
                return Promise.resolve({
                  data: [{ id: PRODUCT_ID, stock: 3 }],
                  error: null,
                });
              },
            };
          },
        };
      },
      async rpc() {
        return { data: { ok: true }, error: null };
      },
    },
    calls,
  };
  const form = new FormData();
  form.append("productIds", PRODUCT_ID);
  form.set("stock", "7");
  await catchRedirect(() => bulkSetProductStock(form));
  // Shared revalidateBulkCatalogPaths still tags products/home (publish/archive helper).
  assert.ok(updateTagCalls(calls).includes("updateTag:products"));
  assert.ok(updateTagCalls(calls).includes("updateTag:home"));
});

test("saveProduct wiring includes categories in the invalidation map", () => {
  const actions = readRepo("app/admin/actions.ts");
  assert.match(actions, /export async function saveProduct/);
  assert.match(
    actions,
    /invalidateProductCatalog\(\[\s*CACHE_TAG_PRODUCTS,\s*CACHE_TAG_HOME,\s*CACHE_TAG_CATEGORIES\]/,
  );
  assert.match(actions, /export async function saveJournal/);
  assert.match(actions, /updatePublicCatalogTags\(CACHE_TAG_JOURNAL,\s*CACHE_TAG_HOME\)/);
});

test("prerender call sites defer cached public reads with connection() outside use cache", () => {
  const defer = readRepo("lib/cache/defer-public-read.ts");
  assert.match(defer, /await connection\(\)/);
  assert.equal(/^\s*["']use cache["']\s*;?\s*$/m.test(defer), false);

  const frame = readRepo("components/storefront/store-frame.tsx");
  assert.match(frame, /Suspense/);
  assert.match(frame, /deferPublicCacheToRequest/);

  for (const rel of [
    "app/page.tsx",
    "app/shop/page.tsx",
    "app/products/[slug]/page.tsx",
    "app/api/home/route.ts",
    "app/sitemap.ts",
  ]) {
    assert.match(readRepo(rel), /deferPublicCacheToRequest/, rel);
  }
});
