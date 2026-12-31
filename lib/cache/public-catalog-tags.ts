/**
 * Public catalog cache tag names (safe to import from query modules / tests).
 * Invalidation helpers live in `public-catalog.ts` so Node feature tests that
 * import query modules do not load Server Action-only `updateTag`.
 */

/** Broad published-product list / dispensary / companions / ratings aggregates. */
export const CACHE_TAG_PRODUCTS = "products";

/** Collection list + collection facets. */
export const CACHE_TAG_CATEGORIES = "categories";

/** Home CMS (editorial home slugs, craft, botanicals, sanctuary, settings chrome). */
export const CACHE_TAG_HOME = "home";

/** Journal index + related posts. */
export const CACHE_TAG_JOURNAL = "journal";

/** SEO path entries. */
export const CACHE_TAG_SEO = "seo";

export type PublicCatalogTag =
  | typeof CACHE_TAG_PRODUCTS
  | typeof CACHE_TAG_CATEGORIES
  | typeof CACHE_TAG_HOME
  | typeof CACHE_TAG_JOURNAL
  | typeof CACHE_TAG_SEO
  | `product:${string}`
  | `reviews:${string}`
  | `journal:${string}`;

/** One product page (slug). */
export function productCacheTag(slug: string): PublicCatalogTag {
  return `product:${slug}`;
}

/** Approved review rows / aggregates for one product id. */
export function reviewsCacheTag(productId: string): PublicCatalogTag {
  return `reviews:${productId}`;
}

/** One journal post (slug). */
export function journalPostCacheTag(slug: string): PublicCatalogTag {
  return `journal:${slug}`;
}
