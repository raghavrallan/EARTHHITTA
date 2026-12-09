// feature: money-inr
import assert from "node:assert/strict";
import { test } from "node:test";
import { formatMoney, parseMoneyCents, rupeesToPaise } from "../../lib/money.ts";

test("formatMoney prints rupees from paise", () => {
  assert.equal(formatMoney(0), "₹0.00");
  assert.equal(formatMoney(800), "₹8.00");
  assert.equal(formatMoney(3200), "₹32.00");
  assert.equal(formatMoney(9600), "₹96.00");
  assert.equal(formatMoney(100000), "₹1,000.00");
});

test("rupeesToPaise accepts a positive rupee string with at most two decimals", () => {
  assert.equal(rupeesToPaise("32"), 3200);
  assert.equal(rupeesToPaise("32.5"), 3250);
  assert.equal(rupeesToPaise("32.50"), 3250);
  assert.equal(rupeesToPaise(" 32 "), 3200);
  assert.equal(rupeesToPaise("0.01"), 1);
  assert.equal(rupeesToPaise("0"), null);
  assert.equal(rupeesToPaise("0.00"), null);
  assert.equal(rupeesToPaise(""), null);
  assert.equal(rupeesToPaise("32.555"), null);
  assert.equal(rupeesToPaise("abc"), null);
  assert.equal(rupeesToPaise("-1"), null);
});

test("parseMoneyCents accepts zero through the signed 32-bit paise limit", () => {
  assert.equal(parseMoneyCents("0"), 0);
  assert.equal(parseMoneyCents("0.00"), 0);
  assert.equal(parseMoneyCents("8"), 800);
  assert.equal(parseMoneyCents("8.5"), 850);
  assert.equal(parseMoneyCents("75"), 7500);
  assert.equal(parseMoneyCents("21474836.47"), 2147483647);
  assert.equal(parseMoneyCents("30000000"), null);
  assert.equal(parseMoneyCents(""), null);
  assert.equal(parseMoneyCents("-1"), null);
  assert.equal(parseMoneyCents("8.555"), null);
});
