import type { Metadata } from "next";
import { Suspense } from "react";
import { BagBadge } from "@/components/storefront/bag-count";
import { HomeScreen } from "@/components/storefront/home-screen";
import { RouteLoading } from "@/components/storefront/route-loading";
import { SessionAccountMenu, SessionBagBadge } from "@/components/storefront/session-chrome";
import { getHomeContent, getSeo } from "@/lib/queries/home";
import { publicPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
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
  const content = await getHomeContent();

  return (
    <HomeScreen
      content={content}
      bag={
        <Suspense fallback={<BagBadge count={0} />}>
          <SessionBagBadge />
        </Suspense>
      }
      account={
        <Suspense fallback={null}>
          <SessionAccountMenu />
        </Suspense>
      }
    />
  );
}
