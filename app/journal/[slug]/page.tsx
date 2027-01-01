import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditorialArticle } from "@/components/storefront/editorial-article";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { deferPublicCacheToRequest } from "@/lib/cache/defer-public-read";
import { listPublishedProducts } from "@/lib/queries/catalog";
import { getPost, listRelatedPosts } from "@/lib/queries/content";
import { publicPageMetadata } from "@/lib/seo";

/** Pull quote from Stitch screen “The Beauty of Slowing Down” (article detail). */
const journalPullQuote = {
  text: "The nervous system does not measure time in minutes, but in depth of presence. To slow down is not to lose time, but to expand it.",
  attribution: "Vaidya Rameshwar Shastri, Snehana Lectures (Kottakkal, 2021)",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  await deferPublicCacheToRequest();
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
  await deferPublicCacheToRequest();
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) {
    notFound();
  }

  const [relatedProducts, archiveRows] = await Promise.all([
    listPublishedProducts(3),
    listRelatedPosts(slug, 3),
  ]);

  return (
    <StoreFrame>
      <EditorialArticle
        layout="journal"
        kicker={`${post.category} · ${post.read_minutes} min`}
        title={post.title}
        subtitle={post.excerpt}
        body={post.body}
        imageUrl={post.image_url}
        imageAlt={post.image_alt}
        category={post.category}
        pullQuote={journalPullQuote}
        relatedProducts={relatedProducts}
        archivePosts={archiveRows.map((row) => ({
          slug: row.slug,
          category: row.category,
          title: row.title,
          excerpt: row.excerpt,
          readMinutes: row.read_minutes,
          imageUrl: row.image_url,
          imageAlt: row.image_alt,
        }))}
      />
    </StoreFrame>
  );
}
