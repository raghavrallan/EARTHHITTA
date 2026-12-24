// feature: ritual-companions
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import { rankCompanionProducts, type CompanionCandidate, type CompanionCurrent } from "../../lib/catalog.ts";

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

const CURRENT_ID = "11111111-1111-4111-8111-111111111111";
const COLLECTION_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const OTHER_COLLECTION_ID = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";

const current: CompanionCurrent = {
  id: CURRENT_ID,
  ritual: "skincare",
  collectionId: COLLECTION_ID,
  collectionSlug: "face-oils-ubtans",
};

function candidate(
  partial: Partial<CompanionCandidate> & Pick<CompanionCandidate, "id" | "ritual">,
): CompanionCandidate {
  return {
    published: true,
    ...partial,
  };
}

type FilterCall = {
  kind: "eq" | "gt" | "or" | "neq";
  column?: string;
  value?: unknown;
  expression?: string;
};

type QueryCall = {
  table: string;
  select?: string;
  filters: FilterCall[];
  order?: { column: string; ascending: boolean };
  limit?: number;
};

type CompanionStubOptions = {
  calls: QueryCall[];
  products?: Array<Record<string, unknown>> | null;
  productsError?: { message: string } | null;
  ratings?: Array<{ product_id: string; rating: number }> | null;
  ratingsError?: { message: string } | null;
};

function companionSupabaseStub(options: CompanionStubOptions) {
  return {
    from(table: string) {
      const call: QueryCall = { table, filters: [] };
      const api: Record<string, unknown> = {
        select(columns: string) {
          call.select = columns;
          return api;
        },
        eq(column: string, value: unknown) {
          call.filters.push({ kind: "eq", column, value });
          return api;
        },
        neq(column: string, value: unknown) {
          call.filters.push({ kind: "neq", column, value });
          return api;
        },
        or(expression: string) {
          call.filters.push({ kind: "or", expression });
          return api;
        },
        order(column: string, opts?: { ascending?: boolean }) {
          call.order = { column, ascending: opts?.ascending !== false };
          options.calls.push({ ...call, filters: [...call.filters], order: { ...call.order } });
          if (options.productsError) {
            return Promise.resolve({ data: null, error: options.productsError });
          }
          return Promise.resolve({
            data: options.products === undefined ? [] : options.products,
            error: null,
          });
        },
        limit(n: number) {
          call.limit = n;
          options.calls.push({ ...call, filters: [...call.filters], limit: n });
          return Promise.resolve({ data: options.products ?? [], error: null });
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

function productRow(overrides: Record<string, unknown> & { id: string; slug: string; ritual: string }) {
  return {
    name: overrides.name ?? overrides.slug,
    latin: "Botanica",
    badge: "",
    badge_tone: "primary",
    price_cents: 25000,
    stock: 8,
    summary: "A companion formulation.",
    description: "Slow infused.",
    image_url: `https://example.com/${overrides.slug}.jpg`,
    image_alt: overrides.slug,
    collection_id: COLLECTION_ID,
    ...overrides,
  };
}

let listCompanionProducts: typeof import("../../lib/queries/catalog.ts").listCompanionProducts;

before(async () => {
  await enableStubs();
  ({ listCompanionProducts } = await import("../../lib/queries/catalog.ts"));
  await disableStubs();
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
});

// --- 1. rankCompanionProducts -------------------------------------------------

test("rankCompanionProducts defaults to a cap of 3", () => {
  const candidates = [
    candidate({ id: "r1", ritual: "skincare", collectionId: COLLECTION_ID }),
    candidate({ id: "r2", ritual: "skincare", collectionId: COLLECTION_ID }),
    candidate({ id: "r3", ritual: "skincare", collectionId: COLLECTION_ID }),
    candidate({ id: "r4", ritual: "skincare", collectionId: COLLECTION_ID }),
    candidate({ id: "c1", ritual: "teas", collectionId: COLLECTION_ID }),
  ];
  const ranked = rankCompanionProducts(current, candidates);
  assert.equal(ranked.length, 3);
  assert.deepEqual(
    ranked.map((row) => row.id),
    ["r1", "r2", "r3"],
  );
});

test("rankCompanionProducts respects custom limits including 0 and smaller or larger caps", () => {
  const candidates = [
    candidate({ id: "r1", ritual: "skincare" }),
    candidate({ id: "r2", ritual: "skincare" }),
    candidate({ id: "r3", ritual: "skincare" }),
    candidate({ id: "r4", ritual: "skincare" }),
  ];
  assert.deepEqual(rankCompanionProducts(current, candidates, 0), []);
  assert.deepEqual(rankCompanionProducts(current, candidates, -2), []);
  assert.deepEqual(
    rankCompanionProducts(current, candidates, 1).map((row) => row.id),
    ["r1"],
  );
  assert.deepEqual(
    rankCompanionProducts(current, candidates, 2).map((row) => row.id),
    ["r1", "r2"],
  );
  assert.deepEqual(
    rankCompanionProducts(current, candidates, 10).map((row) => row.id),
    ["r1", "r2", "r3", "r4"],
  );
  assert.deepEqual(
    rankCompanionProducts(current, candidates, 2.9).map((row) => row.id),
    ["r1", "r2"],
  );
});

test("rankCompanionProducts excludes self by matching id", () => {
  const candidates = [
    candidate({ id: CURRENT_ID, ritual: "skincare", collectionId: COLLECTION_ID }),
    candidate({ id: "r1", ritual: "skincare", collectionId: COLLECTION_ID }),
    candidate({ id: "c1", ritual: "teas", collectionId: COLLECTION_ID }),
  ];
  const ranked = rankCompanionProducts(current, candidates);
  assert.deepEqual(
    ranked.map((row) => row.id),
    ["r1", "c1"],
  );
  assert.equal(
    ranked.some((row) => row.id === CURRENT_ID),
    false,
  );
});

test("rankCompanionProducts excludes published === false and keeps missing or true", () => {
  const candidates = [
    candidate({ id: "pub-false", ritual: "skincare", published: false }),
    candidate({ id: "pub-true", ritual: "skincare", published: true }),
    candidate({ id: "pub-missing", ritual: "skincare" }),
  ];
  delete (candidates[2] as { published?: boolean }).published;
  const ranked = rankCompanionProducts(current, candidates);
  assert.deepEqual(
    ranked.map((row) => row.id),
    ["pub-true", "pub-missing"],
  );
});

test("rankCompanionProducts ranks same-ritual ahead of same-collection fallback by id and slug", () => {
  const byId = rankCompanionProducts(current, [
    candidate({ id: "c1", ritual: "teas", collectionId: COLLECTION_ID }),
    candidate({ id: "r1", ritual: "skincare", collectionId: OTHER_COLLECTION_ID }),
    candidate({ id: "c2", ritual: "teas", collectionId: COLLECTION_ID }),
    candidate({ id: "r2", ritual: "skincare", collectionId: OTHER_COLLECTION_ID }),
  ]);
  assert.deepEqual(
    byId.map((row) => row.id),
    ["r1", "r2", "c1"],
  );

  const bySlug = rankCompanionProducts(
    { id: CURRENT_ID, ritual: "skincare", collectionSlug: "face-oils-ubtans" },
    [
      candidate({ id: "c1", ritual: "teas", collectionSlug: "face-oils-ubtans" }),
      candidate({ id: "r1", ritual: "skincare", collectionSlug: "teas" }),
      candidate({ id: "c2", ritual: "teas", collectionSlug: "face-oils-ubtans" }),
    ],
  );
  assert.deepEqual(
    bySlug.map((row) => row.id),
    ["r1", "c1", "c2"],
  );
});

test("rankCompanionProducts dedupes multi-input candidates with same-ritual tier winning", () => {
  const shared = candidate({
    id: "both",
    ritual: "skincare",
    collectionId: COLLECTION_ID,
  });
  const ranked = rankCompanionProducts(current, [
    candidate({ id: "c1", ritual: "teas", collectionId: COLLECTION_ID }),
    shared,
    { ...shared },
    candidate({ id: "r2", ritual: "skincare", collectionId: OTHER_COLLECTION_ID }),
    shared,
  ]);
  assert.deepEqual(
    ranked.map((row) => row.id),
    ["both", "r2", "c1"],
  );
  assert.equal(ranked.filter((row) => row.id === "both").length, 1);
});

test("rankCompanionProducts preserves deterministic input order within each tier", () => {
  const ranked = rankCompanionProducts(current, [
    candidate({ id: "c-late", ritual: "teas", collectionId: COLLECTION_ID }),
    candidate({ id: "r-b", ritual: "skincare", collectionId: OTHER_COLLECTION_ID }),
    candidate({ id: "c-early", ritual: "teas", collectionId: COLLECTION_ID }),
    candidate({ id: "r-a", ritual: "skincare", collectionId: OTHER_COLLECTION_ID }),
    candidate({ id: "r-c", ritual: "skincare", collectionId: OTHER_COLLECTION_ID }),
  ]);
  assert.deepEqual(
    ranked.map((row) => row.id),
    ["r-b", "r-a", "r-c"],
  );

  const collectionOnly = rankCompanionProducts(
    { id: CURRENT_ID, ritual: "skincare", collectionId: COLLECTION_ID },
    [
      candidate({ id: "c2", ritual: "teas", collectionId: COLLECTION_ID }),
      candidate({ id: "c1", ritual: "teas", collectionId: COLLECTION_ID }),
      candidate({ id: "c3", ritual: "teas", collectionId: COLLECTION_ID }),
    ],
  );
  assert.deepEqual(
    collectionOnly.map((row) => row.id),
    ["c2", "c1", "c3"],
  );
});

test("rankCompanionProducts excludes unrelated candidates and returns empty when none qualify", () => {
  const unrelated = rankCompanionProducts(current, [
    candidate({ id: "x1", ritual: "teas", collectionId: OTHER_COLLECTION_ID, collectionSlug: "teas" }),
    candidate({ id: "x2", ritual: "teas", collectionSlug: "hair-lip" }),
    candidate({ id: CURRENT_ID, ritual: "skincare", collectionId: COLLECTION_ID }),
    candidate({ id: "x3", ritual: "teas", published: false, collectionId: COLLECTION_ID }),
  ]);
  assert.deepEqual(unrelated, []);

  assert.deepEqual(rankCompanionProducts(current, []), []);
  assert.deepEqual(
    rankCompanionProducts(current, [
      candidate({ id: CURRENT_ID, ritual: "skincare", collectionId: COLLECTION_ID }),
      candidate({ id: "gone", ritual: "skincare", published: false }),
    ]),
    [],
  );
});

// --- 2. listCompanionProducts via @/lib/supabase/public stub -----------------

test("listCompanionProducts queries published ritual-or-collection candidates, excludes self, and ranks", async () => {
  const calls: QueryCall[] = [];
  await enableStubs();
  try {
    featureGlob().__featureTest = {
      supabase: companionSupabaseStub({
        calls,
        products: [
          productRow({ id: "c1", slug: "mint-tea", ritual: "teas", collection_id: COLLECTION_ID }),
          productRow({
            id: "r1",
            slug: "ubtan",
            ritual: "skincare",
            collection_id: OTHER_COLLECTION_ID,
            name: "Ubtan",
          }),
          productRow({
            id: "r2",
            slug: "rose-oil",
            ritual: "skincare",
            collection_id: OTHER_COLLECTION_ID,
            name: "Rose oil",
          }),
          productRow({
            id: "c2",
            slug: "saffron-tea",
            ritual: "teas",
            collection_id: COLLECTION_ID,
            name: "Saffron tea",
          }),
        ],
        ratings: [
          { product_id: "r1", rating: 5 },
          { product_id: "r1", rating: 3 },
          { product_id: "r2", rating: 4 },
        ],
      }),
    };

    const companions = await listCompanionProducts({
      id: CURRENT_ID,
      ritual: "skincare",
      collectionId: COLLECTION_ID,
    });

    // Two same-ritual picks, then collection fallback fills the third slot under the cap of 3.
    assert.deepEqual(
      companions.map((row) => row.id),
      ["r1", "r2", "c1"],
    );
    assert.equal(companions.length, 3);
    assert.equal(companions[0]?.slug, "ubtan");
    assert.equal(companions[0]?.rating, 4);
    assert.equal(companions[0]?.reviewCount, 2);
    assert.equal(companions[0]?.collectionId, OTHER_COLLECTION_ID);
    assert.equal(companions[2]?.collectionId, COLLECTION_ID);
    assert.equal(
      companions.some((row) => row.id === "c2"),
      false,
      "fourth eligible candidate stays outside the cap",
    );

    const productCall = calls.find((c) => c.table === "products");
    assert.ok(productCall, "expected products query");
    assert.match(
      productCall.select ?? "",
      /collection_id/,
    );
    assert.ok(productCall.filters.some((f) => f.kind === "eq" && f.column === "published" && f.value === true));
    assert.ok(productCall.filters.some((f) => f.kind === "neq" && f.column === "id" && f.value === CURRENT_ID));
    assert.ok(
      productCall.filters.some(
        (f) => f.kind === "or" && f.expression === `ritual.eq.skincare,collection_id.eq.${COLLECTION_ID}`,
      ),
    );
    assert.deepEqual(productCall.order, { column: "sort_order", ascending: true });
    assert.ok(calls.some((c) => c.table === "rpc:review_rating_rows"));
  } finally {
    await disableStubs();
  }
});

test("listCompanionProducts returns empty when no candidates qualify and skips ratings", async () => {
  const calls: QueryCall[] = [];
  await enableStubs();
  try {
    featureGlob().__featureTest = {
      supabase: companionSupabaseStub({
        calls,
        products: [],
        ratings: [{ product_id: "unused", rating: 5 }],
      }),
    };
    const companions = await listCompanionProducts({
      id: CURRENT_ID,
      ritual: "skincare",
      collectionId: COLLECTION_ID,
    });
    assert.deepEqual(companions, []);
    assert.ok(calls.some((c) => c.table === "products"));
    assert.equal(
      calls.some((c) => c.table === "rpc:review_rating_rows"),
      false,
      "empty pick must not fetch ratings",
    );
  } finally {
    await disableStubs();
  }
});

test("listCompanionProducts surfaces product and ratings query errors", async () => {
  await enableStubs();
  try {
    featureGlob().__featureTest = {
      supabase: companionSupabaseStub({
        calls: [],
        productsError: { message: "companions boom" },
      }),
    };
    await assert.rejects(
      () =>
        listCompanionProducts({
          id: CURRENT_ID,
          ritual: "skincare",
          collectionId: COLLECTION_ID,
        }),
      /companions boom/,
    );
  } finally {
    await disableStubs();
  }

  await enableStubs();
  try {
    featureGlob().__featureTest = {
      supabase: companionSupabaseStub({
        calls: [],
        products: [productRow({ id: "r1", slug: "ubtan", ritual: "skincare" })],
        ratingsError: { message: "ratings boom" },
      }),
    };
    await assert.rejects(
      () =>
        listCompanionProducts({
          id: CURRENT_ID,
          ritual: "teas",
          collectionId: COLLECTION_ID,
        }),
      /ratings boom/,
    );
  } finally {
    await disableStubs();
  }
});

// --- 3. PDP wiring contracts -------------------------------------------------

test("PDP wires listCompanionProducts into ProductDetail and hides Ritual pairing when empty", () => {
  const page = readRepo("app/products/[slug]/page.tsx");
  assert.match(page, /listCompanionProducts/);
  assert.match(page, /listCompanionProducts\(\{/);
  assert.match(page, /id:\s*product\.id/);
  assert.match(page, /ritual:\s*product\.ritual/);
  assert.match(page, /collectionId:\s*product\.collectionId/);
  assert.match(page, /companions=\{companions\}/);

  const detail = readRepo("components/storefront/product-detail.tsx");
  assert.match(detail, /companions:\s*Product\[\]/);
  assert.match(detail, /companions\.length\s*>\s*0\s*\?/);
  assert.match(detail, /aria-labelledby=["']ritual-pairing-heading["']/);
  assert.match(detail, /Ritual pairing/);
  assert.match(detail, /Designed to Pair/);
  assert.match(detail, /Same-ritual formulations first/);
});

test("catalog companions source keeps published-only self-exclusion and ritual-or-collection query", () => {
  const source = readRepo("lib/queries/catalog.ts");
  assert.match(source, /export async function listCompanionProducts/);
  assert.match(source, /\.eq\(["']published["'],\s*true\)/);
  assert.match(source, /\.neq\(["']id["'],\s*current\.id\)/);
  assert.match(source, /ritual\.eq\.\$\{current\.ritual\},collection_id\.eq\.\$\{current\.collectionId\}/);
  assert.match(source, /rankCompanionProducts/);
});
