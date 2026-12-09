// feature: catalog-home
import assert from "node:assert/strict";
import { test } from "node:test";
import { averageRating, collectionCountLabel, formulationsForRitual } from "../../lib/catalog.ts";

const products = [
  { name: "Kumkumadi", ritual: "skincare" as const },
  { name: "Mindful Herbal Tea", ritual: "teas" as const },
];

test("a formulation with no ratings has a null average, and the average is the mean", () => {
  assert.equal(averageRating([]), null);
  assert.equal(averageRating([{ rating: 5 }]), 5);
  assert.equal(averageRating([{ rating: 5 }, { rating: 3 }]), 4);
  assert.equal(averageRating([{ rating: 1 }, { rating: 1 }, { rating: 4 }]), 2);
});

test("the home filter keeps one ritual, and one formulation is labeled in the singular", () => {
  assert.deepEqual(formulationsForRitual(products, "all"), products);
  assert.deepEqual(
    formulationsForRitual(products, "teas").map((product) => product.name),
    ["Mindful Herbal Tea"],
  );
  assert.deepEqual(
    formulationsForRitual(products, "skincare").map((product) => product.name),
    ["Kumkumadi"],
  );
  assert.equal(collectionCountLabel(0), "View 0 formulations");
  assert.equal(collectionCountLabel(1), "View 1 formulation");
  assert.equal(collectionCountLabel(2), "View 2 formulations");
});
