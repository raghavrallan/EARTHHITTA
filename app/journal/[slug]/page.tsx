import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditorialArticle } from "@/components/storefront/editorial-article";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { getPost } from "@/lib/queries/content";
import { publicPageMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);
  return publicPageMetadata({
    path: `/journal/${slug}`,
    title: post ? `${post.title} — EARTHHITTA` : "Essay",
    description: post?.excerpt,
    image: post?.image_url,
    type: "article",
  });
}

export default function JournalArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Article params={params} />
    </Suspense>
  );
}

async function Article({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) {
    notFound();
  }

  return (
    <StoreFrame>
      <EditorialArticle
        kicker={`${post.category} · ${post.read_minutes} min`}
        title={post.title}
        subtitle={post.excerpt}
        body={post.body}
        imageUrl={post.image_url}
        imageAlt={post.image_alt}
      />
    </StoreFrame>
  );
}
