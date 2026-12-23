import type { Metadata } from "next";
import { Suspense } from "react";
import { BagBadge } from "@/components/storefront/bag-count";
import { HomeScreen } from "@/components/storefront/home-screen";
import { RouteLoading } from "@/components/storefront/route-loading";
import { getProfile } from "@/lib/auth";
import { getCartCount } from "@/lib/queries/commerce";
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
  const [content, count, profile] = await Promise.all([
    getHomeContent(),
    getCartCount(),
    getProfile(),
  ]);

  return (
    <HomeScreen
      content={content}
      bag={<BagBadge count={count} />}
      account={
        profile
          ? { name: profile.full_name || "Your account", email: profile.email, desk: profile.role === "admin" }
          : null
      }
    />
  );
}
