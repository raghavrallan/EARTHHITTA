// feature: settings-copy
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import { MINIMUM_ORDER_TOKEN } from "../../lib/announcement.ts";
import { settingsFormSchema, settingsWrite } from "../../lib/validation.ts";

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

const COPY_CAMEL = [
  "sanctuaryEyebrow",
  "sanctuaryTitle",
  "sanctuaryBody",
  "sanctuaryNote",
  "footerBlurb",
  "footerOriginLabel",
  "footerOrigin",
  "newsletterTitle",
  "newsletterBody",
] as const;

const COPY_SNAKE = [
  "sanctuary_eyebrow",
  "sanctuary_title",
  "sanctuary_body",
  "sanctuary_note",
  "footer_blurb",
  "footer_origin_label",
  "footer_origin",
  "newsletter_title",
  "newsletter_body",
] as const;

const SHORT_COPY = ["sanctuaryEyebrow", "footerOriginLabel"] as const;
const MEDIUM_COPY = ["sanctuaryTitle", "footerOrigin", "newsletterTitle"] as const;
const LONG_COPY = ["sanctuaryBody", "sanctuaryNote", "footerBlurb", "newsletterBody"] as const;

const coreFields = {
  announcement: `Complimentary ritual sample with all orders over ${MINIMUM_ORDER_TOKEN}`,
  freeShipping: "75",
  shipping: "8",
  minimumOrder: "199",
  taxRateBps: 0,
  lowStockThreshold: 8,
};

const copyValues = {
  sanctuaryEyebrow: "  Our sanctuary  ",
  sanctuaryTitle: "  A quiet ritual  ",
  sanctuaryBody: "  Body copy for the home sanctuary band.  ",
  sanctuaryNote: "  A small note under the sanctuary.  ",
  footerBlurb: "  Earthhitta is a botanical apothecary.  ",
  footerOriginLabel: "  Origin  ",
  footerOrigin: "  Handcrafted in India  ",
  newsletterTitle: "  Join the list  ",
  newsletterBody: "  Seasonal notes and new formulations.  ",
};

const trimmedCopy = {
  sanctuaryEyebrow: "Our sanctuary",
  sanctuaryTitle: "A quiet ritual",
  sanctuaryBody: "Body copy for the home sanctuary band.",
  sanctuaryNote: "A small note under the sanctuary.",
  footerBlurb: "Earthhitta is a botanical apothecary.",
  footerOriginLabel: "Origin",
  footerOrigin: "Handcrafted in India",
  newsletterTitle: "Join the list",
  newsletterBody: "Seasonal notes and new formulations.",
};

type UpdateCall = {
  op: string;
  table: string;
  values: Record<string, unknown>;
  filters: Array<{ column: string; value: unknown }>;
};

function settingsSupabaseStub(options: {
  calls: UpdateCall[];
  data?: Array<{ id: number }> | null;
  error?: { message: string; code?: string } | null;
}) {
  return {
    from(table: string) {
      return {
        update(values: Record<string, unknown>) {
          const filters: Array<{ column: string; value: unknown }> = [];
          const api = {
            eq(column: string, value: unknown) {
              filters.push({ column, value });
              return api;
            },
            select() {
              options.calls.push({
                op: "update",
                table,
                values: { ...values },
                filters: [...filters],
              });
              return Promise.resolve({
                data: options.data === undefined ? [{ id: 1 }] : options.data,
                error: options.error ?? null,
              });
            },
          };
          return api;
        },
      };
    },
  };
}

function coreFormData(overrides: Record<string, string> = {}): FormData {
  const form = new FormData();
  const fields = {
    announcement: coreFields.announcement,
    freeShipping: coreFields.freeShipping,
    shipping: coreFields.shipping,
    minimumOrder: coreFields.minimumOrder,
    taxRateBps: String(coreFields.taxRateBps),
    lowStockThreshold: String(coreFields.lowStockThreshold),
    ...overrides,
  };
  for (const [key, value] of Object.entries(fields)) {
    form.set(key, value);
  }
  return form;
}

function formWithAllCopy(overrides: Record<string, string> = {}): FormData {
  return coreFormData({ ...copyValues, ...overrides });
}

/** Minimal FormData that omits every copy key (regression for formData.get ?? undefined). */
function formOmittingAllCopy(): FormData {
  return coreFormData();
}

let saveSettings: typeof import("../../app/admin/actions.ts").saveSettings;

before(async () => {
  await enableStubs();
  ({ saveSettings } = await import("../../app/admin/actions.ts"));
  await disableStubs();
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
});

// --- 1. settingsFormSchema ----------------------------------------------------

test("settingsFormSchema accepts all 9 optional copy fields and trims whitespace", () => {
  const parsed = settingsFormSchema.safeParse({ ...coreFields, ...copyValues });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    for (const key of COPY_CAMEL) {
      assert.equal(parsed.data[key], trimmedCopy[key]);
    }
  }
});

test("settingsFormSchema accepts a payload that omits all 9 copy fields (backwards compatible)", () => {
  const parsed = settingsFormSchema.safeParse(coreFields);
  assert.equal(parsed.success, true);
  if (parsed.success) {
    for (const key of COPY_CAMEL) {
      assert.equal(key in parsed.data ? parsed.data[key] : undefined, undefined);
    }
  }
});

test("settingsFormSchema rejects empty or whitespace-only copy values when present", () => {
  for (const key of COPY_CAMEL) {
    assert.equal(
      settingsFormSchema.safeParse({ ...coreFields, [key]: "" }).success,
      false,
      `${key} empty string`,
    );
    assert.equal(
      settingsFormSchema.safeParse({ ...coreFields, [key]: "   " }).success,
      false,
      `${key} whitespace-only`,
    );
    assert.equal(
      settingsFormSchema.safeParse({ ...coreFields, [key]: "\t\n" }).success,
      false,
      `${key} whitespace tabs/newlines`,
    );
  }
});

test("settingsFormSchema enforces exact max length boundaries for short, medium, and long copy fields", () => {
  for (const key of SHORT_COPY) {
    assert.equal(
      settingsFormSchema.safeParse({ ...coreFields, [key]: "a".repeat(120) }).success,
      true,
      `${key} 120 ok`,
    );
    assert.equal(
      settingsFormSchema.safeParse({ ...coreFields, [key]: "a".repeat(121) }).success,
      false,
      `${key} 121 fail`,
    );
  }
  for (const key of MEDIUM_COPY) {
    assert.equal(
      settingsFormSchema.safeParse({ ...coreFields, [key]: "a".repeat(200) }).success,
      true,
      `${key} 200 ok`,
    );
    assert.equal(
      settingsFormSchema.safeParse({ ...coreFields, [key]: "a".repeat(201) }).success,
      false,
      `${key} 201 fail`,
    );
  }
  for (const key of LONG_COPY) {
    assert.equal(
      settingsFormSchema.safeParse({ ...coreFields, [key]: "a".repeat(2000) }).success,
      true,
      `${key} 2000 ok`,
    );
    assert.equal(
      settingsFormSchema.safeParse({ ...coreFields, [key]: "a".repeat(2001) }).success,
      false,
      `${key} 2001 fail`,
    );
  }
});

// --- 2. settingsWrite ---------------------------------------------------------

test("settingsWrite emits all 9 snake_case copy columns when provided and never emits currency", () => {
  const row = settingsWrite({
    announcement: coreFields.announcement,
    freeShippingCents: 7500,
    shippingCents: 800,
    minimumOrderCents: 19900,
    taxRateBps: 0,
    lowStockThreshold: 8,
    ...trimmedCopy,
  });

  assert.equal("currency" in row, false);
  for (const key of COPY_SNAKE) {
    assert.equal(key in row, true, `missing ${key}`);
  }
  assert.equal(row.sanctuary_eyebrow, trimmedCopy.sanctuaryEyebrow);
  assert.equal(row.sanctuary_title, trimmedCopy.sanctuaryTitle);
  assert.equal(row.sanctuary_body, trimmedCopy.sanctuaryBody);
  assert.equal(row.sanctuary_note, trimmedCopy.sanctuaryNote);
  assert.equal(row.footer_blurb, trimmedCopy.footerBlurb);
  assert.equal(row.footer_origin_label, trimmedCopy.footerOriginLabel);
  assert.equal(row.footer_origin, trimmedCopy.footerOrigin);
  assert.equal(row.newsletter_title, trimmedCopy.newsletterTitle);
  assert.equal(row.newsletter_body, trimmedCopy.newsletterBody);

  assert.deepEqual(Object.keys(row).sort(), [
    "announcement",
    "footer_blurb",
    "footer_origin",
    "footer_origin_label",
    "free_shipping_threshold_cents",
    "low_stock_threshold",
    "minimum_order_cents",
    "newsletter_body",
    "newsletter_title",
    "sanctuary_body",
    "sanctuary_eyebrow",
    "sanctuary_note",
    "sanctuary_title",
    "shipping_cents",
    "tax_rate_bps",
  ]);
});

test("settingsWrite omits all 9 copy keys completely when omitted so existing callers keep identical write keys", () => {
  const row = settingsWrite({
    announcement: coreFields.announcement,
    freeShippingCents: 7500,
    shippingCents: 800,
    minimumOrderCents: 19900,
    taxRateBps: 0,
    lowStockThreshold: 8,
  });

  for (const key of COPY_SNAKE) {
    assert.equal(key in row, false, `unexpected ${key}`);
  }
  assert.equal("currency" in row, false);
  assert.deepEqual(Object.keys(row).sort(), [
    "announcement",
    "free_shipping_threshold_cents",
    "low_stock_threshold",
    "minimum_order_cents",
    "shipping_cents",
    "tax_rate_bps",
  ]);
});

test("settingsWrite supports partial copy subsets (only provided keys are emitted)", () => {
  const row = settingsWrite({
    announcement: coreFields.announcement,
    freeShippingCents: 7500,
    shippingCents: 800,
    minimumOrderCents: 19900,
    taxRateBps: 0,
    lowStockThreshold: 8,
    sanctuaryTitle: "Only title",
    footerBlurb: "Only blurb",
  });

  assert.equal("sanctuary_title" in row, true);
  assert.equal("footer_blurb" in row, true);
  assert.equal(row.sanctuary_title, "Only title");
  assert.equal(row.footer_blurb, "Only blurb");
  assert.equal("sanctuary_eyebrow" in row, false);
  assert.equal("sanctuary_body" in row, false);
  assert.equal("sanctuary_note" in row, false);
  assert.equal("footer_origin_label" in row, false);
  assert.equal("footer_origin" in row, false);
  assert.equal("newsletter_title" in row, false);
  assert.equal("newsletter_body" in row, false);
  assert.equal("currency" in row, false);
});

// --- 3. saveSettings (stubbed) ------------------------------------------------

test("saveSettings rejects non-admin and unauthenticated callers before touching store_settings", async () => {
  const calls: UpdateCall[] = [];

  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "customer" },
    supabase: settingsSupabaseStub({ calls }),
    calls: [],
  };
  const customerDigest = await catchRedirect(() => saveSettings(formWithAllCopy()));
  assert.match(customerDigest, /not admin|NEXT_REDIRECT|\/account/);
  assert.equal(calls.length, 0);

  featureGlob().__featureTest = {
    profile: null,
    supabase: settingsSupabaseStub({ calls }),
    calls: [],
  };
  const anonDigest = await catchRedirect(() => saveSettings(formWithAllCopy()));
  assert.match(anonDigest, /admin profile not set|NEXT_REDIRECT|login/i);
  assert.equal(calls.length, 0);
});

test("admin saveSettings with all 9 copy fields updates store_settings, omits currency, revalidates, and redirects", async () => {
  const calls: UpdateCall[] = [];
  const revalidateCalls: string[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: settingsSupabaseStub({ calls }),
    calls: revalidateCalls,
  };

  const digest = await catchRedirect(() => saveSettings(formWithAllCopy()));

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.op, "update");
  assert.equal(calls[0]?.table, "store_settings");
  assert.deepEqual(calls[0]?.filters, [{ column: "id", value: 1 }]);

  const values = calls[0]?.values ?? {};
  assert.equal("currency" in values, false);
  assert.equal(values.announcement, coreFields.announcement);
  assert.equal(values.free_shipping_threshold_cents, 7500);
  assert.equal(values.shipping_cents, 800);
  assert.equal(values.minimum_order_cents, 19900);
  assert.equal(values.tax_rate_bps, 0);
  assert.equal(values.low_stock_threshold, 8);
  assert.equal(values.sanctuary_eyebrow, trimmedCopy.sanctuaryEyebrow);
  assert.equal(values.sanctuary_title, trimmedCopy.sanctuaryTitle);
  assert.equal(values.sanctuary_body, trimmedCopy.sanctuaryBody);
  assert.equal(values.sanctuary_note, trimmedCopy.sanctuaryNote);
  assert.equal(values.footer_blurb, trimmedCopy.footerBlurb);
  assert.equal(values.footer_origin_label, trimmedCopy.footerOriginLabel);
  assert.equal(values.footer_origin, trimmedCopy.footerOrigin);
  assert.equal(values.newsletter_title, trimmedCopy.newsletterTitle);
  assert.equal(values.newsletter_body, trimmedCopy.newsletterBody);

  for (const key of COPY_SNAKE) {
    assert.equal(key in values, true, `missing update column ${key}`);
  }

  assert.ok(revalidateCalls.includes("revalidatePath:/"));
  assert.ok(revalidateCalls.includes("revalidatePath:/admin/settings"));
  assert.match(digest, /Settings(\+|%20| )saved/);
});

test("admin saveSettings with FormData omitting all 9 copy keys succeeds and omits those columns from update (formData.get ?? undefined regression)", async () => {
  const calls: UpdateCall[] = [];
  const revalidateCalls: string[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: settingsSupabaseStub({ calls }),
    calls: revalidateCalls,
  };

  const form = formOmittingAllCopy();
  for (const key of COPY_CAMEL) {
    assert.equal(form.get(key), null, `${key} must be absent from FormData`);
  }

  const digest = await catchRedirect(() => saveSettings(form));

  assert.equal(calls.length, 1);
  const values = calls[0]?.values ?? {};
  assert.equal(calls[0]?.table, "store_settings");
  assert.deepEqual(calls[0]?.filters, [{ column: "id", value: 1 }]);
  assert.equal("currency" in values, false);
  for (const key of COPY_SNAKE) {
    assert.equal(key in values, false, `unexpected copy column ${key}`);
  }
  assert.deepEqual(Object.keys(values).sort(), [
    "announcement",
    "free_shipping_threshold_cents",
    "low_stock_threshold",
    "minimum_order_cents",
    "shipping_cents",
    "tax_rate_bps",
  ]);
  assert.ok(revalidateCalls.includes("revalidatePath:/"));
  assert.ok(revalidateCalls.includes("revalidatePath:/admin/settings"));
  assert.match(digest, /Settings(\+|%20| )saved/);
});

test("saveSettings with invalid copy field redirects with validation notice and does not call update", async () => {
  const calls: UpdateCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: settingsSupabaseStub({ calls }),
    calls: [],
  };

  const whitespaceTitle = await catchRedirect(() =>
    saveSettings(formWithAllCopy({ sanctuaryTitle: "   " })),
  );
  assert.match(whitespaceTitle, /notice=/);
  assert.match(whitespaceTitle, /storefront(\+|%20| )copy|Check(\+|%20| )the(\+|%20| )announcement/i);
  assert.equal(calls.length, 0);

  const tooLongEyebrow = await catchRedirect(() =>
    saveSettings(formWithAllCopy({ sanctuaryEyebrow: "a".repeat(121) })),
  );
  assert.match(tooLongEyebrow, /notice=/);
  assert.match(tooLongEyebrow, /storefront(\+|%20| )copy|Check(\+|%20| )the(\+|%20| )announcement/i);
  assert.equal(calls.length, 0);
});

test("saveSettings update DB error redirects with Settings could not be saved without leaking raw SQL", async () => {
  const calls: UpdateCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: settingsSupabaseStub({
      calls,
      data: null,
      error: {
        code: "42P01",
        message: 'relation "store_settings" does not exist — SELECT * FROM store_settings WHERE id = 1',
      },
    }),
    calls: [],
  };

  const digest = await catchRedirect(() => saveSettings(formWithAllCopy()));
  assert.equal(calls.length, 1);
  assert.match(digest, /Settings(\+|%20| )could(\+|%20| )not(\+|%20| )be(\+|%20| )saved/);
  assert.equal(/42P01|relation|SELECT|SQL|stack/i.test(digest), false);
});

// --- 4. /admin/settings form & {{minimum_order}} contract ---------------------

test("/admin/settings page selects and renders all 9 copy inputs with matching name and maxLength, keeps currency read-only, and preserves {{minimum_order}} hint", () => {
  const page = readRepo("app/admin/settings/page.tsx");
  const actions = readRepo("app/admin/actions.ts");

  assert.match(page, /await requireAdmin\(\)/);
  assert.match(
    page,
    /sanctuary_eyebrow,\s*sanctuary_title,\s*sanctuary_body,\s*sanctuary_note,\s*footer_blurb,\s*footer_origin_label,\s*footer_origin,\s*newsletter_title,\s*newsletter_body/,
  );

  const fieldContracts: Array<{ name: string; maxLength: number }> = [
    { name: "sanctuaryEyebrow", maxLength: 120 },
    { name: "sanctuaryTitle", maxLength: 200 },
    { name: "sanctuaryBody", maxLength: 2000 },
    { name: "sanctuaryNote", maxLength: 2000 },
    { name: "footerBlurb", maxLength: 2000 },
    { name: "footerOriginLabel", maxLength: 120 },
    { name: "footerOrigin", maxLength: 200 },
    { name: "newsletterTitle", maxLength: 200 },
    { name: "newsletterBody", maxLength: 2000 },
  ];
  for (const { name, maxLength } of fieldContracts) {
    assert.match(page, new RegExp(`name=["']${name}["']`));
    assert.match(page, new RegExp(`name=["']${name}["'][\\s\\S]{0,120}?maxLength=\\{?${maxLength}\\}?`));
  }

  assert.match(page, /settings\.currency/);
  assert.equal(/name=["']currency["']/.test(page), false);
  assert.match(page, /\{\{minimum_order\}\}/);
  assert.match(page, /action=\{saveSettings\}/);

  assert.match(actions, /formData\.get\(["']sanctuaryEyebrow["']\)\s*\?\?\s*undefined/);
  assert.match(actions, /formData\.get\(["']newsletterBody["']\)\s*\?\?\s*undefined/);
  assert.match(actions, /revalidatePath\(["']\/["'],\s*["']layout["']\)/);
  assert.match(actions, /revalidatePath\(["']\/admin\/settings["']\)/);
});

test("announcement {{minimum_order}} token remains intact when saving settings with copy fields", async () => {
  const calls: UpdateCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: settingsSupabaseStub({ calls }),
    calls: [],
  };

  const announcement = `Orders over ${MINIMUM_ORDER_TOKEN} receive a ritual sample`;
  const digest = await catchRedirect(() =>
    saveSettings(formWithAllCopy({ announcement })),
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.values.announcement, announcement);
  assert.ok(String(calls[0]?.values.announcement).includes(MINIMUM_ORDER_TOKEN));
  assert.match(digest, /Settings(\+|%20| )saved/);
});
