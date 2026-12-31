import type { MetadataRoute } from "next";
import { deferPublicCacheToRequest } from "@/lib/cache/defer-public-read";
import { getCachedSitemapEntries } from "@/lib/seo";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await deferPublicCacheToRequest();
  return getCachedSitemapEntries();
}
