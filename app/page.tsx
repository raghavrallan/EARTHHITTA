import type { Metadata } from "next";
import { Suspense } from "react";
import { HomeScreen } from "@/components/storefront/home-screen";
import { RouteLoading } from "@/components/storefront/route-loading";
import { SessionChrome, SessionChromeFallback } from "@/components/storefront/session-chrome";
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
      session={
        <Suspense fallback={<SessionChromeFallback />}>
          <SessionChrome />
        </Suspense>
      }
    />
  );
}
