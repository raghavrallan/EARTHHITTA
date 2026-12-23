// feature: validation
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addressSchema,
  nextLineQuantity,
  parseResultsPanel,
  parseRitualSteps,
  productFormSchema,
  productImageFormSchema,
  productImageUrlSchema,
  productResultsPanelSchema,
  productRitualStepsSchema,
  productVariantFormSchema,
  quantitySchema,
  validWeightGrams,
} from "../../lib/validation.ts";

const address = {
  fullName: "Buyer Test",
  line1: "12 Spice Lane",
  city: "Kochi",
  region: "Kerala",
  postalCode: "682001",
  country: "India",
  phone: "9000000001",
};

const product = {
  collectionId: "11111111-1111-4111-8111-111111111111",
  slug: "mindful-herbal-tea",
  name: "Mindful Herbal Tea",
  ritual: "teas",
  latin: "Camellia sinensis",
  badge: "Daily",
  badgeTone: "primary",
  price: "32.00",
  stock: 40,
  summary: "A calm evening cup.",
  description: "Leaves for a short steep after supper.",
  imageUrl: "https://lh3.googleusercontent.com/tea.jpg",
  imageAlt: "Tin of tea",
  published: true,
  sortOrder: 1,
  weightGrams: 250,
};

test("a phone needs 10 digits and at most 40 characters", () => {
  assert.equal(addressSchema.safeParse(address).success, true);
  assert.equal(addressSchema.safeParse({ ...address, phone: "+91 90000 00002" }).success, true);
  assert.equal(addressSchema.safeParse({ ...address, phone: "  9000000001  " }).success, true);

  const short = addressSchema.safeParse({ ...address, phone: "12345" });
  assert.equal(short.success, false);
  if (!short.success) {
    assert.match(short.error.issues.map((issue) => issue.message).join(" "), /10 digits/);
  }

  assert.equal(addressSchema.safeParse({ ...address, phone: "123456789" }).success, false);

  const long = addressSchema.safeParse({ ...address, phone: "1".repeat(41) });
  assert.equal(long.success, false);
  if (!long.success) {
    assert.match(long.error.issues.map((issue) => issue.message).join(" "), /too long/);
  }
});

test("the product price is a trimmed string", () => {
  const trimmed = productFormSchema.safeParse({ ...product, price: " 32.50 " });
  assert.equal(trimmed.success, true);
  if (trimmed.success) {
    assert.equal(trimmed.data.price, "32.50");
  }

  assert.equal(productFormSchema.safeParse({ ...product, price: undefined }).success, false);
});

test("the product form rejects names, stock, and weights outside their bounds", () => {
  assert.equal(productFormSchema.safeParse(product).success, true);
  assert.equal(productFormSchema.safeParse({ ...product, name: "Ab" }).success, true);
  assert.equal(productFormSchema.safeParse({ ...product, name: "A" }).success, false);
  assert.equal(productFormSchema.safeParse({ ...product, name: "A".repeat(121) }).success, false);
  assert.equal(productFormSchema.safeParse({ ...product, stock: 0 }).success, true);
  assert.equal(productFormSchema.safeParse({ ...product, stock: 10000 }).success, true);
  assert.equal(productFormSchema.safeParse({ ...product, stock: -1 }).success, false);
  assert.equal(productFormSchema.safeParse({ ...product, stock: 10001 }).success, false);
  assert.equal(productFormSchema.safeParse({ ...product, weightGrams: 1 }).success, true);
  assert.equal(productFormSchema.safeParse({ ...product, weightGrams: 20000 }).success, true);
  assert.equal(productFormSchema.safeParse({ ...product, weightGrams: 0 }).success, false);
  assert.equal(productFormSchema.safeParse({ ...product, weightGrams: 20001 }).success, false);
  assert.equal(productFormSchema.safeParse({ ...product, slug: "Not A Slug" }).success, false);
  assert.equal(productFormSchema.safeParse({ ...product, slug: "a" }).success, true);
  assert.equal(productFormSchema.safeParse({ ...product, slug: "a-b" }).success, true);
  assert.equal(productFormSchema.safeParse({ ...product, slug: "a-" }).success, false);
  assert.equal(productFormSchema.safeParse({ ...product, slug: "-a" }).success, false);
  assert.equal(productFormSchema.safeParse({ ...product, slug: "a--b" }).success, false);
});

test("a bag line stays between 1 and 10, including what is already in the bag", () => {
  const id = product.collectionId;
  assert.equal(quantitySchema.safeParse({ productId: id, quantity: 1 }).success, true);
  assert.equal(quantitySchema.safeParse({ productId: id, quantity: 10 }).success, true);
  assert.equal(quantitySchema.safeParse({ productId: id, quantity: 0 }).success, false);
  assert.equal(quantitySchema.safeParse({ productId: id, quantity: 11 }).success, false);
  assert.equal(nextLineQuantity(0, 1), 1);
  assert.equal(nextLineQuantity(8, 2), 10);
  assert.equal(nextLineQuantity(8, 3), null);
  assert.equal(nextLineQuantity(10, 1), null);
});

test("weight grams are a whole number from 1 to 20000", () => {
  assert.equal(validWeightGrams(1), true);
  assert.equal(validWeightGrams(20000), true);
  assert.equal(validWeightGrams(0), false);
  assert.equal(validWeightGrams(1.5), false);
  assert.equal(validWeightGrams(20001), false);
});

test("product gallery urls use https on an allowed host", () => {
  assert.equal(productImageUrlSchema.safeParse("https://lh3.googleusercontent.com/a.jpg").success, true);
  assert.equal(productImageUrlSchema.safeParse("http://lh3.googleusercontent.com/a.jpg").success, false);
  assert.equal(productImageUrlSchema.safeParse("https://example.com/a.jpg").success, false);
  assert.equal(
    productImageFormSchema.safeParse({
      productId: product.collectionId,
      url: "https://lh3.googleusercontent.com/a.jpg",
      alt: "Amber bottle",
      sortOrder: 1,
    }).success,
    true,
  );
});

test("product variants need a label, positive price, and sku", () => {
  const variant = {
    productId: product.collectionId,
    label: "30 ml / 1.0 fl oz",
    priceCents: 8800,
    sku: "KK-30",
    sortOrder: 1,
    active: true,
  };
  assert.equal(productVariantFormSchema.safeParse(variant).success, true);
  assert.equal(productVariantFormSchema.safeParse({ ...variant, priceCents: 0 }).success, false);
  assert.equal(productVariantFormSchema.safeParse({ ...variant, sku: "" }).success, false);
});

test("ritual steps and results panels parse or become null when empty", () => {
  const ritual = {
    title: "The Evening Radiance Ritual",
    intro: "A short evening practice.",
    steps: [{ number: "1", title: "Awaken", body: "Mist the skin first." }],
  };
  assert.equal(productRitualStepsSchema.safeParse(ritual).success, true);
  assert.deepEqual(parseRitualSteps(null), null);
  assert.deepEqual(parseRitualSteps({ title: "" }), null);
  assert.equal(parseRitualSteps(ritual)?.title, ritual.title);

  const results = {
    eyebrow: "Documented Efficacy",
    title: "Observed Over 28 Lunar Days",
    intro: "A small panel study.",
    attribution: "Independent panel",
    stats: [{ value: "96%", body: "Noticed luminous tone." }],
  };
  assert.equal(productResultsPanelSchema.safeParse(results).success, true);
  assert.deepEqual(parseResultsPanel(undefined), null);
  assert.deepEqual(parseResultsPanel({ eyebrow: "x" }), null);
  assert.equal(parseResultsPanel(results)?.stats.length, 1);
});

test("product image URLs must be https on an allow-listed host", () => {
  const badHost = productFormSchema.safeParse({ ...product, imageUrl: "https://example.com/tea.jpg" });
  assert.equal(badHost.success, false);
  if (!badHost.success) {
    assert.match(badHost.error.issues[0]?.message ?? "", /allowed host/i);
  }
  assert.equal(productFormSchema.safeParse({ ...product, imageUrl: "http://lh3.googleusercontent.com/tea.jpg" }).success, false);
  assert.equal(productFormSchema.safeParse(product).success, true);
});
