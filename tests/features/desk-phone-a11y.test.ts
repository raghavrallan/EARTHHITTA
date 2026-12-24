// feature: desk-phone-a11y
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import {
  extractProductImagesPath,
  filterDeletableOrphanPaths,
  findOrphanMediaPaths,
  isManagedOrphanPrefix,
  orderRowActionLabel,
  productRowActionLabel,
} from "../../lib/orphan-media.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestGlob = {
  __featureTest?: {
    profile?: { id: string; role: string } | null;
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
const PUBLIC_BASE = "https://project.supabase.co/storage/v1/object/public/product-images";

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

type OrphanCall = {
  op: string;
  table?: string;
  column?: string;
  folder?: string;
  paths?: string[];
};

type StorageFile = {
  name: string;
  id: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  metadata?: { size?: number | null } | null;
};

function orphanMediaSupabaseStub(options: {
  calls: OrphanCall[];
  /** Referenced URLs by table.column. Missing tables return empty pages. */
  referencedByTable?: Record<string, string[]>;
  /** Files keyed by folder path (`products`, `journal`, or nested). */
  filesByFolder?: Record<string, StorageFile[]>;
  removeError?: { message: string } | null;
}) {
  const referencedByTable = options.referencedByTable ?? {};
  const filesByFolder = options.filesByFolder ?? {};

  const columnFor = (table: string): string => {
    if (table === "product_images") {
      return "url";
    }
    return "image_url";
  };

  return {
    from(table: string) {
      return {
        select(column: string) {
          return {
            range(from: number, to: number) {
              options.calls.push({ op: "select", table, column });
              const values = referencedByTable[table] ?? [];
              const page = values.slice(from, to + 1);
              const key = columnFor(table);
              return Promise.resolve({
                data: page.map((value) => ({ [key]: value })),
                error: null,
              });
            },
          };
        },
      };
    },
    storage: {
      from(bucket: string) {
        assert.equal(bucket, "product-images");
        return {
          list(folder: string) {
            options.calls.push({ op: "list", folder });
            return Promise.resolve({
              data: filesByFolder[folder] ?? [],
              error: null,
            });
          },
          remove(paths: string[]) {
            options.calls.push({ op: "remove", paths: [...paths] });
            return Promise.resolve({
              data: null,
              error: options.removeError ?? null,
            });
          },
        };
      },
    },
  };
}

function deleteForm(paths: string[]): FormData {
  const form = new FormData();
  for (const path of paths) {
    form.append("path", path);
  }
  return form;
}

function file(name: string, size = 128): StorageFile {
  return {
    name,
    id: `id-${name}`,
    updated_at: "2026-12-01T00:00:00.000Z",
    metadata: { size },
  };
}

let deleteOrphanMedia: typeof import("../../app/admin/actions.ts").deleteOrphanMedia;

before(async () => {
  await enableStubs();
  ({ deleteOrphanMedia } = await import("../../app/admin/actions.ts"));
  await disableStubs();
});

afterEach(async () => {
  restoreEnv();
  delete featureGlob().__featureTest;
  await disableStubs();
});

// --- 1. Pure helpers: isManagedOrphanPrefix ----------------------------------

test("isManagedOrphanPrefix accepts products/ and journal/ object paths", () => {
  assert.equal(isManagedOrphanPrefix("products/abc.webp"), true);
  assert.equal(isManagedOrphanPrefix("products/nested/leaf.png"), true);
  assert.equal(isManagedOrphanPrefix("journal/post.jpg"), true);
  assert.equal(isManagedOrphanPrefix("journal/2026/note.avif"), true);
});

test("isManagedOrphanPrefix rejects other prefixes, traversal, slashes, empty filename, and whitespace-only", () => {
  assert.equal(isManagedOrphanPrefix("banners/hero.webp"), false);
  assert.equal(isManagedOrphanPrefix("hero.webp"), false);
  assert.equal(isManagedOrphanPrefix("products"), false);
  assert.equal(isManagedOrphanPrefix("journal"), false);
  assert.equal(isManagedOrphanPrefix("/products/abc.webp"), false);
  assert.equal(isManagedOrphanPrefix("products/../secret.webp"), false);
  assert.equal(isManagedOrphanPrefix("products/.."), false);
  assert.equal(isManagedOrphanPrefix("products\\abc.webp"), false);
  assert.equal(isManagedOrphanPrefix("products/"), false);
  assert.equal(isManagedOrphanPrefix("products//abc.webp"), false);
  assert.equal(isManagedOrphanPrefix("products/."), false);
  assert.equal(isManagedOrphanPrefix(""), false);
  assert.equal(isManagedOrphanPrefix("   "), false);
});

// --- 2. Pure helpers: extractProductImagesPath -------------------------------

test("extractProductImagesPath extracts managed paths from public object URLs and raw paths", () => {
  assert.equal(
    extractProductImagesPath(`${PUBLIC_BASE}/products/leaf.webp`),
    "products/leaf.webp",
  );
  assert.equal(
    extractProductImagesPath(`${PUBLIC_BASE}/products/leaf.webp?token=abc&x=1`),
    "products/leaf.webp",
  );
  assert.equal(
    extractProductImagesPath(
      "https://project.supabase.co/storage/v1/object/public/product-images/products%2Fnested%2Fleaf.webp",
    ),
    "products/nested/leaf.webp",
  );
  assert.equal(
    extractProductImagesPath(
      "https://project.supabase.co/storage/v1/object/sign/product-images/journal/essay.jpg",
    ),
    "journal/essay.jpg",
  );
  assert.equal(extractProductImagesPath("products/leaf.webp"), "products/leaf.webp");
  assert.equal(extractProductImagesPath("/products/leaf.webp"), "products/leaf.webp");
  assert.equal(
    extractProductImagesPath("product-images/journal/essay.jpg"),
    "journal/essay.jpg",
  );
});

test("extractProductImagesPath returns null for external URLs, other buckets, and non-managed prefixes", () => {
  assert.equal(extractProductImagesPath("https://cdn.example/products/leaf.webp"), null);
  assert.equal(
    extractProductImagesPath(
      "https://project.supabase.co/storage/v1/object/public/other-bucket/products/leaf.webp",
    ),
    null,
  );
  assert.equal(extractProductImagesPath("ftp://project.supabase.co/products/leaf.webp"), null);
  assert.equal(extractProductImagesPath(""), null);
  assert.equal(extractProductImagesPath("   "), null);
  assert.equal(extractProductImagesPath("products/../x.webp"), null);
});

// --- 3. Pure helpers: findOrphanMediaPaths -----------------------------------

test("findOrphanMediaPaths returns sorted unique managed orphans and skips null empty non-managed refs", () => {
  const bucket = [
    "products/a.webp",
    "products/b.webp",
    "products/a.webp",
    "journal/c.jpg",
    "banners/skip.webp",
    "root.png",
  ];
  const referenced = [
    `${PUBLIC_BASE}/products/a.webp`,
    null,
    undefined,
    "",
    "https://cdn.example/ignore.jpg",
    "product-images/banners/nope.webp",
  ];

  assert.deepEqual(findOrphanMediaPaths(bucket, referenced), [
    "journal/c.jpg",
    "products/b.webp",
  ]);
});

test("findOrphanMediaPaths never returns a referenced managed path", () => {
  const orphans = findOrphanMediaPaths(
    ["products/kept.webp", "journal/essay.jpg"],
    ["products/kept.webp", `${PUBLIC_BASE}/journal/essay.jpg`],
  );
  assert.equal(orphans.includes("products/kept.webp"), false);
  assert.equal(orphans.includes("journal/essay.jpg"), false);
  assert.deepEqual(orphans, []);
});

// --- 4. Pure helpers: filterDeletableOrphanPaths -----------------------------

test("filterDeletableOrphanPaths intersects requested paths with fresh orphans, drops unsafe paths, dedupes, and sorts", () => {
  const currentOrphans = ["products/z.webp", "products/a.webp", "journal/c.jpg"];
  const requested = [
    "products/a.webp",
    `${PUBLIC_BASE}/products/z.webp`,
    "products/a.webp",
    "products/now-referenced.webp",
    "banners/nope.webp",
    "../products/a.webp",
    "/products/a.webp",
    "products/../escape.webp",
    "  ",
  ];

  assert.deepEqual(filterDeletableOrphanPaths(requested, currentOrphans), [
    "products/a.webp",
    "products/z.webp",
  ]);
});

test("filterDeletableOrphanPaths drops a path that became referenced since scan", () => {
  assert.deepEqual(
    filterDeletableOrphanPaths(["products/was-orphan.webp"], ["journal/still-orphan.jpg"]),
    [],
  );
});

// --- 5. Pure helpers: row action labels --------------------------------------

test("productRowActionLabel builds unique labels with formulation name and safe empty fallbacks", () => {
  assert.equal(productRowActionLabel("Edit", "Kumkumadi"), "Edit Kumkumadi");
  assert.equal(productRowActionLabel("Archive", "  Night Oil  "), "Archive Night Oil");
  assert.equal(productRowActionLabel("", "Tea"), "Edit Tea");
  assert.equal(productRowActionLabel("   ", "Tea"), "Edit Tea");
  assert.equal(productRowActionLabel("Delete", ""), "Delete formulation");
  assert.equal(productRowActionLabel("Delete", "   "), "Delete formulation");
});

test("orderRowActionLabel builds unique labels with order number and safe empty fallbacks", () => {
  assert.equal(orderRowActionLabel("Fulfill", "a1b2c3d4"), "Fulfill order a1b2c3d4");
  assert.equal(orderRowActionLabel("Cancel", "  deadbeef  "), "Cancel order deadbeef");
  assert.equal(orderRowActionLabel("", "abcd"), "Act on order abcd");
  assert.equal(orderRowActionLabel("   ", "abcd"), "Act on order abcd");
  assert.equal(orderRowActionLabel("Queue shipment for", ""), "Queue shipment for order order");
  assert.equal(orderRowActionLabel("Cancel", "   "), "Cancel order order");
});

// --- 6. deleteOrphanMedia: requireAdmin gate ---------------------------------

test("deleteOrphanMedia rejects non-admin and signed-out callers before any DB or Storage calls", async () => {
  snapshotEnv();
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const calls: OrphanCall[] = [];

  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "customer" },
    supabase: orphanMediaSupabaseStub({ calls }),
    calls: [],
  };
  const customerDigest = await catchRedirect(() =>
    deleteOrphanMedia(deleteForm(["products/a.webp"])),
  );
  assert.match(customerDigest, /not admin|NEXT_REDIRECT|\/account/);
  assert.equal(calls.length, 0);

  featureGlob().__featureTest = {
    profile: null,
    supabase: orphanMediaSupabaseStub({ calls }),
    calls: [],
  };
  const anonDigest = await catchRedirect(() => deleteOrphanMedia(deleteForm(["products/a.webp"])));
  assert.match(anonDigest, /admin profile not set|NEXT_REDIRECT|login/i);
  assert.equal(calls.length, 0);
});

// --- 7. deleteOrphanMedia: empty selection -----------------------------------

test("deleteOrphanMedia with empty path selection redirects without hitting DB or Storage", async () => {
  snapshotEnv();
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const calls: OrphanCall[] = [];

  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: orphanMediaSupabaseStub({ calls }),
    calls: [],
  };

  const digest = await catchRedirect(() => deleteOrphanMedia(new FormData()));
  assert.match(digest, /\/admin\/operations\?notice=/);
  assert.match(digest, /Select(\+|%20| )at(\+|%20| )least(\+|%20| )one(\+|%20| )orphan/i);
  assert.equal(calls.length, 0);
});

// --- 8. deleteOrphanMedia: fresh DB re-check ---------------------------------

test("deleteOrphanMedia skips a path that is now referenced or outside managed prefixes and redirects when nothing remains", async () => {
  snapshotEnv();
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const calls: OrphanCall[] = [];

  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: orphanMediaSupabaseStub({
      calls,
      referencedByTable: {
        products: [`${PUBLIC_BASE}/products/now-referenced.webp`],
      },
      filesByFolder: {
        products: [file("now-referenced.webp"), file("still-orphan.webp")],
        journal: [],
      },
    }),
    calls: [],
  };

  const referencedDigest = await catchRedirect(() =>
    deleteOrphanMedia(deleteForm(["products/now-referenced.webp"])),
  );
  assert.match(referencedDigest, /\/admin\/operations\?notice=/);
  assert.match(
    referencedDigest,
    /None(\+|%20| )of(\+|%20| )the(\+|%20| )selected(\+|%20| )files(\+|%20| )are(\+|%20| )deletable/i,
  );
  assert.equal(calls.some((call) => call.op === "remove"), false);

  const outsideDigest = await catchRedirect(() =>
    deleteOrphanMedia(deleteForm(["banners/hero.webp", "products/../escape.webp"])),
  );
  assert.match(outsideDigest, /None(\+|%20| )of(\+|%20| )the(\+|%20| )selected(\+|%20| )files/i);
  assert.equal(calls.some((call) => call.op === "remove"), false);
});

// --- 9. deleteOrphanMedia: happy path ----------------------------------------

test("deleteOrphanMedia deletes one verified orphan, revalidates, and uses the singular notice", async () => {
  snapshotEnv();
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const calls: OrphanCall[] = [];
  const revalidateCalls: string[] = [];

  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: orphanMediaSupabaseStub({
      calls,
      referencedByTable: {},
      filesByFolder: {
        products: [file("orphan.webp")],
        journal: [],
      },
    }),
    calls: revalidateCalls,
  };

  const digest = await catchRedirect(() =>
    deleteOrphanMedia(deleteForm(["products/orphan.webp"])),
  );

  const remove = calls.find((call) => call.op === "remove");
  assert.ok(remove);
  assert.deepEqual(remove.paths, ["products/orphan.webp"]);
  assert.ok(revalidateCalls.includes("revalidatePath:/admin/operations"));
  assert.match(digest, /Deleted(\+|%20| )1(\+|%20| )orphan(\+|%20| )image\./);
  assert.equal(/Deleted(\+|%20| )1(\+|%20| )orphan(\+|%20| )images\./.test(digest), false);
});

test("deleteOrphanMedia deletes multiple verified orphans with the plural notice", async () => {
  snapshotEnv();
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const calls: OrphanCall[] = [];
  const revalidateCalls: string[] = [];

  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: orphanMediaSupabaseStub({
      calls,
      referencedByTable: {
        products: [`${PUBLIC_BASE}/products/kept.webp`],
      },
      filesByFolder: {
        products: [file("kept.webp"), file("a.webp"), file("z.webp")],
        journal: [file("essay.jpg")],
      },
    }),
    calls: revalidateCalls,
  };

  const digest = await catchRedirect(() =>
    deleteOrphanMedia(
      deleteForm([
        "products/z.webp",
        "journal/essay.jpg",
        "products/a.webp",
        "products/kept.webp",
      ]),
    ),
  );

  const remove = calls.find((call) => call.op === "remove");
  assert.ok(remove);
  assert.deepEqual(remove.paths, ["journal/essay.jpg", "products/a.webp", "products/z.webp"]);
  assert.equal(remove.paths?.includes("products/kept.webp"), false);
  assert.ok(revalidateCalls.includes("revalidatePath:/admin/operations"));
  assert.match(digest, /Deleted(\+|%20| )3(\+|%20| )orphan(\+|%20| )images\./);
});

// --- 10. deleteOrphanMedia: storage failure ----------------------------------

test("deleteOrphanMedia storage remove failure redirects with a safe generic notice and never leaks raw error text", async () => {
  snapshotEnv();
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const calls: OrphanCall[] = [];

  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: orphanMediaSupabaseStub({
      calls,
      filesByFolder: {
        products: [file("orphan.webp")],
        journal: [],
      },
      removeError: { message: "secret storage explosion SELECT * FROM vault" },
    }),
    calls: [],
  };

  const digest = await catchRedirect(() =>
    deleteOrphanMedia(deleteForm(["products/orphan.webp"])),
  );

  assert.match(digest, /Those(\+|%20| )orphan(\+|%20| )images(\+|%20| )could(\+|%20| )not(\+|%20| )be(\+|%20| )deleted/i);
  assert.equal(digest.includes("secret"), false);
  assert.equal(digest.includes("explosion"), false);
  assert.equal(digest.includes("SELECT"), false);
  assert.equal(digest.includes("vault"), false);
  assert.ok(calls.some((call) => call.op === "remove"));
});

// --- 11. Phone layout + unique a11y + confirmed delete wiring ----------------

test("desk-chrome mobile nav wraps with flex-wrap and does not use overflow-x-auto clipping", () => {
  const chrome = readRepo("app/admin/desk-chrome.tsx");
  const mobileNavMatch = chrome.match(
    /className="desk-chrome-print-hide flex flex-wrap gap-2 border-b[^"]*lg:hidden"/,
  );
  assert.ok(mobileNavMatch, "expected wrapping mobile desk nav");
  assert.match(chrome, /flex flex-wrap gap-2/);
  assert.equal(chrome.includes("overflow-x-auto"), false);
});

test("orders, formulations, and operations wire unique aria-labels and confirmed orphan delete", () => {
  const orders = readRepo("app/admin/orders/page.tsx");
  const operations = readRepo("app/admin/operations/page.tsx");
  const inventory = readRepo("components/admin/operations-inventory.tsx");
  const bulk = readRepo("components/admin/bulk-catalog-panel.tsx");
  const dialog = readRepo("components/admin/formulation-dialog.tsx");
  const confirm = readRepo("components/ui/confirm-submit.tsx");
  const actions = readRepo("app/admin/actions.ts");

  assert.match(orders, /orderRowActionLabel/);
  assert.match(orders, /orderRowActionLabel\(["']Fulfill["']/);
  assert.match(orders, /orderRowActionLabel\(["']Cancel["']/);
  assert.match(orders, /ConfirmSubmit/);
  assert.match(orders, /md:hidden/);

  assert.match(operations, /orderRowActionLabel/);
  assert.match(operations, /orderRowActionLabel\(["']Queue shipment for["']/);
  assert.match(operations, /OperationsInventory/);
  assert.match(operations, /action=\{deleteOrphanMedia\}/);
  assert.match(operations, /ConfirmSubmit/);
  assert.match(operations, /Delete selected orphans/);
  assert.match(operations, /aria-label=\{`Select orphan \$\{row\.path\}`\}/);
  assert.match(operations, /md:hidden/);

  assert.match(dialog, /from ["']@\/lib\/orphan-media["']/);
  assert.match(dialog, /productRowActionLabel/);
  assert.match(dialog, /export function FormulationEditTrigger/);
  assert.match(dialog, /aria-label=\{productRowActionLabel\(label, name\)\}/);
  assert.match(dialog, /productRowActionLabel\(typeof trigger === ["']string["'] \? trigger : ["']Edit["'], product\.name\)/);
  assert.match(dialog, /ariaLabel=\{productRowActionLabel\(["']Archive["'], product\.name\)\}/);
  assert.match(dialog, /aria-label=\{productRowActionLabel\(["']Put back["'], product\.name\)\}/);
  assert.match(dialog, /ariaLabel=\{productRowActionLabel\(["']Delete["'], product\.name\)\}/);
  assert.match(dialog, /ConfirmSubmit/);
  assert.match(dialog, /useId\(/);
  assert.match(dialog, /const headingId = useId\(\)/);
  assert.match(dialog, /aria-labelledby=\{headingId\}/);
  assert.match(dialog, /<h2 id=\{headingId\}/);
  assert.equal(dialog.includes('id={`formulation-${product.id}`}'), false);
  assert.equal(dialog.includes('id="formulation-new"'), false);

  const bulkDialogMounts = bulk.match(/<FormulationDialog\b/g) ?? [];
  assert.equal(bulkDialogMounts.length, 1, "bulk catalog mounts a single FormulationDialog");
  assert.match(bulk, /\{openProduct \? \(\s*<FormulationDialog\b/);
  assert.match(bulk, /FormulationEditTrigger/);
  assert.match(bulk, /hideTrigger/);
  assert.match(bulk, /setOpenProduct/);
  assert.match(bulk, /aria-label=\{`Select \$\{product\.name\}`\}/);
  assert.match(bulk, /aria-label=\{`Select \$\{editingProduct\.name\}`\}/);
  assert.match(bulk, /md:hidden/);
  assert.match(bulk, /ProductMobileCard/);
  assert.equal(
    /function ProductMobileCard[\s\S]*?<FormulationDialog\b/.test(bulk),
    false,
    "FormulationDialog must not sit inside ProductMobileCard",
  );
  const bulkTable = bulk.match(/<DeskTable[\s\S]*?<\/DeskTable>/);
  assert.ok(bulkTable, "expected bulk catalog DeskTable");
  assert.equal(
    bulkTable[0].includes("<FormulationDialog"),
    false,
    "desktop bulk rows must not mount FormulationDialog",
  );
  assert.match(bulkTable[0], /FormulationEditTrigger/);

  const inventoryDialogMounts = inventory.match(/<FormulationDialog\b/g) ?? [];
  assert.equal(
    inventoryDialogMounts.length,
    1,
    "operations inventory mounts a single FormulationDialog",
  );
  assert.match(inventory, /\{openProduct \? \(\s*<FormulationDialog\b/);
  assert.match(inventory, /FormulationEditTrigger/);
  assert.match(inventory, /hideTrigger/);
  assert.match(inventory, /setOpenProduct/);
  assert.match(inventory, /md:hidden/);
  const inventoryTable = inventory.match(/<DeskTable[\s\S]*?<\/DeskTable>/);
  assert.ok(inventoryTable, "expected operations inventory DeskTable");
  assert.equal(
    inventoryTable[0].includes("<FormulationDialog"),
    false,
    "desktop inventory rows must not mount FormulationDialog",
  );
  assert.match(inventoryTable[0], /FormulationEditTrigger/);
  assert.equal(
    /inventory\.map\([\s\S]*?<FormulationDialog\b/.test(inventory),
    false,
    "FormulationDialog must not sit inside inventory.map loops",
  );

  assert.equal(productRowActionLabel("Edit", "Kumkumadi"), "Edit Kumkumadi");
  assert.equal(productRowActionLabel("Archive", "Kumkumadi"), "Archive Kumkumadi");
  assert.equal(productRowActionLabel("Delete", "Kumkumadi"), "Delete Kumkumadi");
  assert.equal(productRowActionLabel("Put back", "Night Oil"), "Put back Night Oil");

  assert.match(confirm, /aria-label=\{ariaLabel\}/);
  assert.match(actions, /export async function deleteOrphanMedia/);
  assert.match(actions, /await requireAdmin\(\)/);
  assert.match(actions, /resolveDeletableOrphanPaths/);
  assert.match(actions, /\.from\(PRODUCT_IMAGES_BUCKET\)\.remove/);
  assert.match(actions, /revalidatePath\(["']\/admin\/operations["']\)/);
  assert.match(actions, /Deleted 1 orphan image\./);
  assert.match(actions, /Deleted \$\{count\} orphan images\./);
});
