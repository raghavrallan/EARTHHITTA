// feature: shop-search
import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogPage, catalogPageCount, catalogSearchTerm, shopPageHref, shopQuery } from "../../lib/catalog.ts";

test("shop keeps a known ritual and sort, and unknown values fall back", () => {
  assert.deepEqual(shopQuery({ q: " mint ", ritual: "teas", sort: "price-desc", page: "3" }), {
    q: " mint ",
    ritual: "teas",
    sort: "price-desc",
    page: 3,
  });
  assert.deepEqual(shopQuery({ ritual: "oils", sort: "newest", page: "0" }), {
    q: "",
    ritual: "",
    sort: "featured",
    page: 1,
  });
  assert.equal(shopQuery({ page: "no" }).page, 1);
  assert.equal(shopQuery({ sort: "name" }).sort, "name");
  assert.equal(shopQuery({ sort: "price-asc" }).sort, "price-asc");
  assert.equal(shopQuery({ ritual: "skincare" }).ritual, "skincare");
});

test("later shop pages keep the ritual, sort, and search in the query string", () => {
  assert.equal(
    shopPageHref({ q: "tea", ritual: "teas", sort: "price-asc", page: 2 }),
    "/shop?q=tea&ritual=teas&sort=price-asc&page=2",
  );
  assert.equal(shopPageHref({ ritual: "", sort: "featured", page: 1 }), "/shop?page=1");
  assert.equal(catalogPage(undefined), 1);
  assert.equal(catalogPage(0), 1);
  assert.equal(catalogPage(-3), 1);
  assert.equal(catalogPage(4), 4);
  assert.equal(catalogPageCount(0, 12), 1);
  assert.equal(catalogPageCount(12, 12), 1);
  assert.equal(catalogPageCount(13, 12), 2);
});

test("search terms strip wildcard characters before they are used", () => {
  assert.equal(catalogSearchTerm("%tea_, oil%"), "tea oil");
  assert.equal(catalogSearchTerm("  mindful  "), "mindful");
  assert.equal(catalogSearchTerm("%%%"), "");
  assert.equal(catalogSearchTerm(""), "");
});
