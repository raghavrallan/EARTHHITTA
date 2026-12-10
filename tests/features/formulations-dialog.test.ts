// feature: formulations-dialog
import assert from "node:assert/strict";
import { test } from "node:test";
import { firstZodMessage, isUniqueViolation } from "../../lib/desk-helpers.ts";
import { formulationRemoval, formulationReturn, publishedFlag } from "../../lib/errors.ts";
import { productFormSchema } from "../../lib/validation.ts";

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

test("a formulation on an order is archived, and a free formulation is deleted", () => {
  assert.equal(formulationRemoval("23503"), "archive");
  assert.equal(formulationRemoval(undefined), "deleted");
  assert.equal(formulationRemoval("42501"), "failed");
  assert.equal(formulationReturn("/admin/operations"), "/admin/operations");
  assert.equal(formulationReturn("/admin/products"), "/admin/products");
  assert.equal(formulationReturn(null), "/admin/products");
  assert.equal(publishedFlag("true"), true);
  assert.equal(publishedFlag("false"), false);
  assert.equal(publishedFlag("on"), false);
});

test("the formulation slug stays lowercase", () => {
  assert.equal(productFormSchema.safeParse(product).success, true);
  assert.equal(productFormSchema.safeParse({ ...product, slug: "Not A Slug" }).success, false);
  assert.equal(productFormSchema.safeParse({ ...product, slug: "tea_oil" }).success, false);
  assert.equal(productFormSchema.safeParse({ ...product, slug: "a-b" }).success, true);
});

test("formulation validation surfaces the first Zod message and maps unique violations", () => {
  const badImage = productFormSchema.safeParse({ ...product, imageUrl: "https://example.com/x.jpg" });
  assert.equal(badImage.success, false);
  if (!badImage.success) {
    assert.match(firstZodMessage(badImage.error, "Check the formulation fields."), /allowed host/i);
  }
  assert.equal(isUniqueViolation({ code: "23505" }), true);
  assert.equal(isUniqueViolation({ code: "42501" }), false);
});
