import type { Metadata } from "next";
import { Suspense } from "react";
import { HomeScreen } from "@/components/storefront/home-screen";
import { RouteLoading } from "@/components/storefront/route-loading";
import { SessionChrome, SessionChromeFallback } from "@/components/storefront/session-chrome";
import { deferPublicCacheToRequest } from "@/lib/cache/defer-public-read";
import { getHomeContent, getSeo } from "@/lib/queries/home";
import { withLiveStock } from "@/lib/queries/live-stock";
import { publicPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await deferPublicCacheToRequest();
  const seo = await getSeo("/");
  return publicPageMetadata({
    path: "/",
    title: seo?.title ?? "EARTHHITTA — Botanical Apothecary",
    description: seo?.description,
  });
}

export default function HomePage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  await deferPublicCacheToRequest();
  const content = await getHomeContent();
  // Dispensary add-to-bag uses product.stock — overlay live shelf units (uncached).
  const products = await withLiveStock(content.dispensary.products);

  return (
    <HomeScreen
      content={{
        ...content,
        dispensary: { ...content.dispensary, products },
      }}
      session={
        <Suspense fallback={<SessionChromeFallback />}>
          <SessionChrome />
        </Suspense>
      }
    />
  );
}
