// feature: home-cms
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import {
  INT4_MAX,
  botanicalWritePayload,
  craftStepWritePayload,
  editorialStorefrontPaths,
  editorialWritePayload,
  formatEditorialExtra,
  mapContentCmsError,
  optionalFormValue,
  parseContentEditParam,
  parseContentSlug,
  parseContentTab,
  parseContentUuid,
  parseEditorialExtra,
  parseNonNegativeInt,
  validateBotanicalInput,
  validateCraftStepInput,
  validateEditorialInput,
} from "../../lib/content-cms.ts";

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
const ROW_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const OTHER_ROW_ID = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";
const ALLOWED_IMAGE = "https://lh3.googleusercontent.com/earthhitta-editorial.jpg";

type TableCall = {
  op: string;
  table?: string;
  values?: Record<string, unknown>;
  filters?: Array<{ column: string; value: unknown }>;
  select?: string;
};

function contentCmsSupabaseStub(options: {
  calls: TableCall[];
  insertError?: { message: string; code?: string } | null;
  updateData?: Record<string, unknown> | null;
  updateError?: { message: string; code?: string } | null;
  deleteData?: Array<Record<string, unknown>> | null;
  deleteError?: { message: string; code?: string } | null;
  allowedTables?: string[];
}) {
  const allowed = new Set(options.allowedTables ?? ["botanicals", "craft_steps", "editorial_pages"]);
  return {
    from(table: string) {
      assert.ok(allowed.has(table), `unexpected table ${table}`);
      return {
        insert(values: Record<string, unknown>) {
          options.calls.push({ op: "insert", table, values: { ...values } });
          return Promise.resolve({ data: null, error: options.insertError ?? null });
        },
        update(values: Record<string, unknown>) {
          const filters: Array<{ column: string; value: unknown }> = [];
          let selectCols = "";
          const api = {
            eq(column: string, value: unknown) {
              filters.push({ column, value });
              return api;
            },
            select(cols: string) {
              selectCols = cols;
              return api;
            },
            maybeSingle: async () => {
              options.calls.push({
                op: "update",
                table,
                values: { ...values },
                filters: [...filters],
                select: selectCols,
              });
              const fallback =
                table === "editorial_pages"
                  ? { slug: String(values.slug ?? "story") }
                  : { id: ROW_ID };
              return {
                data: options.updateData === undefined ? fallback : options.updateData,
                error: options.updateError ?? null,
              };
            },
          };
          return api;
        },
        delete() {
          const filters: Array<{ column: string; value: unknown }> = [];
          let selectCols = "";
          const api = {
            eq(column: string, value: unknown) {
              filters.push({ column, value });
              return api;
            },
            select(cols: string) {
              selectCols = cols;
              options.calls.push({
                op: "delete",
                table,
                filters: [...filters],
                select: selectCols,
              });
              const fallback =
                table === "editorial_pages"
                  ? [{ slug: String(filters[0]?.value ?? "story") }]
                  : [{ id: String(filters[0]?.value ?? ROW_ID) }];
              return Promise.resolve({
                data: options.deleteData === undefined ? fallback : options.deleteData,
                error: options.deleteError ?? null,
              });
            },
          };
          return api;
        },
      };
    },
  };
}

function validBotanicalForm(overrides: Record<string, string | null | undefined> = {}): FormData {
  const form = new FormData();
  const defaults: Record<string, string> = {
    origin: "Western Ghats",
    name: "Amla",
    latin: "Phyllanthus emblica",
    body: "Vitamin C rich berry for tonic oils.",
    icon: "spa",
    sortOrder: "1",
  };
  const fields = { ...defaults, ...overrides };
  for (const [key, value] of Object.entries(fields)) {
    if (value != null && value !== "") {
      form.set(key, value);
    }
  }
  return form;
}

function validCraftForm(overrides: Record<string, string | null | undefined> = {}): FormData {
  const form = new FormData();
  const defaults: Record<string, string> = {
    stepNumber: "01",
    title: "Harvest",
    body: "Hand-picked botanicals at dawn.",
    icon: "agriculture",
    label: "Field",
    sortOrder: "2",
  };
  const fields = { ...defaults, ...overrides };
  for (const [key, value] of Object.entries(fields)) {
    if (value != null && value !== "") {
      form.set(key, value);
    }
  }
  return form;
}

function validEditorialForm(overrides: Record<string, string | null | undefined> = {}): FormData {
  const form = new FormData();
  const defaults: Record<string, string> = {
    slug: "story",
    kicker: "Our story",
    title: "Earthhitta",
    subtitle: "Botanical wellness",
    body: "We craft small-batch oils and teas.",
    imageUrl: ALLOWED_IMAGE,
    imageAlt: "Apothecary shelf",
    extra: '{"hero":true}',
  };
  const fields = { ...defaults, ...overrides };
  for (const [key, value] of Object.entries(fields)) {
    if (value != null && value !== "") {
      form.set(key, value);
    }
  }
  return form;
}

let createBotanical: typeof import("../../app/admin/content/actions.ts").createBotanical;
let updateBotanical: typeof import("../../app/admin/content/actions.ts").updateBotanical;
let deleteBotanical: typeof import("../../app/admin/content/actions.ts").deleteBotanical;
let createCraftStep: typeof import("../../app/admin/content/actions.ts").createCraftStep;
let updateCraftStep: typeof import("../../app/admin/content/actions.ts").updateCraftStep;
let deleteCraftStep: typeof import("../../app/admin/content/actions.ts").deleteCraftStep;
let createEditorialPage: typeof import("../../app/admin/content/actions.ts").createEditorialPage;
let updateEditorialPage: typeof import("../../app/admin/content/actions.ts").updateEditorialPage;
let deleteEditorialPage: typeof import("../../app/admin/content/actions.ts").deleteEditorialPage;

before(async () => {
  await enableStubs();
  ({
    createBotanical,
    updateBotanical,
    deleteBotanical,
    createCraftStep,
    updateCraftStep,
    deleteCraftStep,
    createEditorialPage,
    updateEditorialPage,
    deleteEditorialPage,
  } = await import("../../app/admin/content/actions.ts"));
  await disableStubs();
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
});

// --- 1. Pure helpers: FormData optional + slug/uuid/tab ----------------------

test("optionalFormValue maps null and File to undefined and passes strings through", () => {
  assert.equal(optionalFormValue(null), undefined);
  assert.equal(optionalFormValue(undefined), undefined);
  assert.equal(optionalFormValue("Amla"), "Amla");
  assert.equal(optionalFormValue(""), "");
  assert.equal(optionalFormValue(new File(["x"], "icon.bin")), undefined);
});

test("parseContentUuid parseContentSlug parseContentTab and parseContentEditParam guard desk query params", () => {
  assert.deepEqual(parseContentUuid(ROW_ID), { ok: true, id: ROW_ID });
  assert.deepEqual(parseContentUuid(` ${ROW_ID} `), { ok: true, id: ROW_ID });
  assert.equal(parseContentUuid("not-a-uuid").ok, false);
  assert.equal(parseContentUuid("").ok, false);
  assert.equal(parseContentUuid(null).ok, false);
  assert.equal(parseContentUuid(12).ok, false);

  assert.deepEqual(parseContentSlug("  Story "), { ok: true, slug: "story" });
  assert.equal(parseContentSlug("Bad Slug").ok, false);
  assert.equal(parseContentSlug("leading-").ok, false);
  assert.equal(parseContentSlug("-leading").ok, false);
  assert.equal(parseContentSlug("double--hyphen").ok, false);
  assert.equal(parseContentSlug("../escape").ok, false);
  assert.equal(parseContentSlug("").ok, false);
  assert.equal(parseContentSlug(null).ok, false);

  assert.equal(parseContentTab("botanicals"), "botanicals");
  assert.equal(parseContentTab("craft"), "craft");
  assert.equal(parseContentTab("editorial"), "editorial");
  assert.equal(parseContentTab("unknown"), "botanicals");
  assert.equal(parseContentTab(null), "botanicals");
  assert.equal(parseContentTab(undefined), "botanicals");

  assert.equal(parseContentEditParam("botanicals", "new"), "new");
  assert.equal(parseContentEditParam("botanicals", ROW_ID), ROW_ID);
  assert.equal(parseContentEditParam("botanicals", "not-uuid"), null);
  assert.equal(parseContentEditParam("craft", ""), null);
  assert.equal(parseContentEditParam("editorial", "new"), "new");
  assert.equal(parseContentEditParam("editorial", "  Story "), "story");
  assert.equal(parseContentEditParam("editorial", "Bad Slug"), null);
  assert.equal(parseContentEditParam("editorial", null), null);
});

test("parseNonNegativeInt rejects floats negatives hex scientific and values above INT4_MAX", () => {
  const rejected = [
    null,
    undefined,
    true,
    false,
    [],
    {},
    "",
    "   ",
    "-1",
    -1,
    "1.5",
    1.5,
    "0x10",
    "1e2",
    String(INT4_MAX + 1),
    INT4_MAX + 1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
  ];
  for (const raw of rejected) {
    const result = parseNonNegativeInt(raw, "empty", "invalid");
    assert.equal(result.ok, false, `expected reject for ${String(raw)}`);
  }

  for (const [raw, expected] of [
    [0, 0],
    ["0", 0],
    [" 42 ", 42],
    [INT4_MAX, INT4_MAX],
    [String(INT4_MAX), INT4_MAX],
  ] as const) {
    const result = parseNonNegativeInt(raw, "empty", "invalid");
    assert.equal(result.ok, true, `expected accept for ${String(raw)}`);
    if (result.ok) {
      assert.equal(result.value, expected);
    }
  }
});

// --- 2. Botanical / craft / editorial validation -----------------------------

test("validateBotanicalInput trims a valid row and botanicalWritePayload keeps snake_case fields", () => {
  const parsed = validateBotanicalInput({
    origin: "  Western Ghats  ",
    name: "  Amla  ",
    latin: "  Phyllanthus emblica  ",
    body: "  Vitamin C rich berry.  ",
    icon: "  spa  ",
    sort_order: "0",
  });
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.deepEqual(parsed.data, {
      origin: "Western Ghats",
      name: "Amla",
      latin: "Phyllanthus emblica",
      body: "Vitamin C rich berry.",
      icon: "spa",
      sort_order: 0,
    });
    assert.deepEqual(botanicalWritePayload(parsed.data), parsed.data);
  }
});

test("validateBotanicalInput rejects blank required fields and bad sort_order", () => {
  assert.equal(
    validateBotanicalInput({
      origin: "",
      name: "Amla",
      latin: "Phyllanthus emblica",
      body: "Body",
      icon: "spa",
      sort_order: "1",
    }).ok,
    false,
  );
  assert.equal(
    validateBotanicalInput({
      origin: "Origin",
      name: "Amla",
      latin: "Phyllanthus emblica",
      body: "Body",
      icon: "spa",
      sort_order: undefined,
    }).ok,
    false,
  );
  assert.equal(
    validateBotanicalInput({
      origin: "Origin",
      name: "Amla",
      latin: "Phyllanthus emblica",
      body: "Body",
      icon: "spa",
      sort_order: "-1",
    }).ok,
    false,
  );
  assert.equal(
    validateBotanicalInput({
      origin: "Origin",
      name: "Amla",
      latin: "Phyllanthus emblica",
      body: "Body",
      icon: "spa",
      sort_order: "1.5",
    }).ok,
    false,
  );
  assert.equal(
    validateBotanicalInput({
      origin: "Origin",
      name: "Amla",
      latin: "Phyllanthus emblica",
      body: "Body",
      icon: "spa",
      sort_order: "not-a-number",
    }).ok,
    false,
  );
  assert.equal(
    validateBotanicalInput({
      origin: "Origin",
      name: "Amla",
      latin: "Phyllanthus emblica",
      body: "Body",
      icon: "spa",
      sort_order: String(INT4_MAX + 1),
    }).ok,
    false,
  );
});

test("validateCraftStepInput trims a valid row and rejects required / sort_order failures", () => {
  const parsed = validateCraftStepInput({
    step_number: " 01 ",
    title: " Harvest ",
    body: " Hand-picked. ",
    icon: " agriculture ",
    label: " Field ",
    sort_order: "3",
  });
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.deepEqual(parsed.data, {
      step_number: "01",
      title: "Harvest",
      body: "Hand-picked.",
      icon: "agriculture",
      label: "Field",
      sort_order: 3,
    });
    assert.deepEqual(craftStepWritePayload(parsed.data), parsed.data);
  }

  assert.equal(
    validateCraftStepInput({
      step_number: "",
      title: "Harvest",
      body: "Body",
      icon: "spa",
      label: "Field",
      sort_order: "1",
    }).ok,
    false,
  );
  assert.equal(
    validateCraftStepInput({
      step_number: "01",
      title: "Harvest",
      body: "Body",
      icon: "spa",
      label: "Field",
      sort_order: "-1",
    }).ok,
    false,
  );
  assert.equal(
    validateCraftStepInput({
      step_number: "01",
      title: "Harvest",
      body: "Body",
      icon: "spa",
      label: "Field",
      sort_order: "1e2",
    }).ok,
    false,
  );
});

test("validateEditorialInput normalizes slug, allow-lists image hosts, and parses extra JSON", () => {
  const parsed = validateEditorialInput({
    slug: "  Story ",
    kicker: "  Our story  ",
    title: "  Earthhitta  ",
    subtitle: "  Botanical  ",
    body: "  We craft oils.  ",
    image_url: `  ${ALLOWED_IMAGE}  `,
    image_alt: "  Shelf  ",
    extra: '  {"hero":true}  ',
  });
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.slug, "story");
    assert.equal(parsed.data.kicker, "Our story");
    assert.equal(parsed.data.title, "Earthhitta");
    assert.equal(parsed.data.subtitle, "Botanical");
    assert.equal(parsed.data.body, "We craft oils.");
    assert.equal(parsed.data.image_url, ALLOWED_IMAGE);
    assert.equal(parsed.data.image_alt, "Shelf");
    assert.deepEqual(parsed.data.extra, { hero: true });
    assert.deepEqual(editorialWritePayload(parsed.data), parsed.data);
  }

  const blankImage = validateEditorialInput({
    slug: "faq",
    title: "FAQ",
    body: "Answers live here.",
    image_url: "   ",
    extra: "",
  });
  assert.equal(blankImage.ok, true);
  if (blankImage.ok) {
    assert.equal(blankImage.data.image_url, null);
    assert.deepEqual(blankImage.data.extra, {});
  }
});

test("validateEditorialInput rejects invalid slugs, image URLs, and non-object extra JSON", () => {
  // Uppercase alone is normalized via trim+toLowerCase; charset / shape failures stay rejected.
  const upperOk = validateEditorialInput({
    slug: "STORY",
    title: "Title",
    body: "Body copy for editorial.",
  });
  assert.equal(upperOk.ok, true);
  if (upperOk.ok) {
    assert.equal(upperOk.data.slug, "story");
  }

  const badSlugs = [
    "Bad Slug",
    "double--hyphen",
    "-leading",
    "trailing-",
    "../escape",
    "path/traversal",
    "has spaces",
  ];
  for (const slug of badSlugs) {
    const result = validateEditorialInput({
      slug,
      title: "Title",
      body: "Body copy for editorial.",
    });
    assert.equal(result.ok, false, `expected reject slug ${slug}`);
  }

  assert.equal(
    validateEditorialInput({
      slug: "story",
      title: "Title",
      body: "Body copy for editorial.",
      image_url: "javascript:alert(1)",
    }).ok,
    false,
  );
  assert.equal(
    validateEditorialInput({
      slug: "story",
      title: "Title",
      body: "Body copy for editorial.",
      image_url: "https://evil.example/x.jpg",
    }).ok,
    false,
  );
  assert.equal(
    validateEditorialInput({
      slug: "story",
      title: "Title",
      body: "Body copy for editorial.",
      image_url: "/relative/path.jpg",
    }).ok,
    false,
  );

  assert.equal(parseEditorialExtra(null).ok, true);
  assert.deepEqual(parseEditorialExtra(""), { ok: true, value: {} });
  assert.deepEqual(parseEditorialExtra("   "), { ok: true, value: {} });
  assert.equal(parseEditorialExtra("[]").ok, false);
  assert.equal(parseEditorialExtra('"string"').ok, false);
  assert.equal(parseEditorialExtra("42").ok, false);
  assert.equal(parseEditorialExtra("{").ok, false);
  assert.equal(parseEditorialExtra(12).ok, false);

  assert.equal(formatEditorialExtra(null), "{}");
  assert.equal(formatEditorialExtra({ a: 1 }), '{\n  "a": 1\n}');
});

test("editorialStorefrontPaths maps home story ingredients and policy slugs", () => {
  assert.deepEqual(editorialStorefrontPaths("home-hero"), ["/"]);
  assert.deepEqual(editorialStorefrontPaths("story"), ["/story"]);
  assert.deepEqual(editorialStorefrontPaths("ingredients"), ["/ingredients"]);
  assert.deepEqual(editorialStorefrontPaths("shipping"), ["/pages/shipping"]);
  assert.deepEqual(editorialStorefrontPaths("faq"), ["/pages/faq"]);
  assert.deepEqual(editorialStorefrontPaths("privacy"), ["/pages/privacy"]);
  assert.deepEqual(editorialStorefrontPaths("terms"), ["/pages/terms"]);
  assert.deepEqual(editorialStorefrontPaths("unknown-page"), ["/"]);
});

test("mapContentCmsError maps 23505 23514 42501 without leaking SQL codes or stack text", () => {
  const dupEditorial = mapContentCmsError(
    {
      code: "23505",
      message: 'duplicate key value violates unique constraint "editorial_pages_pkey"',
    },
    "editorial",
  );
  assert.equal(dupEditorial, "An editorial page with that slug already exists.");
  assert.equal(dupEditorial.includes("23505"), false);
  assert.equal(/unique constraint|editorial_pages_pkey|SQL/i.test(dupEditorial), false);

  const dupBotanical = mapContentCmsError(
    { code: "23505", message: "duplicate key value violates unique constraint" },
    "botanical",
  );
  assert.match(dupBotanical, /conflicts with an existing row/);
  assert.equal(dupBotanical.includes("23505"), false);

  const checkSlug = mapContentCmsError(
    { code: "23514", message: 'new row for relation "editorial_pages" violates check constraint "editorial_pages_slug_check"' },
    "editorial",
  );
  assert.match(checkSlug, /lowercase slug/i);
  assert.equal(checkSlug.includes("23514"), false);
  assert.equal(checkSlug.includes("editorial_pages_slug_check"), false);

  const checkGeneric = mapContentCmsError(
    { code: "23514", message: "violates check constraint sort_order" },
    "craft",
  );
  assert.match(checkGeneric, /could not be saved/i);
  assert.equal(checkGeneric.includes("sort_order"), false);

  const rls = mapContentCmsError(
    { code: "42501", message: "permission denied for table botanicals" },
    "botanical",
  );
  assert.equal(rls, "You do not have permission to change botanicals.");
  assert.equal(rls.includes("42501"), false);
  assert.equal(rls.includes("permission denied for table"), false);

  const unknown = mapContentCmsError(
    { code: "XX000", message: "explosion at line 42 SELECT * FROM secrets" },
    "craft",
  );
  assert.equal(unknown, "That craft step could not be saved. Try again.");
  assert.equal(unknown.includes("XX000"), false);
  assert.equal(unknown.includes("explosion"), false);
  assert.equal(unknown.includes("SELECT"), false);
});

// --- 3. Desk wiring contracts ------------------------------------------------

test("admin content page chrome and draft storage wire requireAdmin tabs edit and CONTENT_DRAFT_STORAGE", () => {
  const page = readRepo("app/admin/content/page.tsx");
  const actions = readRepo("app/admin/content/actions.ts");
  const chrome = readRepo("app/admin/desk-chrome.tsx");
  const forms = readRepo("components/admin/content-forms.tsx");
  const helpers = readRepo("lib/desk-helpers.ts");

  assert.match(page, /await requireAdmin\(\)/);
  assert.match(page, /parseContentTab/);
  assert.match(page, /parseContentEditParam/);
  assert.match(page, /tab=botanicals|tab:\s*["']botanicals["']/);
  assert.match(page, /tab:\s*["']craft["']/);
  assert.match(page, /tab:\s*["']editorial["']/);
  assert.match(page, /edit:\s*["']new["']/);
  assert.match(page, /createBotanical|updateBotanical|deleteBotanical/);
  assert.match(page, /createCraftStep|updateCraftStep|deleteCraftStep/);
  assert.match(page, /createEditorialPage|updateEditorialPage|deleteEditorialPage/);

  assert.match(chrome, /href:\s*["']\/admin\/content["']/);
  assert.match(chrome, /Content/);

  assert.match(helpers, /CONTENT_DRAFT_STORAGE\s*=\s*["']eh_content_draft_v1["']/);
  assert.match(forms, /CONTENT_DRAFT_STORAGE/);
  assert.match(forms, /getSessionDraftSnapshot/);

  assert.match(actions, /requireAdmin\(/);
  assert.match(actions, /createClient\(/);
  assert.equal(actions.includes("createServiceClient"), false);
  assert.equal(actions.includes("createAdminClient"), false);
  assert.equal(actions.includes("@/lib/supabase/service"), false);
  assert.match(actions, /revalidatePath\(["']\/["']\)/);
  assert.match(actions, /revalidatePath\(["']\/story["']\)/);
  assert.match(actions, /revalidatePath\(["']\/ingredients["']\)/);
  assert.match(actions, /revalidatePath\(["']\/admin\/content["']\)/);
});

// --- 4. Server actions: requireAdmin first -----------------------------------

test("every content CMS write action rejects non-admin and signed-out callers before Supabase", async () => {
  const calls: TableCall[] = [];
  const actions = [
    () => createBotanical(validBotanicalForm()),
    () => updateBotanical(validBotanicalForm({ id: ROW_ID })),
    () => deleteBotanical(validBotanicalForm({ id: ROW_ID })),
    () => createCraftStep(validCraftForm()),
    () => updateCraftStep(validCraftForm({ id: ROW_ID })),
    () => deleteCraftStep(validCraftForm({ id: ROW_ID })),
    () => createEditorialPage(validEditorialForm()),
    () => updateEditorialPage(validEditorialForm({ originalSlug: "story" })),
    () => deleteEditorialPage(validEditorialForm({ slug: "story" })),
  ];

  await enableStubs();
  for (const run of actions) {
    featureGlob().__featureTest = {
      profile: { id: ADMIN_ID, role: "customer" },
      supabase: contentCmsSupabaseStub({ calls }),
      calls: [],
    };
    const digest = await catchRedirect(run);
    assert.match(digest, /not admin|NEXT_REDIRECT|\/account/);
  }
  assert.equal(calls.length, 0);

  for (const run of actions) {
    featureGlob().__featureTest = {
      profile: null,
      supabase: contentCmsSupabaseStub({ calls }),
      calls: [],
    };
    const digest = await catchRedirect(run);
    assert.match(digest, /admin profile not set|NEXT_REDIRECT|login/i);
  }
  assert.equal(calls.length, 0);
});

// --- 5. Server actions: invalid FormData ------------------------------------

test("invalid botanical craft and editorial FormData redirects with validation notice without writing", async () => {
  const calls: TableCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: contentCmsSupabaseStub({ calls }),
    calls: [],
  };

  const botanicalBad = await catchRedirect(() =>
    createBotanical(validBotanicalForm({ sortOrder: "1.5" })),
  );
  assert.match(botanicalBad, /notice=/);
  assert.match(botanicalBad, /tab=botanicals/);

  const craftBad = await catchRedirect(() => createCraftStep(validCraftForm({ title: "" })));
  assert.match(craftBad, /notice=/);
  assert.match(craftBad, /tab=craft/);

  const editorialBadSlug = await catchRedirect(() =>
    createEditorialPage(validEditorialForm({ slug: "Bad Slug" })),
  );
  assert.match(editorialBadSlug, /notice=/);
  assert.match(editorialBadSlug, /tab=editorial/);

  const editorialBadImage = await catchRedirect(() =>
    createEditorialPage(validEditorialForm({ imageUrl: "javascript:alert(1)" })),
  );
  assert.match(editorialBadImage, /notice=/);

  const omittedOptional = new FormData();
  omittedOptional.set("origin", "Origin");
  omittedOptional.set("name", "Name");
  omittedOptional.set("latin", "Latinus");
  omittedOptional.set("body", "Body text for botanical.");
  omittedOptional.set("icon", "spa");
  // sortOrder omitted → FormData.get returns null → validation notice, no write
  const omittedSort = await catchRedirect(() => createBotanical(omittedOptional));
  assert.match(omittedSort, /notice=/);

  assert.equal(calls.length, 0);
});

test("update and delete reject missing or invalid UUID and slug without writing", async () => {
  const calls: TableCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: contentCmsSupabaseStub({ calls }),
    calls: [],
  };

  const badBotanicalId = await catchRedirect(() =>
    updateBotanical(validBotanicalForm({ id: "not-a-uuid" })),
  );
  assert.match(badBotanicalId, /notice=/);

  const badCraftDelete = await catchRedirect(() =>
    deleteCraftStep(validCraftForm({ id: "" })),
  );
  assert.match(badCraftDelete, /notice=/);

  const badEditorialUpdate = await catchRedirect(() =>
    updateEditorialPage(validEditorialForm({ originalSlug: "Bad Slug" })),
  );
  assert.match(badEditorialUpdate, /notice=/);

  const badEditorialDelete = await catchRedirect(() =>
    deleteEditorialPage(validEditorialForm({ slug: "../escape" })),
  );
  assert.match(badEditorialDelete, /notice=/);

  assert.equal(calls.length, 0);
});

// --- 6. Server actions: happy paths + revalidation ---------------------------

test("createBotanical inserts snake_case payload via cookie client, revalidates storefront paths, and redirects", async () => {
  const calls: TableCall[] = [];
  const revalidateCalls: string[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: contentCmsSupabaseStub({ calls }),
    calls: revalidateCalls,
  };

  const digest = await catchRedirect(() =>
    createBotanical(
      validBotanicalForm({
        origin: "  Western Ghats  ",
        name: "  Amla  ",
        latin: "  Phyllanthus emblica  ",
        body: "  Vitamin C rich berry.  ",
        icon: "  spa  ",
        sortOrder: "0",
      }),
    ),
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.op, "insert");
  assert.equal(calls[0]?.table, "botanicals");
  assert.deepEqual(calls[0]?.values, {
    origin: "Western Ghats",
    name: "Amla",
    latin: "Phyllanthus emblica",
    body: "Vitamin C rich berry.",
    icon: "spa",
    sort_order: 0,
  });
  for (const path of [
    "/",
    "/ingredients",
    "/story",
    "/pages/shipping",
    "/pages/faq",
    "/pages/privacy",
    "/pages/terms",
    "/admin/content",
  ]) {
    assert.ok(revalidateCalls.includes(`revalidatePath:${path}`), `missing revalidate ${path}`);
  }
  assert.match(digest, /Botanical(\+|%20| )created/);
  assert.match(digest, /tab=botanicals/);
});

test("updateBotanical and deleteBotanical target the row id and revalidate home content", async () => {
  const calls: TableCall[] = [];
  const revalidateCalls: string[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: contentCmsSupabaseStub({ calls }),
    calls: revalidateCalls,
  };

  const updateDigest = await catchRedirect(() =>
    updateBotanical(validBotanicalForm({ id: ROW_ID, name: "Updated Amla", sortOrder: "4" })),
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.op, "update");
  assert.equal(calls[0]?.table, "botanicals");
  assert.deepEqual(calls[0]?.filters, [{ column: "id", value: ROW_ID }]);
  assert.equal(calls[0]?.values?.name, "Updated Amla");
  assert.equal(calls[0]?.values?.sort_order, 4);
  assert.equal(
    (calls[0]?.filters ?? []).some((f) => f.value === OTHER_ROW_ID),
    false,
  );
  assert.ok(revalidateCalls.includes("revalidatePath:/admin/content"));
  assert.match(updateDigest, /Botanical(\+|%20| )saved/);

  const deleteCalls: TableCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: contentCmsSupabaseStub({ calls: deleteCalls }),
    calls: [],
  };
  const deleteDigest = await catchRedirect(() =>
    deleteBotanical(validBotanicalForm({ id: ROW_ID })),
  );
  assert.equal(deleteCalls.length, 1);
  assert.equal(deleteCalls[0]?.op, "delete");
  assert.equal(deleteCalls[0]?.table, "botanicals");
  assert.deepEqual(deleteCalls[0]?.filters, [{ column: "id", value: ROW_ID }]);
  assert.match(deleteDigest, /Botanical(\+|%20| )deleted/);
});

test("craft step create update delete write craft_steps and revalidate", async () => {
  const calls: TableCall[] = [];
  const revalidateCalls: string[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: contentCmsSupabaseStub({ calls }),
    calls: revalidateCalls,
  };

  const createDigest = await catchRedirect(() => createCraftStep(validCraftForm()));
  assert.equal(calls[0]?.op, "insert");
  assert.equal(calls[0]?.table, "craft_steps");
  assert.deepEqual(calls[0]?.values, {
    step_number: "01",
    title: "Harvest",
    body: "Hand-picked botanicals at dawn.",
    icon: "agriculture",
    label: "Field",
    sort_order: 2,
  });
  assert.ok(revalidateCalls.includes("revalidatePath:/"));
  assert.match(createDigest, /Craft(\+|%20| )step(\+|%20| )created/);

  const updateCalls: TableCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: contentCmsSupabaseStub({ calls: updateCalls }),
    calls: [],
  };
  const updateDigest = await catchRedirect(() =>
    updateCraftStep(validCraftForm({ id: ROW_ID, title: "Cold press" })),
  );
  assert.equal(updateCalls[0]?.op, "update");
  assert.equal(updateCalls[0]?.table, "craft_steps");
  assert.deepEqual(updateCalls[0]?.filters, [{ column: "id", value: ROW_ID }]);
  assert.equal(updateCalls[0]?.values?.title, "Cold press");
  assert.match(updateDigest, /Craft(\+|%20| )step(\+|%20| )saved/);

  const deleteCalls: TableCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: contentCmsSupabaseStub({ calls: deleteCalls }),
    calls: [],
  };
  const deleteDigest = await catchRedirect(() =>
    deleteCraftStep(validCraftForm({ id: ROW_ID })),
  );
  assert.equal(deleteCalls[0]?.op, "delete");
  assert.equal(deleteCalls[0]?.table, "craft_steps");
  assert.match(deleteDigest, /Craft(\+|%20| )step(\+|%20| )deleted/);
});

test("editorial create update delete write editorial_pages and revalidate previous slug paths on rename", async () => {
  const calls: TableCall[] = [];
  const revalidateCalls: string[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: contentCmsSupabaseStub({ calls }),
    calls: revalidateCalls,
  };

  const createDigest = await catchRedirect(() =>
    createEditorialPage(
      validEditorialForm({
        slug: "  faq  ",
        title: "FAQ",
        body: "Common questions answered here.",
        imageUrl: "",
        extra: "",
      }),
    ),
  );
  assert.equal(calls[0]?.op, "insert");
  assert.equal(calls[0]?.table, "editorial_pages");
  assert.equal(calls[0]?.values?.slug, "faq");
  assert.equal(calls[0]?.values?.image_url, null);
  assert.deepEqual(calls[0]?.values?.extra, {});
  assert.ok(revalidateCalls.includes("revalidatePath:/pages/faq"));
  assert.ok(revalidateCalls.includes("revalidatePath:/admin/content"));
  assert.match(createDigest, /Editorial(\+|%20| )page(\+|%20| )created/);

  const updateCalls: TableCall[] = [];
  const updateRevalidate: string[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: contentCmsSupabaseStub({
      calls: updateCalls,
      updateData: { slug: "ingredients" },
    }),
    calls: updateRevalidate,
  };
  const updateDigest = await catchRedirect(() =>
    updateEditorialPage(
      validEditorialForm({
        originalSlug: "story",
        slug: "ingredients",
        title: "Living Pharmacopoeia",
        body: "Ingredients editorial body.",
      }),
    ),
  );
  assert.equal(updateCalls[0]?.op, "update");
  assert.equal(updateCalls[0]?.table, "editorial_pages");
  assert.deepEqual(updateCalls[0]?.filters, [{ column: "slug", value: "story" }]);
  assert.equal(updateCalls[0]?.values?.slug, "ingredients");
  assert.ok(updateRevalidate.includes("revalidatePath:/story"));
  assert.ok(updateRevalidate.includes("revalidatePath:/ingredients"));
  assert.match(updateDigest, /Editorial(\+|%20| )page(\+|%20| )saved/);

  const deleteCalls: TableCall[] = [];
  const deleteRevalidate: string[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: contentCmsSupabaseStub({ calls: deleteCalls }),
    calls: deleteRevalidate,
  };
  const deleteDigest = await catchRedirect(() =>
    deleteEditorialPage(validEditorialForm({ slug: "shipping" })),
  );
  assert.equal(deleteCalls[0]?.op, "delete");
  assert.equal(deleteCalls[0]?.table, "editorial_pages");
  assert.deepEqual(deleteCalls[0]?.filters, [{ column: "slug", value: "shipping" }]);
  assert.ok(deleteRevalidate.includes("revalidatePath:/pages/shipping"));
  assert.match(deleteDigest, /Editorial(\+|%20| )page(\+|%20| )deleted/);
});

// --- 7. Server actions: Postgres error mapping -------------------------------

test("content CMS actions map 23505 42501 and unexpected errors without leaking raw SQL", async () => {
  await enableStubs();

  const dupCalls: TableCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: contentCmsSupabaseStub({
      calls: dupCalls,
      insertError: {
        code: "23505",
        message: 'duplicate key value violates unique constraint "editorial_pages_pkey"',
      },
    }),
    calls: [],
  };
  const dupDigest = await catchRedirect(() => createEditorialPage(validEditorialForm()));
  assert.equal(dupCalls.length, 1);
  assert.match(dupDigest, /already(\+|%20| )exists/i);
  assert.equal(dupDigest.includes("23505"), false);
  assert.equal(/editorial_pages_pkey|unique constraint/i.test(dupDigest), false);

  const rlsCalls: TableCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: contentCmsSupabaseStub({
      calls: rlsCalls,
      insertError: { code: "42501", message: "permission denied for table botanicals" },
    }),
    calls: [],
  };
  const rlsDigest = await catchRedirect(() => createBotanical(validBotanicalForm()));
  assert.equal(rlsCalls.length, 1);
  assert.match(rlsDigest, /permission/i);
  assert.equal(rlsDigest.includes("42501"), false);
  assert.equal(rlsDigest.includes("permission denied for table"), false);

  const boomCalls: TableCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: contentCmsSupabaseStub({
      calls: boomCalls,
      insertError: { code: "XX000", message: "SELECT * FROM secrets WHERE 1=1" },
    }),
    calls: [],
  };
  const boomDigest = await catchRedirect(() => createCraftStep(validCraftForm()));
  assert.equal(boomCalls.length, 1);
  assert.match(boomDigest, /could(\+|%20| )not(\+|%20| )be(\+|%20| )saved/i);
  assert.equal(boomDigest.includes("XX000"), false);
  assert.equal(boomDigest.includes("SELECT"), false);
  assert.equal(boomDigest.includes("secrets"), false);
});
