// feature: wishlist
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import { requiresSession } from "../../lib/navigation.ts";
import { wishlistToggleSchema } from "../../lib/validation.ts";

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
const PRODUCT_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_PRODUCT_ID = "22222222-2222-4222-8222-222222222222";
const UNPUBLISHED_PRODUCT_ID = "33333333-3333-4333-8333-333333333333";
const WISHLIST_ROW_ID = "44444444-4444-4444-8444-444444444444";
const MIGRATION = "supabase/migrations/20261224180000_wishlist_items.sql";

type WishlistCall = {
  op: string;
  table?: string;
  values?: Record<string, unknown>;
  filters?: Array<{ column: string; value: unknown }>;
  select?: string;
  order?: { column: string; ascending: boolean };
};

function wishlistSupabaseStub(options: {
  calls: WishlistCall[];
  user?: { id: string } | null;
  productSlug?: string | null;
  existing?: { id: string } | null;
  existingError?: { message: string } | null;
  insertError?: { message: string; code?: string } | null;
  deleteError?: { message: string } | null;
  deleteData?: { id: string } | null;
  listData?: Array<Record<string, unknown>> | null;
  listError?: { message: string } | null;
  idsData?: Array<{ product_id: string }> | null;
  idsError?: { message: string } | null;
}) {
  const user = options.user === undefined ? { id: USER_ID } : options.user;

  function productChain() {
    const filters: Array<{ column: string; value: unknown }> = [];
    const api = {
      select(columns: string) {
        options.calls.push({ op: "select", table: "products", select: columns });
        return api;
      },
      eq(column: string, value: unknown) {
        filters.push({ column, value });
        return api;
      },
      maybeSingle: async () => {
        options.calls.push({ op: "product-slug", table: "products", filters: [...filters] });
        if (options.productSlug === null) {
          return { data: null, error: null };
        }
        return { data: { slug: options.productSlug ?? "kumkumadi" }, error: null };
      },
    };
    return api;
  }

  function wishlistChain() {
    let mode: "select-existing" | "delete" | "insert" | "list" | "ids" | null = null;
    let selectCols: string | null = null;
    const filters: Array<{ column: string; value: unknown }> = [];
    let order: { column: string; ascending: boolean } | undefined;
    let values: Record<string, unknown> | undefined;

    const finish = async () => {
      if (mode === "select-existing") {
        options.calls.push({
          op: "select-existing",
          table: "wishlist_items",
          select: selectCols ?? undefined,
          filters: [...filters],
        });
        return {
          data: options.existing === undefined ? null : options.existing,
          error: options.existingError ?? null,
        };
      }
      if (mode === "list") {
        options.calls.push({
          op: "list",
          table: "wishlist_items",
          select: selectCols ?? undefined,
          filters: [...filters],
          order,
        });
        return {
          data: options.listData === undefined ? [] : options.listData,
          error: options.listError ?? null,
        };
      }
      if (mode === "ids") {
        options.calls.push({
          op: "ids",
          table: "wishlist_items",
          select: selectCols ?? undefined,
          filters: [...filters],
        });
        return {
          data: options.idsData === undefined ? [] : options.idsData,
          error: options.idsError ?? null,
        };
      }
      if (mode === "delete") {
        options.calls.push({
          op: "delete",
          table: "wishlist_items",
          filters: [...filters],
          select: selectCols ?? undefined,
        });
        return {
          data: options.deleteData === undefined ? { id: WISHLIST_ROW_ID } : options.deleteData,
          error: options.deleteError ?? null,
        };
      }
      throw new Error(`unexpected wishlist mode ${mode}`);
    };

    const api: Record<string, unknown> = {
      select(columns: string) {
        selectCols = columns;
        // After delete(), `.select("id")` only shapes the returning payload.
        if (mode === "delete") {
          return api;
        }
        if (columns.includes("products(") || columns.includes("created_at")) {
          mode = "list";
        } else if (columns === "product_id") {
          mode = "ids";
        } else {
          mode = "select-existing";
        }
        return api;
      },
      insert(row: Record<string, unknown>) {
        mode = "insert";
        values = { ...row };
        options.calls.push({ op: "insert", table: "wishlist_items", values });
        return Promise.resolve({ data: null, error: options.insertError ?? null });
      },
      delete() {
        mode = "delete";
        return api;
      },
      eq(column: string, value: unknown) {
        filters.push({ column, value });
        return api;
      },
      order(column: string, opts?: { ascending?: boolean }) {
        order = { column, ascending: opts?.ascending !== false };
        return finish();
      },
      maybeSingle: () => finish(),
      then(onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) {
        return finish().then(onFulfilled, onRejected);
      },
    };
    return api;
  }

  return {
    auth: {
      async getUser() {
        options.calls.push({ op: "getUser" });
        return { data: { user }, error: null };
      },
    },
    from(table: string) {
      if (table === "products") {
        return productChain();
      }
      if (table === "wishlist_items") {
        return wishlistChain();
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
}

let toggleWishlistItem: typeof import("../../app/account/wishlist/actions.ts").toggleWishlistItem;
let removeWishlistItem: typeof import("../../app/account/wishlist/actions.ts").removeWishlistItem;
let listWishlistItems: typeof import("../../lib/queries/account.ts").listWishlistItems;
let listWishlistProductIds: typeof import("../../lib/queries/account.ts").listWishlistProductIds;

before(async () => {
  await enableStubs();
  ({ toggleWishlistItem, removeWishlistItem } = await import("../../app/account/wishlist/actions.ts"));
  ({ listWishlistItems, listWishlistProductIds } = await import("../../lib/queries/account.ts"));
  await disableStubs();
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
});

// --- 1. Migration contract ---------------------------------------------------

test("wishlist_items migration creates unique owner rows and owner-only SELECT/INSERT/DELETE RLS", () => {
  const sql = readRepo(MIGRATION);

  assert.match(sql, /create table public\.wishlist_items/);
  assert.match(sql, /user_id uuid not null references auth\.users/);
  assert.match(sql, /product_id uuid not null references public\.products/);
  assert.match(sql, /unique\s*\(\s*user_id\s*,\s*product_id\s*\)/);
  assert.match(sql, /create index wishlist_items_user_created_idx/);
  assert.match(sql, /user_id,\s*created_at desc/);
  assert.match(sql, /alter table public\.wishlist_items enable row level security/);
  assert.match(sql, /Never reserves or decrements stock|never reserves stock/i);

  assert.match(
    sql,
    /create policy wishlist_items_select_own on public\.wishlist_items\s+for select to authenticated\s+using \(\(select auth\.uid\(\)\) = user_id\)/,
  );
  assert.match(
    sql,
    /create policy wishlist_items_insert_own on public\.wishlist_items\s+for insert to authenticated\s+with check \(\(select auth\.uid\(\)\) = user_id\)/,
  );
  assert.match(
    sql,
    /create policy wishlist_items_delete_own on public\.wishlist_items\s+for delete to authenticated\s+using \(\(select auth\.uid\(\)\) = user_id\)/,
  );
  assert.equal(/for update\b/i.test(sql), false, "wishlist_items must not grant an UPDATE policy");
  assert.equal(/to anon\b/i.test(sql), false, "anon must not receive a wishlist_items policy");
  assert.match(sql, /grant select, insert, delete on public\.wishlist_items to authenticated/);
  assert.match(sql, /revoke all on public\.wishlist_items from anon/);
  assert.equal(/create table public\.profiles/i.test(sql), false);
  assert.equal(/alter table public\.profiles/i.test(sql), false);
  assert.equal(/stock\s*=/i.test(sql), false, "migration must not mutate stock");
});

// --- 2. Zod validation -------------------------------------------------------

test("wishlistToggleSchema accepts a uuid product id and rejects invalid ids", () => {
  assert.equal(wishlistToggleSchema.safeParse({ productId: PRODUCT_ID }).success, true);
  assert.equal(wishlistToggleSchema.safeParse({ productId: "not-a-uuid" }).success, false);
  assert.equal(wishlistToggleSchema.safeParse({ productId: "" }).success, false);
  assert.equal(wishlistToggleSchema.safeParse({}).success, false);
  assert.equal(wishlistToggleSchema.safeParse({ productId: 12 }).success, false);
});

// --- 3. Nav / page / heart UI wiring ----------------------------------------

test("/account/wishlist requires a session; account nav and header menu expose Saved", () => {
  assert.equal(requiresSession("/account/wishlist"), true);
  assert.equal(requiresSession("/account/wishlist?notice=ok"), true);

  const nav = readRepo("components/account/account-nav.tsx");
  assert.match(nav, /href:\s*["']\/account\/wishlist["']/);
  assert.match(nav, /label:\s*["']Saved["']/);

  const menu = readRepo("components/storefront/account-menu.tsx");
  assert.match(menu, /accountLinks/);
  assert.match(menu, /accountLinks\.map/);
  assert.match(menu, /href=\{link\.href\}/);
  assert.match(menu, /\{link\.label\}/);
});

test("wishlist page lists owner items with Add to bag, Remove, and empty-state /shop link", () => {
  const page = readRepo("app/account/wishlist/page.tsx");
  const layout = readRepo("app/account/layout.tsx");
  const actions = readRepo("app/account/wishlist/actions.ts");

  // Layout guards /account/*; page uses session-RLS helper (no requireProfile/getUser).
  assert.match(layout, /getOwnProfileFromSession/);
  assert.match(layout, /redirect\(loginPath\(["']\/account["']\)\)/);
  assert.equal(/requireProfile\s*\(\s*["'`]/m.test(page), false);
  assert.equal(/await\s+requireProfile\s*\(/.test(page), false);
  assert.equal(/supabase\.auth\.getUser|\.auth\.getUser\s*\(/.test(page), false);
  assert.match(page, /listWishlistItemsFromSession\s*\(/);
  assert.match(page, /Nothing saved yet/);
  assert.match(page, /href=["']\/shop["']/);
  assert.match(page, /Browse the dispensary/);
  assert.match(page, /form action=\{removeWishlistItem\}/);
  assert.match(page, /name=["']productId["']/);
  assert.match(page, /Add to bag/);
  assert.match(page, /Remove/);
  assert.match(page, /Saving never holds stock|never holds stock/i);
  assert.match(page, /privatePageMetadata/);
  assert.match(page, /AddButton/);

  assert.match(actions, /"use server"/);
  assert.match(actions, /wishlistToggleSchema/);
  assert.match(actions, /from\(["']wishlist_items["']\)/);
  assert.match(actions, /revalidatePath\(["']\/account\/wishlist["']\)/);
  assert.match(actions, /Never reserves or decrements stock|never reserves or decrements stock/i);
  assert.equal(actions.includes("createAdminClient"), false);
  assert.equal(actions.includes("createServiceClient"), false);
  assert.equal(/from ["']@\/lib\/supabase\/service["']/.test(actions), false);
  assert.equal(/\.update\s*\(/.test(actions), false, "wishlist actions must not UPDATE rows");
  assert.equal(/stock/i.test(actions.replace(/Never reserves or decrements stock/i, "")), false);
});

test("PDP and shop card wire WishlistButton hearts with signed-in saved state", () => {
  const button = readRepo("components/storefront/wishlist-button.tsx");
  const detail = readRepo("components/storefront/product-detail.tsx");
  const shop = readRepo("app/shop/page.tsx");
  const pdp = readRepo("app/products/[slug]/page.tsx");

  assert.match(button, /toggleWishlistItem/);
  assert.match(button, /variant\s*=\s*["']detail["']\s*\|\s*["']card["']|variant\?:\s*"detail"\s*\|\s*"card"/);
  assert.match(button, /Save for later|Remove from saved items/);
  assert.match(button, /\/login\?next=/);
  assert.match(button, /aria-pressed=\{saved\}/);

  assert.match(detail, /WishlistButton/);
  assert.match(detail, /wishlistSaved/);
  assert.match(detail, /variant=["']detail["']/);

  assert.match(shop, /listWishlistProductIdsFromSession/);
  assert.match(shop, /getOwnProfileFromSession/);
  assert.match(shop, /WishlistButton/);
  assert.match(shop, /variant=["']card["']/);
  assert.match(shop, /savedIds\.has\(product\.id\)/);

  assert.match(pdp, /listWishlistProductIdsFromSession/);
  assert.match(pdp, /getOwnProfileFromSession/);
  assert.match(pdp, /wishlistSaved=\{savedIds\.has\(product\.id\)\}/);
});

// --- 4. toggleWishlistItem / removeWishlistItem behavior --------------------

test("toggleWishlistItem rejects an invalid product id without touching the database", async () => {
  const calls: WishlistCall[] = [];
  featureGlob().__featureTest = {
    supabase: wishlistSupabaseStub({ calls }),
    calls: [],
  };

  await enableStubs();
  try {
    const result = await toggleWishlistItem("not-a-uuid");
    assert.deepEqual(result, { ok: false, error: "Choose a formulation." });
  } finally {
    await disableStubs();
  }
  assert.equal(calls.length, 0);
});

test("toggleWishlistItem returns auth when signed out", async () => {
  const calls: WishlistCall[] = [];
  featureGlob().__featureTest = {
    supabase: wishlistSupabaseStub({ calls, user: null }),
    calls: [],
  };

  await enableStubs();
  try {
    const result = await toggleWishlistItem(PRODUCT_ID);
    assert.deepEqual(result, {
      ok: false,
      error: "Sign in to save formulations.",
      code: "auth",
    });
  } finally {
    await disableStubs();
  }
  assert.equal(calls.some((call) => call.op === "getUser"), true);
  assert.equal(calls.some((call) => call.op === "insert" || call.op === "delete"), false);
});

test("toggleWishlistItem inserts for the owner when the product is not saved", async () => {
  const calls: WishlistCall[] = [];
  const revalidateCalls: string[] = [];
  featureGlob().__featureTest = {
    supabase: wishlistSupabaseStub({
      calls,
      existing: null,
      productSlug: "kumkumadi",
    }),
    calls: revalidateCalls,
  };

  await enableStubs();
  try {
    const result = await toggleWishlistItem(PRODUCT_ID);
    assert.deepEqual(result, { ok: true, saved: true });
  } finally {
    await disableStubs();
  }

  const insert = calls.find((call) => call.op === "insert");
  assert.ok(insert);
  assert.deepEqual(insert.values, { user_id: USER_ID, product_id: PRODUCT_ID });
  assert.ok(revalidateCalls.includes("revalidatePath:/account/wishlist"));
  assert.ok(revalidateCalls.includes("revalidatePath:/shop"));
  assert.ok(revalidateCalls.includes("revalidatePath:/products/kumkumadi"));
  assert.equal(calls.some((call) => call.table === "products" && call.op === "update"), false);
});

test("toggleWishlistItem deletes when the product is already saved (idempotent toggle)", async () => {
  const calls: WishlistCall[] = [];
  const revalidateCalls: string[] = [];
  featureGlob().__featureTest = {
    supabase: wishlistSupabaseStub({
      calls,
      existing: { id: WISHLIST_ROW_ID },
      productSlug: "kumkumadi",
    }),
    calls: revalidateCalls,
  };

  await enableStubs();
  try {
    const result = await toggleWishlistItem(PRODUCT_ID);
    assert.deepEqual(result, { ok: true, saved: false });
  } finally {
    await disableStubs();
  }

  const del = calls.find((call) => call.op === "delete");
  assert.ok(del);
  assert.deepEqual(del.filters, [
    { column: "id", value: WISHLIST_ROW_ID },
    { column: "user_id", value: USER_ID },
  ]);
  assert.equal(calls.some((call) => call.op === "insert"), false);
  assert.ok(revalidateCalls.includes("revalidatePath:/account/wishlist"));
});

test("toggleWishlistItem surfaces a duplicate-key insert failure without claiming success", async () => {
  const calls: WishlistCall[] = [];
  featureGlob().__featureTest = {
    supabase: wishlistSupabaseStub({
      calls,
      existing: null,
      insertError: { message: "duplicate key value violates unique constraint", code: "23505" },
    }),
    calls: [],
  };

  await enableStubs();
  try {
    const result = await toggleWishlistItem(PRODUCT_ID);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.error, /already exists|duplicate|unique/i);
    }
  } finally {
    await disableStubs();
  }
  assert.equal(calls.some((call) => call.op === "insert"), true);
});

test("removeWishlistItem rejects an invalid product id without deleting", async () => {
  const calls: WishlistCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    supabase: wishlistSupabaseStub({ calls }),
    calls: [],
  };

  const form = new FormData();
  form.set("productId", "not-a-uuid");

  await enableStubs();
  try {
    const digest = await catchRedirect(() => removeWishlistItem(form));
    assert.match(digest, /Choose(\+|%20| )a(\+|%20| )formulation(\+|%20| )to(\+|%20| )remove/);
  } finally {
    await disableStubs();
  }
  assert.equal(calls.some((call) => call.op === "delete"), false);
});

test("removeWishlistItem deletes only the owner's product row and notices success", async () => {
  const calls: WishlistCall[] = [];
  const revalidateCalls: string[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    supabase: wishlistSupabaseStub({
      calls,
      productSlug: "mindful-herbal-tea",
      deleteData: { id: WISHLIST_ROW_ID },
    }),
    calls: revalidateCalls,
  };

  const form = new FormData();
  form.set("productId", PRODUCT_ID);

  await enableStubs();
  try {
    const digest = await catchRedirect(() => removeWishlistItem(form));
    assert.match(digest, /Removed(\+|%20| )from(\+|%20| )saved(\+|%20| )items/);
  } finally {
    await disableStubs();
  }

  const del = calls.find((call) => call.op === "delete");
  assert.ok(del);
  assert.deepEqual(del.filters, [
    { column: "user_id", value: USER_ID },
    { column: "product_id", value: PRODUCT_ID },
  ]);
  assert.ok(revalidateCalls.includes("revalidatePath:/account/wishlist"));
  assert.ok(revalidateCalls.includes("revalidatePath:/products/mindful-herbal-tea"));
});

test("removeWishlistItem notices when the owner-scoped row is missing", async () => {
  const calls: WishlistCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: USER_ID, role: "customer" },
    supabase: wishlistSupabaseStub({ calls, deleteData: null }),
    calls: [],
  };

  const form = new FormData();
  form.set("productId", OTHER_PRODUCT_ID);

  await enableStubs();
  try {
    const digest = await catchRedirect(() => removeWishlistItem(form));
    assert.match(digest, /could(\+|%20| )not(\+|%20| )be(\+|%20| )found|was(\+|%20| )not(\+|%20| )found/);
  } finally {
    await disableStubs();
  }
  assert.equal(calls.some((call) => call.op === "delete"), true);
});

test("wishlist actions never call stock, cart, or place_order paths", () => {
  const actions = readRepo("app/account/wishlist/actions.ts");
  const queries = readRepo("lib/queries/account.ts");
  const wishlistQueryChunk = queries.slice(queries.indexOf("export interface WishlistItem"));

  assert.equal(/place_order|cart_items|cart_quote/i.test(actions), false);
  assert.equal(/from\(["']products["']\)\.(update|insert)/.test(actions), false);
  assert.equal(/\.update\(\s*\{[^}]*stock/i.test(actions), false);
  assert.equal(/place_order|cart_items|cart_quote/i.test(wishlistQueryChunk), false);
  assert.equal(/\.update\(\s*\{[^}]*stock/i.test(wishlistQueryChunk), false);
  assert.match(actions, /Never reserves or decrements stock/);
  assert.match(wishlistQueryChunk, /Does not touch stock|unpublished products are excluded/i);
});

// --- 5. listWishlistItems / listWishlistProductIds ---------------------------

test("listWishlistItems scopes to the owner, orders newest first, and excludes unpublished products", async () => {
  const calls: WishlistCall[] = [];
  featureGlob().__featureTest = {
    supabase: wishlistSupabaseStub({
      calls,
      listData: [
        {
          id: WISHLIST_ROW_ID,
          product_id: PRODUCT_ID,
          created_at: "2026-12-24T12:00:00.000Z",
          products: {
            id: PRODUCT_ID,
            name: "Kumkumadi",
            slug: "kumkumadi",
            price_cents: 420000,
            image_url: "https://example.com/k.png",
            image_alt: "Kumkumadi",
            stock: 12,
            published: true,
          },
        },
        {
          id: "55555555-5555-4555-8555-555555555555",
          product_id: UNPUBLISHED_PRODUCT_ID,
          created_at: "2026-12-24T11:00:00.000Z",
          products: {
            id: UNPUBLISHED_PRODUCT_ID,
            name: "Hidden Draft",
            slug: "hidden-draft",
            price_cents: 10000,
            image_url: "https://example.com/h.png",
            image_alt: "Hidden",
            stock: 3,
            published: false,
          },
        },
        {
          id: "66666666-6666-4666-8666-666666666666",
          product_id: OTHER_PRODUCT_ID,
          created_at: "2026-12-24T10:00:00.000Z",
          products: null,
        },
      ],
    }),
  };

  const items = await listWishlistItems(USER_ID);
  assert.equal(items.length, 1);
  assert.deepEqual(items[0], {
    id: WISHLIST_ROW_ID,
    productId: PRODUCT_ID,
    createdAt: "2026-12-24T12:00:00.000Z",
    name: "Kumkumadi",
    slug: "kumkumadi",
    priceCents: 420000,
    image: "https://example.com/k.png",
    imageAlt: "Kumkumadi",
    stock: 12,
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.op, "list");
  assert.equal(calls[0]?.table, "wishlist_items");
  assert.deepEqual(calls[0]?.filters, [{ column: "user_id", value: USER_ID }]);
  assert.deepEqual(calls[0]?.order, { column: "created_at", ascending: false });
  assert.match(String(calls[0]?.select), /published/);
});

test("listWishlistItems throws when the query fails", async () => {
  const calls: WishlistCall[] = [];
  featureGlob().__featureTest = {
    supabase: wishlistSupabaseStub({
      calls,
      listData: null,
      listError: { message: "permission denied for table wishlist_items" },
    }),
  };

  await assert.rejects(
    () => listWishlistItems(USER_ID),
    /permission denied for table wishlist_items/,
  );
  assert.equal(calls.length, 1);
});

test("listWishlistProductIds returns an empty set when signed out or on failure", async () => {
  assert.deepEqual(await listWishlistProductIds(null), new Set());
  assert.deepEqual(await listWishlistProductIds(undefined), new Set());

  const failCalls: WishlistCall[] = [];
  featureGlob().__featureTest = {
    supabase: wishlistSupabaseStub({
      calls: failCalls,
      idsError: { message: "permission denied for table wishlist_items" },
    }),
  };
  assert.deepEqual(await listWishlistProductIds(USER_ID), new Set());
  assert.equal(failCalls.length, 1);

  const okCalls: WishlistCall[] = [];
  featureGlob().__featureTest = {
    supabase: wishlistSupabaseStub({
      calls: okCalls,
      idsData: [{ product_id: PRODUCT_ID }, { product_id: OTHER_PRODUCT_ID }],
    }),
  };
  const ids = await listWishlistProductIds(USER_ID);
  assert.deepEqual(ids, new Set([PRODUCT_ID, OTHER_PRODUCT_ID]));
  assert.deepEqual(okCalls[0]?.filters, [{ column: "user_id", value: USER_ID }]);
});
