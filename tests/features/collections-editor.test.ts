// feature: collections-editor
import assert from "node:assert/strict";
import { test } from "node:test";
import { collectionFormSchema } from "../../lib/validation.ts";

const collection = {
  id: "a0000000-0000-4000-8000-000000000001",
  slug: "teas",
  name: "Mind & Gut Herbal Teas",
  headline: "A Gentle Ritual in Every Sip.",
  eyebrow: "Internal Harmony",
  description: "Thoughtfully blended adaptogenic infusions for daily tea ceremonies.",
  imageUrl: "https://lh3.googleusercontent.com/tea.jpg",
  imageAlt: "Loose-leaf tea in a ceramic bowl",
  sortOrder: 1,
};

test("a collection keeps its nav name, accepts an optional page headline, and needs a lowercase slug", () => {
  const parsed = collectionFormSchema.safeParse(collection);
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.name, "Mind & Gut Herbal Teas");
    assert.equal(parsed.data.headline, "A Gentle Ritual in Every Sip.");
  }
  assert.equal(collectionFormSchema.safeParse({ ...collection, slug: "Tea Shelf" }).success, false);
  assert.equal(collectionFormSchema.safeParse({ ...collection, headline: "" }).success, true);
  const blank = collectionFormSchema.safeParse({ ...collection, headline: "" });
  assert.equal(blank.success, true);
  if (blank.success) {
    assert.equal(blank.data.headline, null);
  }
  assert.equal(collectionFormSchema.safeParse({ ...collection, headline: "x" }).success, false);
});
