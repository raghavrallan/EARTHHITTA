import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Photo } from "@/components/storefront/photo";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { PageIntro } from "@/components/ui/forms";
import { listPosts } from "@/lib/queries/content";
import { getSeo } from "@/lib/queries/home";
import { publicPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeo("/journal");
  return publicPageMetadata({
    path: "/journal",
    title: seo?.title ?? "Journal",
    description: seo?.description,
  });
}

export default function JournalPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <JournalIndex />
    </Suspense>
  );
}

async function JournalIndex() {
  const posts = await listPosts();

  return (
    <StoreFrame>
      <PageIntro eyebrow="Botanical Journal" title="Readings on rhythmic living" />
      <section className="mx-auto grid max-w-7xl gap-8 px-5 pb-16 md:grid-cols-3 md:px-10 lg:px-16">
        {posts.length === 0 ? (
          <p className="font-body text-body text-on-surface-variant">No essays are published.</p>
        ) : null}
        {posts.map((post) => (
          <Link key={post.slug} href={`/journal/${post.slug}`} className="group flex flex-col gap-3">
            <div className="relative h-64 overflow-hidden rounded-xl bg-surface-container">
              <Photo src={post.image_url} alt={post.image_alt} sizes="33vw" />
            </div>
            <p className="font-body text-label-sm uppercase text-tertiary-container">{post.category}</p>
            <h2 className="font-display text-headline-sm text-primary group-hover:text-tertiary-container">{post.title}</h2>
            <p className="font-body text-body text-on-surface-variant">{post.excerpt}</p>
          </Link>
        ))}
      </section>
    </StoreFrame>
  );
}
