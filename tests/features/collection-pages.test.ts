// feature: collection-pages
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  collectionPageCopy,
  faqEntriesFromBody,
  isCollectionSlug,
} from "../../lib/collection-pages.ts";

test("the three Stitch collection slugs have page copy", () => {
  for (const slug of ["teas", "face-oils-ubtans", "hair-lip"] as const) {
    assert.equal(isCollectionSlug(slug), true, slug);
    const copy = collectionPageCopy(slug);
    assert.ok(copy, slug);
    assert.ok(copy.values.length >= 3, slug);
    assert.equal(copy.ritualSteps.length, 4, slug);
    assert.equal(copy.brandPoints.length, 3, slug);
  }
  assert.equal(isCollectionSlug("unknown"), false);
  assert.equal(collectionPageCopy("unknown"), null);
});

test("faq body paragraphs split on the first question mark", () => {
  const body = `How do I change a bag? Open the bag, set the quantity, or remove the line.

When is an order final? After a staff member marks it fulfilled.

No question here stays out.`;
  assert.deepEqual(faqEntriesFromBody(body), [
    {
      question: "How do I change a bag?",
      answer: "Open the bag, set the quantity, or remove the line.",
    },
    {
      question: "When is an order final?",
      answer: "After a staff member marks it fulfilled.",
    },
  ]);
  assert.deepEqual(faqEntriesFromBody(""), []);
});
