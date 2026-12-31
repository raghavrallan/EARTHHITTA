import { routeCachePolicy } from "@/lib/cwv-config";
import { getHomeContent } from "@/lib/queries/home";
import { withLiveStock } from "@/lib/queries/live-stock";

/**
 * Home JSON for the storefront. `getHomeContent` is `"use cache"` (anon client).
 * Dispensary `stock` is overlaid live so API consumers never see the cache placeholder.
 * `routeCachePolicy("/api/home")` is `cacheable` (exact carve-out); other `/api/*` stay dynamic.
 */
export async function GET() {
  if (routeCachePolicy("/api/home") !== "cacheable") {
    // Fail closed if the policy table drifts — never treat home as a session route by mistake.
    throw new Error("routeCachePolicy(/api/home) must stay cacheable");
  }
  const content = await getHomeContent();
  const products = await withLiveStock(content.dispensary.products);
  return Response.json({
    ...content,
    dispensary: { ...content.dispensary, products },
  });
}
