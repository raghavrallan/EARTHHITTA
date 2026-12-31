import { deferPublicCacheToRequest } from "@/lib/cache/defer-public-read";
import { getHomeContent } from "@/lib/queries/home";
import { withLiveStock } from "@/lib/queries/live-stock";

/**
 * Home JSON for the storefront. `getHomeContent` is `"use cache"` (anon client).
 * Dispensary `stock` is overlaid live so API consumers never see the cache placeholder.
 * `routeCachePolicy("/api/home")` is `cacheable` (exact carve-out); other `/api/*` stay dynamic.
 */
export async function GET() {
  await deferPublicCacheToRequest();
  const content = await getHomeContent();
  const products = await withLiveStock(content.dispensary.products);
  return Response.json({
    ...content,
    dispensary: { ...content.dispensary, products },
  });
}
