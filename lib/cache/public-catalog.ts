/**
 * Public catalog cache invalidation helpers (v2.0.3 item 3).
 *
 * Server Actions use {@link updatePublicCatalogTags} (`updateTag`) for
 * read-your-own-writes. Route Handlers use {@link revalidatePublicCatalogTags}
 * (`revalidateTag(tag, "max")`). Never call these from SQL — stock shown on
 * the storefront is always overlaid from a live uncached read.
 *
 * Tag name constants live in `public-catalog-tags.ts` so query modules can
 * import tags without pulling Server Action-only `updateTag` into Node tests.
 */
import { revalidateTag, updateTag } from "next/cache";
import type { PublicCatalogTag } from "@/lib/cache/public-catalog-tags";

export type { PublicCatalogTag } from "@/lib/cache/public-catalog-tags";
export {
  CACHE_TAG_PRODUCTS,
  CACHE_TAG_CATEGORIES,
  CACHE_TAG_HOME,
  CACHE_TAG_JOURNAL,
  CACHE_TAG_SEO,
  productCacheTag,
  reviewsCacheTag,
  journalPostCacheTag,
} from "@/lib/cache/public-catalog-tags";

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
