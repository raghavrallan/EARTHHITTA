import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditorialArticle } from "@/components/storefront/editorial-article";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { getEditorial } from "@/lib/queries/content";
import { getSeo } from "@/lib/queries/home";
import { publicPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeo("/story");
  return publicPageMetadata({
    path: "/story",
    title: seo?.title ?? "Our story",
    description: seo?.description,
  });
}

export default function StoryPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Story />
    </Suspense>
  );
}

async function Story() {
  const page = await getEditorial("story");
  if (!page) {
    notFound();
  }
  return (
    <StoreFrame>
      <EditorialArticle
        kicker={page.kicker}
        title={page.title}
        subtitle={page.subtitle}
        body={page.body}
        imageUrl={page.image_url}
        imageAlt={page.image_alt}
      />
    </StoreFrame>
  );
}
