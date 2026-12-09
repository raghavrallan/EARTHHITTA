// feature: policy-pages
import assert from "node:assert/strict";
import { test } from "node:test";
import { isPolicySlug, policyLinks } from "../../lib/navigation.ts";

test("policy pages are shipping, privacy, terms, and faq", () => {
  for (const slug of ["shipping", "privacy", "terms", "faq"]) {
    assert.equal(isPolicySlug(slug), true, slug);
  }
  assert.equal(isPolicySlug("story"), false);
  assert.equal(isPolicySlug("ingredients"), false);
  assert.equal(isPolicySlug("shipping/../admin"), false);
  assert.equal(isPolicySlug(""), false);
  const fromLinks = policyLinks.map((link) => link.href.slice("/pages/".length));
  assert.deepEqual(fromLinks.sort(), ["faq", "privacy", "shipping", "terms"]);
});
