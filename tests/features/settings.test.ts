// feature: settings
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMoneyCents } from "../../lib/money.ts";
import { settingsFormSchema, settingsWrite } from "../../lib/validation.ts";

const fields = {
  announcement: "Free delivery over the threshold.",
  freeShipping: "75",
  shipping: "8",
  minimumOrder: "199",
  taxRateBps: 0,
  lowStockThreshold: 8,
};

test("settings accepts the announcement, shipping, tax, and low-stock fields, and the write omits currency", () => {
  const parsed = settingsFormSchema.safeParse(fields);
  assert.equal(parsed.success, true);
  assert.equal(settingsFormSchema.safeParse({ ...fields, announcement: "   " }).success, false);
  assert.equal(settingsFormSchema.safeParse({ ...fields, announcement: "a".repeat(2000) }).success, true);
  assert.equal(settingsFormSchema.safeParse({ ...fields, announcement: "a".repeat(2001) }).success, false);
  assert.equal(settingsFormSchema.safeParse({ ...fields, taxRateBps: 0 }).success, true);
  assert.equal(settingsFormSchema.safeParse({ ...fields, taxRateBps: 10000 }).success, true);
  assert.equal(settingsFormSchema.safeParse({ ...fields, taxRateBps: 10001 }).success, false);
  assert.equal(settingsFormSchema.safeParse({ ...fields, taxRateBps: -1 }).success, false);
  assert.equal(settingsFormSchema.safeParse({ ...fields, lowStockThreshold: 0 }).success, true);
  assert.equal(settingsFormSchema.safeParse({ ...fields, lowStockThreshold: 100000 }).success, true);
  assert.equal(settingsFormSchema.safeParse({ ...fields, lowStockThreshold: 100001 }).success, false);
  assert.equal(parseMoneyCents("0"), 0);
  assert.equal(parseMoneyCents("75"), 7500);
  assert.equal(parseMoneyCents("8"), 800);

  const row = settingsWrite({
    announcement: fields.announcement,
    freeShippingCents: 7500,
    shippingCents: 800,
    minimumOrderCents: 19900,
    taxRateBps: 0,
    lowStockThreshold: 8,
  });
  assert.equal("currency" in row, false);
  assert.deepEqual(Object.keys(row).sort(), [
    "announcement",
    "free_shipping_threshold_cents",
    "low_stock_threshold",
    "minimum_order_cents",
    "shipping_cents",
    "tax_rate_bps",
  ]);
  assert.equal(row.free_shipping_threshold_cents, 7500);
  assert.equal(row.shipping_cents, 800);
});
