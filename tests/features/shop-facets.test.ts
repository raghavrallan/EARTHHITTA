// feature: shop-facets
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import {
  shopClearHref,
  shopCollectionParam,
  shopFacetsQuery,
  shopInStockParam,
  shopPageHref,
} from "../../lib/catalog.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestGlob = {
  __featureTest?: {
    supabase?: unknown;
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

const KNOWN = ["teas", "face-oils-ubtans", "hair-lip"] as const;
const COLLECTION_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const PRODUCT_ID = "11111111-1111-4111-8111-111111111111";

type FilterCall = {
  kind: "eq" | "gt" | "or" | "neq";
  column?: string;
  value?: unknown;
  expression?: string;
};

type QueryCall = {
  table: string;
  select?: string;
  count?: string;
  filters: FilterCall[];
  order?: { column: string; ascending: boolean };
  range?: { from: number; to: number };
  limit?: number;
  maybeSingle?: boolean;
};

type CatalogStubOptions = {
  calls: QueryCall[];
  collections?: Array<{
    id: string;
    slug: string;
    name: string;
    eyebrow?: string;
    headline?: string | null;
    description?: string;
    image_url?: string;
    image_alt?: string;
  }> | null;
  collectionError?: { message: string } | null;
  shopCollections?: Array<{ slug: string; name: string }> | null;
  shopCollectionsError?: { message: string } | null;
  products?: Array<Record<string, unknown>> | null;
  productsCount?: number | null;
  productsError?: { message: string } | null;
  ratings?: Array<{ product_id: string; rating: number }> | null;
  ratingsError?: { message: string } | null;
};

function catalogSupabaseStub(options: CatalogStubOptions) {
  return {
    from(table: string) {
      const call: QueryCall = { table, filters: [] };
      let selectCount: string | undefined;

      const api: Record<string, unknown> = {
        select(columns: string, opts?: { count?: string }) {
          call.select = columns;
          if (opts?.count) {
            selectCount = opts.count;
            call.count = opts.count;
          }
          return api;
        },
        eq(column: string, value: unknown) {
          call.filters.push({ kind: "eq", column, value });
          return api;
        },
        gt(column: string, value: unknown) {
          call.filters.push({ kind: "gt", column, value });
          return api;
        },
        or(expression: string) {
          call.filters.push({ kind: "or", expression });
          return api;
        },
        neq(column: string, value: unknown) {
          call.filters.push({ kind: "neq", column, value });
          return api;
        },
        order(column: string, opts?: { ascending?: boolean }) {
          call.order = { column, ascending: opts?.ascending !== false };
          if (table === "collections" && !call.filters.some((f) => f.kind === "eq")) {
            options.calls.push({ ...call, filters: [...call.filters] });
            if (options.shopCollectionsError) {
              return Promise.resolve({ data: null, error: options.shopCollectionsError });
            }
            return Promise.resolve({
              data: options.shopCollections === undefined ? [] : options.shopCollections,
              error: null,
            });
          }
          return api;
        },
        range(from: number, to: number) {
          call.range = { from, to };
          options.calls.push({
            ...call,
            filters: [...call.filters],
            order: call.order ? { ...call.order } : undefined,
            range: { from, to },
            count: selectCount,
          });
          if (options.productsError) {
            return Promise.resolve({ data: null, error: options.productsError, count: null });
          }
          return Promise.resolve({
            data: options.products === undefined ? [] : options.products,
            error: null,
            count: options.productsCount === undefined ? (options.products?.length ?? 0) : options.productsCount,
          });
        },
        limit(n: number) {
          call.limit = n;
          options.calls.push({ ...call, filters: [...call.filters], limit: n });
          return Promise.resolve({ data: options.products ?? [], error: null });
        },
        maybeSingle: async () => {
          call.maybeSingle = true;
          options.calls.push({ ...call, filters: [...call.filters], maybeSingle: true });
          if (options.collectionError) {
            return { data: null, error: options.collectionError };
          }
          const slugFilter = call.filters.find((f) => f.kind === "eq" && f.column === "slug");
          const rows = options.collections === undefined ? [] : options.collections;
          if (rows === null) {
            return { data: null, error: null };
          }
          const match = rows.find((row) => row.slug === slugFilter?.value) ?? null;
          return { data: match, error: null };
        },
      };
      return api;
    },
    async rpc(name: string) {
      options.calls.push({ table: `rpc:${name}`, filters: [] });
      if (name !== "review_rating_rows") {
        throw new Error(`unexpected rpc ${name}`);
      }
      if (options.ratingsError) {
        return { data: null, error: options.ratingsError };
      }
      return { data: options.ratings ?? [], error: null };
    },
  };
}

const sampleProduct = {
  id: PRODUCT_ID,
  slug: "kumkumadi",
  name: "Kumkumadi",
  ritual: "skincare",
  latin: "Crocus sativus",
  badge: "Hero",
  badge_tone: "primary",
  price_cents: 42000,
  stock: 12,
  summary: "Saffron face oil",
  description: "A slow saffron infusion.",
  image_url: "https://example.com/kumkumadi.jpg",
  image_alt: "Bottle of Kumkumadi",
};

let listCatalog: typeof import("../../lib/queries/catalog.ts").listCatalog;
let listShopCollections: typeof import("../../lib/queries/catalog.ts").listShopCollections;

before(async () => {
  await enableStubs();
  ({ listCatalog, listShopCollections } = await import("../../lib/queries/catalog.ts"));
  await disableStubs();
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
});

// --- 1. Pure facet & URL helpers ---------------------------------------------

test("shopCollectionParam keeps valid slugs and rejects wildcards and unknowns", () => {
  assert.equal(shopCollectionParam("teas"), "teas");
  assert.equal(shopCollectionParam("Face-Oils-Ubtans"), "face-oils-ubtans");
  assert.equal(shopCollectionParam("  hair-lip  "), "hair-lip");
  assert.equal(shopCollectionParam("%tea_,oil%"), "teaoil");
  assert.equal(shopCollectionParam("Tea Oil!!"), "teaoil");
  assert.equal(shopCollectionParam(""), "");
  assert.equal(shopCollectionParam(undefined), "");
  assert.equal(shopCollectionParam("%%%"), "");
  assert.equal(shopCollectionParam("teas", KNOWN), "teas");
  assert.equal(shopCollectionParam("unknown", KNOWN), "");
  assert.equal(shopCollectionParam("Face-Oils-Ubtans", KNOWN), "face-oils-ubtans");
  assert.equal(shopCollectionParam("not-a-real-collection", KNOWN), "");
});

test("shopInStockParam accepts 1/true and rejects everything else", () => {
  assert.equal(shopInStockParam("1"), true);
  assert.equal(shopInStockParam("true"), true);
  assert.equal(shopInStockParam("TRUE"), true);
  assert.equal(shopInStockParam(" True "), true);
  assert.equal(shopInStockParam("0"), false);
  assert.equal(shopInStockParam("false"), false);
  assert.equal(shopInStockParam("yes"), false);
  assert.equal(shopInStockParam(""), false);
  assert.equal(shopInStockParam(undefined), false);
  assert.equal(shopInStockParam("  "), false);
});

test("shopFacetsQuery combines q, ritual, collection, in_stock, sort, and page", () => {
  assert.deepEqual(
    shopFacetsQuery(
      {
        q: " saffron ",
        ritual: "skincare",
        collection: "face-oils-ubtans",
        in_stock: "1",
        sort: "price-asc",
        page: "2",
      },
      { knownCollections: KNOWN },
    ),
    {
      q: " saffron ",
      ritual: "skincare",
      sort: "price-asc",
      page: 2,
      collection: "face-oils-ubtans",
      inStock: true,
    },
  );

  assert.deepEqual(
    shopFacetsQuery({
      ritual: "oils",
      sort: "newest",
      collection: "%bad%",
      in_stock: "no",
      page: "nope",
    }),
    {
      q: "",
      ritual: "",
      sort: "featured",
      page: 1,
      collection: "bad",
      inStock: false,
    },
  );

  assert.deepEqual(shopFacetsQuery({ collection: "ghost" }, { knownCollections: KNOWN }), {
    q: "",
    ritual: "",
    sort: "featured",
    page: 1,
    collection: "",
    inStock: false,
  });
});

test("shopPageHref preserves active facets across pagination and omits defaults", () => {
  assert.equal(
    shopPageHref({
      q: "tea",
      ritual: "teas",
      collection: "teas",
      inStock: true,
      sort: "price-desc",
      page: 3,
    }),
    "/shop?q=tea&ritual=teas&collection=teas&in_stock=1&sort=price-desc&page=3",
  );
  assert.equal(
    shopPageHref({ ritual: "skincare", sort: "featured", page: 1, inStock: false }),
    "/shop?ritual=skincare&page=1",
  );
  assert.equal(shopPageHref({ ritual: "", sort: "name", page: 2 }), "/shop?sort=name&page=2");
  assert.equal(shopPageHref({ ritual: "", sort: "featured", page: 1 }), "/shop?page=1");
});

test("shopClearHref returns a clean /shop URL", () => {
  assert.equal(shopClearHref(), "/shop");
});

test("facet changes reset page to 1 while pagination keeps the active params", () => {
  const active = {
    q: "mint",
    ritual: "teas",
    collection: "teas",
    inStock: true,
    sort: "price-asc" as const,
  };
  // Pagination keeps every facet and advances the page.
  assert.equal(
    shopPageHref({ ...active, page: 2 }),
    "/shop?q=mint&ritual=teas&collection=teas&in_stock=1&sort=price-asc&page=2",
  );
  // Changing a facet (or clearing one) always restarts at page 1.
  assert.equal(
    shopPageHref({ ...active, ritual: "skincare", page: 1 }),
    "/shop?q=mint&ritual=skincare&collection=teas&in_stock=1&sort=price-asc&page=1",
  );
  assert.equal(
    shopPageHref({ ...active, collection: undefined, page: 1 }),
    "/shop?q=mint&ritual=teas&in_stock=1&sort=price-asc&page=1",
  );
  assert.equal(
    shopPageHref({ ...active, inStock: false, page: 1 }),
    "/shop?q=mint&ritual=teas&collection=teas&sort=price-asc&page=1",
  );
});

// --- 2. listShopCollections / listCatalog query behavior ---------------------

test("listShopCollections returns slug/name pairs ordered by sort_order", async () => {
  const calls: QueryCall[] = [];
  await enableStubs();
  try {
    featureGlob().__featureTest = {
      supabase: catalogSupabaseStub({
        calls,
        shopCollections: [
          { slug: "teas", name: "Teas" },
          { slug: "face-oils-ubtans", name: "Face oils" },
        ],
      }),
    };
    const rows = await listShopCollections();
    assert.deepEqual(rows, [
      { slug: "teas", name: "Teas" },
      { slug: "face-oils-ubtans", name: "Face oils" },
    ]);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.table, "collections");
    assert.equal(calls[0]?.select, "slug, name");
    assert.deepEqual(calls[0]?.order, { column: "sort_order", ascending: true });
  } finally {
    await disableStubs();
  }
});

test("listShopCollections surfaces a query error", async () => {
  await enableStubs();
  try {
    featureGlob().__featureTest = {
      supabase: catalogSupabaseStub({
        calls: [],
        shopCollectionsError: { message: "collections unavailable" },
      }),
    };
    await assert.rejects(() => listShopCollections(), /collections unavailable/);
  } finally {
    await disableStubs();
  }
});

test("listCatalog filters by collection slug and returns empty when the slug is missing", async () => {
  const calls: QueryCall[] = [];
  await enableStubs();
  try {
    featureGlob().__featureTest = {
      supabase: catalogSupabaseStub({
        calls,
        collections: null,
      }),
    };
    const page = await listCatalog({ collectionSlug: "ghost-collection", page: 1 });
    assert.deepEqual(page.products, []);
    assert.equal(page.total, 0);
    assert.equal(page.collection, null);
    assert.equal(page.pageSize, 12);
    assert.ok(calls.some((c) => c.table === "collections" && c.maybeSingle));
    assert.equal(
      calls.some((c) => c.table === "products"),
      false,
      "missing collection must not query products",
    );
  } finally {
    await disableStubs();
  }
});

test("listCatalog applies published-only, collection, in_stock, ritual, search, sort, and pagination", async () => {
  const calls: QueryCall[] = [];
  await enableStubs();
  try {
    featureGlob().__featureTest = {
      supabase: catalogSupabaseStub({
        calls,
        collections: [
          {
            id: COLLECTION_ID,
            slug: "face-oils-ubtans",
            name: "Face oils & ubtans",
            eyebrow: "Oils",
            headline: "Cold infusions",
            description: "Slow oils.",
            image_url: "https://example.com/oils.jpg",
            image_alt: "Oils",
          },
        ],
        products: [sampleProduct],
        productsCount: 13,
        ratings: [{ product_id: PRODUCT_ID, rating: 5 }],
      }),
    };

    const page = await listCatalog({
      collectionSlug: "face-oils-ubtans",
      ritual: "skincare",
      inStock: true,
      q: "saffron%",
      sort: "price-asc",
      page: 2,
    });

    assert.equal(page.total, 13);
    assert.equal(page.page, 2);
    assert.equal(page.pageSize, 12);
    assert.equal(page.collection?.slug, "face-oils-ubtans");
    assert.equal(page.products.length, 1);
    assert.equal(page.products[0]?.slug, "kumkumadi");
    assert.equal(page.products[0]?.rating, 5);
    assert.equal(page.products[0]?.stock, 12);

    const productCall = calls.find((c) => c.table === "products" && c.range);
    assert.ok(productCall, "expected products range query");
    assert.equal(productCall.count, "exact");
    assert.deepEqual(productCall.range, { from: 12, to: 23 });
    assert.deepEqual(productCall.order, { column: "price_cents", ascending: true });
    assert.ok(productCall.filters.some((f) => f.kind === "eq" && f.column === "published" && f.value === true));
    assert.ok(
      productCall.filters.some((f) => f.kind === "eq" && f.column === "collection_id" && f.value === COLLECTION_ID),
    );
    assert.ok(productCall.filters.some((f) => f.kind === "eq" && f.column === "ritual" && f.value === "skincare"));
    assert.ok(productCall.filters.some((f) => f.kind === "gt" && f.column === "stock" && f.value === 0));
    const search = productCall.filters.find((f) => f.kind === "or");
    // User input was `saffron%`; catalogSearchTerm strips the trailing `%` before wrapping.
    assert.equal(
      search?.expression,
      "name.ilike.%saffron%,summary.ilike.%saffron%,latin.ilike.%saffron%",
    );
  } finally {
    await disableStubs();
  }
});

test("listCatalog in_stock alone uses stock > 0 and featured sort_order", async () => {
  const calls: QueryCall[] = [];
  await enableStubs();
  try {
    featureGlob().__featureTest = {
      supabase: catalogSupabaseStub({
        calls,
        products: [{ ...sampleProduct, stock: 1 }],
        productsCount: 1,
        ratings: [],
      }),
    };
    const page = await listCatalog({ inStock: true });
    assert.equal(page.products[0]?.stock, 1);
    const productCall = calls.find((c) => c.table === "products" && c.range);
    assert.ok(productCall);
    assert.ok(productCall.filters.some((f) => f.kind === "gt" && f.column === "stock" && f.value === 0));
    assert.ok(productCall.filters.some((f) => f.kind === "eq" && f.column === "published" && f.value === true));
    assert.deepEqual(productCall.order, { column: "sort_order", ascending: true });
    assert.equal(
      productCall.filters.some((f) => f.column === "collection_id"),
      false,
    );
  } finally {
    await disableStubs();
  }
});

test("listCatalog sorts by name and price-desc when requested", async () => {
  for (const [sort, column, ascending] of [
    ["name", "name", true],
    ["price-desc", "price_cents", false],
  ] as const) {
    const calls: QueryCall[] = [];
    await enableStubs();
    try {
      featureGlob().__featureTest = {
        supabase: catalogSupabaseStub({
          calls,
          products: [],
          productsCount: 0,
          ratings: [],
        }),
      };
      await listCatalog({ sort, page: 1 });
      const productCall = calls.find((c) => c.table === "products" && c.range);
      assert.ok(productCall, sort);
      assert.deepEqual(productCall.order, { column, ascending });
    } finally {
      await disableStubs();
    }
  }
});

test("listCatalog returns an empty page when products are missing and throws on query errors", async () => {
  await enableStubs();
  try {
    featureGlob().__featureTest = {
      supabase: catalogSupabaseStub({
        calls: [],
        products: null,
        productsCount: 0,
        ratings: [],
      }),
    };
    const empty = await listCatalog({ page: 1 });
    assert.deepEqual(empty.products, []);
    assert.equal(empty.total, 0);
    assert.equal(empty.collection, null);
  } finally {
    await disableStubs();
  }

  await enableStubs();
  try {
    featureGlob().__featureTest = {
      supabase: catalogSupabaseStub({
        calls: [],
        productsError: { message: "products boom" },
      }),
    };
    await assert.rejects(() => listCatalog({ page: 1 }), /products boom/);
  } finally {
    await disableStubs();
  }

  await enableStubs();
  try {
    featureGlob().__featureTest = {
      supabase: catalogSupabaseStub({
        calls: [],
        collectionError: { message: "collections boom" },
      }),
    };
    await assert.rejects(() => listCatalog({ collectionSlug: "teas" }), /collections boom/);
  } finally {
    await disableStubs();
  }
});

test("listCatalog never queries without published=true (unpublished stay out)", async () => {
  const calls: QueryCall[] = [];
  await enableStubs();
  try {
    featureGlob().__featureTest = {
      supabase: catalogSupabaseStub({
        calls,
        products: [sampleProduct],
        productsCount: 1,
        ratings: [],
      }),
    };
    await listCatalog({ q: "kumkumadi", ritual: "skincare", sort: "name", page: 1 });
    const productCall = calls.find((c) => c.table === "products" && c.range);
    assert.ok(productCall);
    const published = productCall.filters.filter((f) => f.column === "published");
    assert.equal(published.length, 1);
    assert.equal(published[0]?.value, true);
  } finally {
    await disableStubs();
  }
});

// --- 3. /shop page facet wiring (source contracts) ---------------------------

test("/shop wires shopFacetsQuery into listCatalog and keys the filters form", () => {
  const page = readRepo("app/shop/page.tsx");
  assert.match(page, /shopFacetsQuery/);
  assert.match(page, /shopClearHref/);
  assert.match(page, /shopPageHref/);
  assert.match(page, /listShopCollections/);
  assert.match(page, /listCatalog\(/);
  assert.match(page, /collectionSlug:\s*query\.collection/);
  assert.match(page, /inStock:\s*query\.inStock/);
  assert.match(
    page,
    /key=\{`\$\{query\.q\}\|\$\{query\.ritual\}\|\$\{query\.collection\}\|\$\{query\.inStock\}\|\$\{query\.sort\}`\}/,
  );
  assert.match(page, /name=["']collection["']/);
  assert.match(page, /name=["']in_stock["']/);
  assert.match(page, /aria-label=["']Filter by collection["']/);
  assert.match(page, /aria-label=["']Stock filter["']/);
  assert.match(page, /aria-current=\{active \? ["']page["'] : undefined\}/);
  assert.match(page, /aria-current=\{query\.inStock \? ["']page["'] : undefined\}/);
  assert.match(page, /href=\{shopClearHref\(\)\}/);
  assert.match(page, /Reset filters/);
  // Facet chip links reset page via facetHref default (patch.page ?? 1).
  assert.match(page, /page:\s*patch\.page\s*\?\?\s*1/);
});

test("catalog query source keeps stock > 0 and published-only filters", () => {
  const source = readRepo("lib/queries/catalog.ts");
  assert.match(source, /inStock\?:\s*boolean/);
  assert.match(source, /\.eq\(["']published["'],\s*true\)/);
  assert.match(source, /\.gt\(["']stock["'],\s*0\)/);
  assert.match(source, /listShopCollections/);
  assert.match(source, /collectionSlug/);
});
