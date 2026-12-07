import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditorialArticle } from "@/components/storefront/editorial-article";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { getEditorial } from "@/lib/queries/content";

const allowed = new Set(["shipping", "privacy", "terms", "faq"]);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = allowed.has(slug) ? await getEditorial(slug) : null;
  return { title: page ? `${page.title} — EARTHHITTA` : "Page", description: page?.subtitle };
}

export default function PolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Policy params={params} />
    </Suspense>
  );
}

async function Policy({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!allowed.has(slug)) {
    notFound();
  }
  const page = await getEditorial(slug);
  if (!page) {
    notFound();
  }
  return (
    <StoreFrame>
      <EditorialArticle kicker={page.kicker} title={page.title} subtitle={page.subtitle} body={page.body} />
    </StoreFrame>
  );
}
