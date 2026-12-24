// feature: promo-desk
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import {
  formatPromoDiscountLabel,
  mapPromoDeskError,
  paiseToRupeesInput,
  parseDiscountType,
  parseDiscountValue,
  parseMinSubtotalPaise,
  parseOptionalPositiveInt,
  parseOptionalTimestamp,
  parsePositiveInt,
  parsePromoCode,
  parsePromoId,
  toDatetimeLocalValue,
  validatePromoDeskInput,
} from "../../lib/promo-desk.ts";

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
const PROMO_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const OTHER_PROMO_ID = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";
const INT4_MAX = 2_147_483_647;

type TableCall = {
  op: string;
  table?: string;
  values?: Record<string, unknown>;
  filters?: Array<{ column: string; value: unknown }>;
};

function promoDeskSupabaseStub(options: {
  calls: TableCall[];
  insertError?: { message: string; code?: string } | null;
  updateData?: { id: string } | null;
  updateError?: { message: string; code?: string } | null;
}) {
  return {
    from(table: string) {
      assert.equal(table, "discount_codes");
      return {
        insert(values: Record<string, unknown>) {
          options.calls.push({ op: "insert", table, values: { ...values } });
          return Promise.resolve({ data: null, error: options.insertError ?? null });
        },
        update(values: Record<string, unknown>) {
          const filters: Array<{ column: string; value: unknown }> = [];
          const api = {
            eq(column: string, value: unknown) {
              filters.push({ column, value });
              return api;
            },
            select() {
              return api;
            },
            maybeSingle: async () => {
              options.calls.push({
                op: "update",
                table,
                values: { ...values },
                filters: [...filters],
              });
              return {
                data: options.updateData === undefined ? { id: PROMO_ID } : options.updateData,
                error: options.updateError ?? null,
              };
            },
          };
          return api;
        },
      };
    },
  };
}

function validCreateForm(overrides: Record<string, string> = {}): FormData {
  const form = new FormData();
  const defaults: Record<string, string> = {
    code: "welcome15",
    discount_type: "percent",
    discount_value: "15",
    active: "on",
    max_uses: "100",
    per_user_limit: "1",
    min_subtotal: "199",
  };
  const fields = { ...defaults, ...overrides };
  for (const [key, value] of Object.entries(fields)) {
    if (value !== "") {
      form.set(key, value);
    }
  }
  return form;
}

function validUpdateForm(overrides: Record<string, string> = {}): FormData {
  const form = validCreateForm({
    code: "SAVE20",
    discount_type: "fixed",
    discount_value: "100.00",
    ...overrides,
  });
  form.set("id", overrides.id ?? PROMO_ID);
  return form;
}

function toggleForm(id: string, active: string): FormData {
  const form = new FormData();
  form.set("id", id);
  form.set("active", active);
  return form;
}

let createPromoCode: typeof import("../../app/admin/promos/actions.ts").createPromoCode;
let updatePromoCode: typeof import("../../app/admin/promos/actions.ts").updatePromoCode;
let togglePromoCodeActive: typeof import("../../app/admin/promos/actions.ts").togglePromoCodeActive;

before(async () => {
  await enableStubs();
  ({
    createPromoCode,
    updatePromoCode,
    togglePromoCodeActive,
  } = await import("../../app/admin/promos/actions.ts"));
  await disableStubs();
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
});

// --- 1. IST datetime-local round-trip ---------------------------------------

test("toDatetimeLocalValue formats UTC ISO timestamps in Asia/Kolkata (+05:30)", () => {
  // 2026-06-15T00:00:00.000Z → 2026-06-15T05:30 IST
  assert.equal(toDatetimeLocalValue("2026-06-15T00:00:00.000Z"), "2026-06-15T05:30");
  // 2026-06-14T18:30:00.000Z → 2026-06-15T00:00 IST
  assert.equal(toDatetimeLocalValue("2026-06-14T18:30:00.000Z"), "2026-06-15T00:00");
  assert.equal(toDatetimeLocalValue(null), "");
  assert.equal(toDatetimeLocalValue(undefined), "");
  assert.equal(toDatetimeLocalValue("not-a-date"), "");
});

test("parseOptionalTimestamp interprets timezone-less datetime-local as +05:30 and preserves explicit offsets", () => {
  const istLocal = parseOptionalTimestamp("2026-06-15T05:30", "start time");
  assert.equal(istLocal.ok, true);
  if (istLocal.ok) {
    assert.equal(istLocal.value, "2026-06-15T00:00:00.000Z");
  }

  const withSeconds = parseOptionalTimestamp("2026-06-15T05:30:00", "start time");
  assert.equal(withSeconds.ok, true);
  if (withSeconds.ok) {
    assert.equal(withSeconds.value, "2026-06-15T00:00:00.000Z");
  }

  const zulu = parseOptionalTimestamp("2026-06-15T00:00:00.000Z", "start time");
  assert.equal(zulu.ok, true);
  if (zulu.ok) {
    assert.equal(zulu.value, "2026-06-15T00:00:00.000Z");
  }

  const offset = parseOptionalTimestamp("2026-06-15T05:30:00+05:30", "start time");
  assert.equal(offset.ok, true);
  if (offset.ok) {
    assert.equal(offset.value, "2026-06-15T00:00:00.000Z");
  }

  const blank = parseOptionalTimestamp("  ", "start time");
  assert.equal(blank.ok, true);
  if (blank.ok) {
    assert.equal(blank.value, null);
  }
});

test("ISO → toDatetimeLocalValue → parseOptionalTimestamp round-trips the same UTC instant", () => {
  // Relative to wall clock so the assertion stays meaningful if host TZ drifts.
  const now = Date.now();
  const instants = [
    new Date(now).toISOString(),
    new Date(now + 90 * 60 * 1000).toISOString(),
    "2026-01-01T00:00:00.000Z",
    "2026-12-31T18:29:00.000Z",
    "2026-06-15T00:00:00.000Z",
  ];

  for (const iso of instants) {
    const local = toDatetimeLocalValue(iso);
    assert.match(local, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    const parsed = parseOptionalTimestamp(local, "start time");
    assert.equal(parsed.ok, true, `round-trip parse failed for ${iso}`);
    if (parsed.ok && parsed.value) {
      // datetime-local has minute precision; compare truncated to minutes.
      const originalMs = new Date(iso).getTime();
      const roundTripMs = new Date(parsed.value).getTime();
      assert.equal(
        Math.floor(roundTripMs / 60_000),
        Math.floor(originalMs / 60_000),
        `round-trip mismatch for ${iso} → ${local} → ${parsed.value}`,
      );
    }
  }
});

test("parseOptionalTimestamp and validatePromoDeskInput reject invalid timestamps and ends_at <= starts_at", () => {
  assert.equal(parseOptionalTimestamp("not-a-timestamp", "start time").ok, false);
  assert.equal(parseOptionalTimestamp(true, "start time").ok, false);
  assert.equal(parseOptionalTimestamp(12345, "end time").ok, false);

  const equalWindow = validatePromoDeskInput({
    code: "OKCODE",
    discount_type: "percent",
    discount_value: "10",
    starts_at: "2026-06-15T05:30",
    ends_at: "2026-06-15T05:30",
  });
  assert.equal(equalWindow.ok, false);
  if (!equalWindow.ok) {
    assert.match(equalWindow.error, /End time must be after the start time/i);
  }

  const inverted = validatePromoDeskInput({
    code: "OKCODE",
    discount_type: "percent",
    discount_value: "10",
    starts_at: "2026-06-16T05:30",
    ends_at: "2026-06-15T05:30",
  });
  assert.equal(inverted.ok, false);

  const okWindow = validatePromoDeskInput({
    code: "OKCODE",
    discount_type: "percent",
    discount_value: "10",
    starts_at: "2026-06-15T05:30",
    ends_at: "2026-06-16T05:30",
  });
  assert.equal(okWindow.ok, true);
});

// --- 2. Strict numeric & int4 cap validation --------------------------------

test("parsePositiveInt rejects null undefined booleans arrays objects blanks hex scientific floats negatives zero above-int4", () => {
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
    0,
    "0",
    INT4_MAX + 1,
    String(INT4_MAX + 1),
    Number.NaN,
    Number.POSITIVE_INFINITY,
  ];
  for (const raw of rejected) {
    const result = parsePositiveInt(raw, "empty", "invalid");
    assert.equal(result.ok, false, `expected reject for ${String(raw)}`);
  }

  for (const [raw, expected] of [
    [1, 1],
    ["1", 1],
    [" 42 ", 42],
    [INT4_MAX, INT4_MAX],
    [String(INT4_MAX), INT4_MAX],
  ] as const) {
    const result = parsePositiveInt(raw, "empty", "invalid");
    assert.equal(result.ok, true, `expected accept for ${String(raw)}`);
    if (result.ok) {
      assert.equal(result.value, expected);
    }
  }
});

test("parseOptionalPositiveInt blanks to null and rejects non-positive junk", () => {
  assert.deepEqual(parseOptionalPositiveInt(null, "bad"), { ok: true, value: null });
  assert.deepEqual(parseOptionalPositiveInt("", "bad"), { ok: true, value: null });
  assert.deepEqual(parseOptionalPositiveInt("  ", "bad"), { ok: true, value: null });
  assert.equal(parseOptionalPositiveInt("0x10", "bad").ok, false);
  assert.equal(parseOptionalPositiveInt("0", "bad").ok, false);
  assert.equal(parseOptionalPositiveInt(String(INT4_MAX + 1), "bad").ok, false);
  const ok = parseOptionalPositiveInt("3", "bad");
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value, 3);
  }
});

test("parseDiscountValue enforces percent bounds and fixed rupees-to-paise without coercing junk", () => {
  assert.deepEqual(parseDiscountValue("15", "percent"), { ok: true, discount_value: 15 });
  assert.deepEqual(parseDiscountValue(100, "percent"), { ok: true, discount_value: 100 });
  assert.equal(parseDiscountValue("0", "percent").ok, false);
  assert.equal(parseDiscountValue("101", "percent").ok, false);
  assert.equal(parseDiscountValue("1.5", "percent").ok, false);
  assert.equal(parseDiscountValue("1e2", "percent").ok, false);
  assert.equal(parseDiscountValue("0x10", "percent").ok, false);
  assert.equal(parseDiscountValue(null, "percent").ok, false);

  assert.deepEqual(parseDiscountValue("100.00", "fixed"), { ok: true, discount_value: 10000 });
  assert.deepEqual(parseDiscountValue("1", "fixed"), { ok: true, discount_value: 100 });
  assert.equal(parseDiscountValue("0", "fixed").ok, false);
  assert.equal(parseDiscountValue("0x10", "fixed").ok, false);
  assert.equal(parseDiscountValue("1e2", "fixed").ok, false);
  assert.equal(parseDiscountValue("-1", "fixed").ok, false);
  assert.equal(parseDiscountValue(null, "fixed").ok, false);
  assert.equal(parseDiscountValue(100, "fixed").ok, false);

  // Paise above int4 max must reject (rupees string that converts beyond cap).
  const overInt4Rupees = String(Math.floor(INT4_MAX / 100) + 1) + ".00";
  assert.equal(parseDiscountValue(overInt4Rupees, "fixed").ok, false);
});

test("parseMinSubtotalPaise accepts rupees-only zero-or-more and blanks to 0", () => {
  assert.deepEqual(parseMinSubtotalPaise(null), { ok: true, min_subtotal_paise: 0 });
  assert.deepEqual(parseMinSubtotalPaise(""), { ok: true, min_subtotal_paise: 0 });
  assert.deepEqual(parseMinSubtotalPaise("0"), { ok: true, min_subtotal_paise: 0 });
  assert.deepEqual(parseMinSubtotalPaise("199.00"), { ok: true, min_subtotal_paise: 19900 });
  assert.equal(parseMinSubtotalPaise("0x10").ok, false);
  assert.equal(parseMinSubtotalPaise("1e2").ok, false);
  assert.equal(parseMinSubtotalPaise("-1").ok, false);
  assert.equal(parseMinSubtotalPaise(199).ok, false);
});

test("parsePromoCode and parsePromoId validate charset and UUID shape", () => {
  assert.deepEqual(parsePromoCode("  welcome15 "), { ok: true, code: "WELCOME15" });
  assert.equal(parsePromoCode("A").ok, false);
  assert.equal(parsePromoCode("bad code!").ok, false);
  assert.equal(parsePromoCode("_LEADING").ok, false);
  assert.equal(parsePromoCode(null).ok, false);
  assert.equal(parsePromoCode(12).ok, false);

  assert.deepEqual(parsePromoId(PROMO_ID), { ok: true, id: PROMO_ID });
  assert.equal(parsePromoId("not-a-uuid").ok, false);
  assert.equal(parsePromoId("").ok, false);
  assert.equal(parsePromoId(null).ok, false);
  assert.equal(parsePromoId(PROMO_ID.toUpperCase().replace(/-/g, "")).ok, false);

  assert.deepEqual(parseDiscountType("Percent"), { ok: true, discount_type: "percent" });
  assert.equal(parseDiscountType("bogus").ok, false);
});

test("validatePromoDeskInput normalizes a valid payload and format helpers stay readable", () => {
  const result = validatePromoDeskInput({
    code: " save20 ",
    discount_type: "fixed",
    discount_value: "100.50",
    active: "on",
    max_uses: "",
    per_user_limit: "2",
    min_subtotal: "199",
    starts_at: "2026-06-15T05:30",
    ends_at: "2026-06-16T05:30",
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.data, {
      code: "SAVE20",
      discount_type: "fixed",
      discount_value: 10050,
      active: true,
      max_uses: null,
      per_user_limit: 2,
      min_subtotal_paise: 19900,
      starts_at: "2026-06-15T00:00:00.000Z",
      ends_at: "2026-06-16T00:00:00.000Z",
    });
  }

  assert.equal(formatPromoDiscountLabel("percent", 15), "15% off");
  assert.match(formatPromoDiscountLabel("fixed", 10000), /₹/);
  assert.equal(paiseToRupeesInput(10050), "100.50");
  assert.equal(paiseToRupeesInput(-1), "0");
});

// --- 3. mapPromoDeskError ---------------------------------------------------

test("mapPromoDeskError maps 23505 duplicate code to a clean notice without leaking SQL or PG codes", () => {
  const notice = mapPromoDeskError({
    code: "23505",
    message: 'duplicate key value violates unique constraint "discount_codes_code_key"',
  });
  assert.equal(notice, "A promo code with that code already exists.");
  assert.equal(notice.includes("23505"), false);
  assert.equal(/duplicate key|unique constraint|SQL|stack/i.test(notice), false);

  const messageOnly = mapPromoDeskError({
    message: "duplicate key value violates unique constraint discount_codes_code_key",
  });
  assert.equal(messageOnly, "A promo code with that code already exists.");
  assert.equal(messageOnly.includes("discount_codes_code_key"), false);

  const generic = mapPromoDeskError({ code: "XX000", message: "explosion at line 42" });
  assert.equal(generic, "That promo could not be saved. Try again.");
  assert.equal(generic.includes("XX000"), false);
  assert.equal(generic.includes("explosion"), false);

  assert.match(mapPromoDeskError({ code: "42501", message: "permission denied" }), /permission/i);
  assert.match(
    mapPromoDeskError({ code: "23514", message: "violates check constraint ends_at" }),
    /End time must be after/i,
  );
});

// --- 4. Desk wiring ---------------------------------------------------------

test("promo desk page and chrome wire IST labels, parsePromoId edit, redemptions, and requireAdmin without service client", () => {
  const page = readRepo("app/admin/promos/page.tsx");
  const actions = readRepo("app/admin/promos/actions.ts");
  const chrome = readRepo("app/admin/desk-chrome.tsx");
  const helpers = readRepo("lib/promo-desk.ts");

  assert.match(page, /parsePromoId/);
  assert.match(page, /Starts at \(IST\)/);
  assert.match(page, /Ends at \(IST\)/);
  assert.match(page, /used_count/);
  assert.match(page, /Redemptions/);
  assert.match(page, /toDatetimeLocalValue/);
  assert.match(page, /createPromoCode/);
  assert.match(page, /updatePromoCode/);
  assert.match(page, /togglePromoCodeActive/);

  assert.match(chrome, /href:\s*["']\/admin\/promos["']/);
  assert.match(chrome, /Promos/);

  assert.match(actions, /requireAdmin\(/);
  assert.match(actions, /createPromoCode/);
  assert.match(actions, /updatePromoCode/);
  assert.match(actions, /togglePromoCodeActive/);
  assert.match(actions, /revalidatePath\(["']\/admin\/promos["']\)/);
  assert.equal(actions.includes("createServiceClient"), false);
  assert.equal(actions.includes("createAdminClient"), false);
  assert.equal(actions.includes("@/lib/supabase/service"), false);

  assert.match(helpers, /Asia\/Kolkata/);
  assert.match(helpers, /\+05:30/);
  assert.match(helpers, /2_147_483_647/);
});

// --- 5. Server actions: auth + invalid payloads -----------------------------

test("createPromoCode denies non-admin customer and unauthenticated callers without mutating", async () => {
  const calls: TableCall[] = [];

  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "customer" },
    supabase: promoDeskSupabaseStub({ calls }),
    calls: [],
  };
  const customerDigest = await catchRedirect(() => createPromoCode(validCreateForm()));
  assert.match(customerDigest, /not admin|NEXT_REDIRECT|\/account/);
  assert.equal(calls.length, 0);

  featureGlob().__featureTest = {
    profile: null,
    supabase: promoDeskSupabaseStub({ calls }),
    calls: [],
  };
  const anonDigest = await catchRedirect(() => createPromoCode(validCreateForm()));
  assert.match(anonDigest, /admin profile not set|NEXT_REDIRECT|login/i);
  assert.equal(calls.length, 0);
});

test("updatePromoCode and togglePromoCodeActive deny non-admin without mutating", async () => {
  const calls: TableCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "customer" },
    supabase: promoDeskSupabaseStub({ calls }),
    calls: [],
  };

  const updateDigest = await catchRedirect(() => updatePromoCode(validUpdateForm()));
  assert.match(updateDigest, /not admin|NEXT_REDIRECT|\/account/);

  const toggleDigest = await catchRedirect(() => togglePromoCodeActive(toggleForm(PROMO_ID, "1")));
  assert.match(toggleDigest, /not admin|NEXT_REDIRECT|\/account/);
  assert.equal(calls.length, 0);
});

test("createPromoCode rejects invalid payloads without mutating the database", async () => {
  const calls: TableCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: promoDeskSupabaseStub({ calls }),
    calls: [],
  };

  const invalidOverrides: Array<Record<string, string>> = [
    { code: "!" },
    { discount_value: "0x10" },
    { discount_value: "1e2" },
    { discount_value: "1.5", discount_type: "percent" },
    { discount_value: "101", discount_type: "percent" },
    { max_uses: "0" },
    { max_uses: String(INT4_MAX + 1) },
    { per_user_limit: "-1" },
    { min_subtotal: "1e2" },
    { starts_at: "not-a-date" },
    { starts_at: "2026-06-16T05:30", ends_at: "2026-06-15T05:30" },
  ];
  for (const overrides of invalidOverrides) {
    const digest = await catchRedirect(() => createPromoCode(validCreateForm(overrides)));
    assert.match(digest, /notice=/);
    assert.equal(calls.length, 0, `overrides=${JSON.stringify(overrides)}`);
  }
});

test("updatePromoCode and togglePromoCodeActive reject invalid promo ids without mutating", async () => {
  const calls: TableCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: promoDeskSupabaseStub({ calls }),
    calls: [],
  };

  const badUpdate = await catchRedirect(() =>
    updatePromoCode(validUpdateForm({ id: "not-a-uuid" })),
  );
  assert.match(badUpdate, /notice=/);
  assert.equal(calls.length, 0);

  const badToggle = await catchRedirect(() => togglePromoCodeActive(toggleForm("bad-id", "1")));
  assert.match(badToggle, /notice=/);
  assert.equal(calls.length, 0);
});

// --- 6. Server actions: happy paths + duplicate mapping ---------------------

test("createPromoCode inserts normalized payload, revalidates /admin/promos, and maps 23505 cleanly", async () => {
  const calls: TableCall[] = [];
  const revalidateCalls: string[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: promoDeskSupabaseStub({ calls }),
    calls: revalidateCalls,
  };

  const startsLocal = "2026-06-15T05:30";
  const endsLocal = "2026-06-20T18:00";
  const digest = await catchRedirect(() =>
    createPromoCode(
      validCreateForm({
        code: " welcome15 ",
        discount_type: "percent",
        discount_value: "15",
        active: "on",
        max_uses: "100",
        per_user_limit: "1",
        min_subtotal: "199.00",
        starts_at: startsLocal,
        ends_at: endsLocal,
      }),
    ),
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.op, "insert");
  assert.deepEqual(calls[0]?.values, {
    code: "WELCOME15",
    discount_type: "percent",
    discount_value: 15,
    active: true,
    max_uses: 100,
    per_user_limit: 1,
    min_subtotal_paise: 19900,
    starts_at: "2026-06-15T00:00:00.000Z",
    ends_at: "2026-06-20T12:30:00.000Z",
  });
  assert.ok(revalidateCalls.includes("revalidatePath:/admin/promos"));
  assert.match(digest, /Promo(\+|%20| )code(\+|%20| )created/);

  // Duplicate code → clean notice, still no raw PG leak.
  const dupCalls: TableCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: promoDeskSupabaseStub({
      calls: dupCalls,
      insertError: {
        code: "23505",
        message: 'duplicate key value violates unique constraint "discount_codes_code_key"',
      },
    }),
    calls: [],
  };
  const dupDigest = await catchRedirect(() => createPromoCode(validCreateForm()));
  assert.equal(dupCalls.length, 1);
  assert.match(dupDigest, /already(\+|%20| )exists/i);
  assert.equal(dupDigest.includes("23505"), false);
  assert.equal(/discount_codes_code_key|unique constraint/i.test(dupDigest), false);
});

test("updatePromoCode updates only the target promo id and revalidates /admin/promos", async () => {
  const calls: TableCall[] = [];
  const revalidateCalls: string[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: promoDeskSupabaseStub({ calls }),
    calls: revalidateCalls,
  };

  // Relative window around now so live Date comparisons stay stable if code ever uses Date.now().
  const startIso = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const endIso = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
  const startsLocal = toDatetimeLocalValue(startIso);
  const endsLocal = toDatetimeLocalValue(endIso);

  const digest = await catchRedirect(() =>
    updatePromoCode(
      validUpdateForm({
        id: PROMO_ID,
        code: "save20",
        discount_type: "fixed",
        discount_value: "100.00",
        active: "on",
        max_uses: "",
        per_user_limit: "2",
        min_subtotal: "0",
        starts_at: startsLocal,
        ends_at: endsLocal,
      }),
    ),
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.op, "update");
  assert.deepEqual(calls[0]?.filters, [{ column: "id", value: PROMO_ID }]);
  assert.equal(
    (calls[0]?.filters ?? []).some((f) => f.value === OTHER_PROMO_ID),
    false,
  );
  assert.equal(calls[0]?.values?.code, "SAVE20");
  assert.equal(calls[0]?.values?.discount_type, "fixed");
  assert.equal(calls[0]?.values?.discount_value, 10000);
  assert.equal(calls[0]?.values?.active, true);
  assert.equal(calls[0]?.values?.max_uses, null);
  assert.equal(calls[0]?.values?.per_user_limit, 2);
  assert.equal(calls[0]?.values?.min_subtotal_paise, 0);
  assert.equal(typeof calls[0]?.values?.updated_at, "string");
  assert.ok(revalidateCalls.includes("revalidatePath:/admin/promos"));
  assert.match(digest, /Promo(\+|%20| )code(\+|%20| )updated/);
});

test("togglePromoCodeActive toggles active for the target promo id and revalidates", async () => {
  const calls: TableCall[] = [];
  const revalidateCalls: string[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: promoDeskSupabaseStub({ calls }),
    calls: revalidateCalls,
  };

  const activateDigest = await catchRedirect(() =>
    togglePromoCodeActive(toggleForm(PROMO_ID, "1")),
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.op, "update");
  assert.deepEqual(calls[0]?.filters, [{ column: "id", value: PROMO_ID }]);
  assert.equal(calls[0]?.values?.active, true);
  assert.equal(typeof calls[0]?.values?.updated_at, "string");
  assert.ok(revalidateCalls.includes("revalidatePath:/admin/promos"));
  assert.match(activateDigest, /activated/i);

  const deactivateCalls: TableCall[] = [];
  featureGlob().__featureTest = {
    profile: { id: ADMIN_ID, role: "admin" },
    supabase: promoDeskSupabaseStub({ calls: deactivateCalls }),
    calls: [],
  };
  const deactivateDigest = await catchRedirect(() =>
    togglePromoCodeActive(toggleForm(PROMO_ID, "0")),
  );
  assert.equal(deactivateCalls.length, 1);
  assert.equal(deactivateCalls[0]?.values?.active, false);
  assert.match(deactivateDigest, /deactivated/i);
});
