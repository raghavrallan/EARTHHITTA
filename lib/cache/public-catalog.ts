/**
 * Public catalog cache tags + invalidation helpers (v2.0.3 item 3).
 *
 * Server Actions use {@link updatePublicCatalogTags} (`updateTag`) for
 * read-your-own-writes. Route Handlers use {@link revalidatePublicCatalogTags}
 * (`revalidateTag(tag, "max")`). Never call these from SQL — stock shown on
 * the storefront is always overlaid from a live uncached read.
 */
import { revalidateTag, updateTag } from "next/cache";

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

/** One product page (slug). */
export function productCacheTag(slug: string): string {
  return `product:${slug}`;
}

/** Approved review rows / aggregates for one product id. */
export function reviewsCacheTag(productId: string): string {
  return `reviews:${productId}`;
}

/** One journal post (slug). */
export function journalPostCacheTag(slug: string): string {
  return `journal:${slug}`;
}

export type PublicCatalogTag =
  | typeof CACHE_TAG_PRODUCTS
  | typeof CACHE_TAG_CATEGORIES
  | typeof CACHE_TAG_HOME
  | typeof CACHE_TAG_JOURNAL
  | typeof CACHE_TAG_SEO
  | `product:${string}`
  | `reviews:${string}`
  | `journal:${string}`;

/** Immediate expire — Server Actions only. */
export function updatePublicCatalogTags(...tags: PublicCatalogTag[]): void {
  for (const tag of tags) {
    updateTag(tag);
  }
}

/** Stale-while-revalidate — Route Handlers (and Actions when SWR is enough). */
export function revalidatePublicCatalogTags(...tags: PublicCatalogTag[]): void {
  for (const tag of tags) {
    revalidateTag(tag, "max");
  }
}
