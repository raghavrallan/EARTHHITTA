import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AddButton } from "@/components/storefront/add-button";
import { CollectionView } from "@/components/storefront/collection-view";
import { Photo } from "@/components/storefront/photo";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { PageIntro } from "@/components/ui/forms";
import { collectionPageCopy, faqEntriesFromBody } from "@/lib/collection-pages";
import { formatMoney } from "@/lib/money";
import { deferPublicCacheToRequest } from "@/lib/cache/defer-public-read";
import { listCatalog } from "@/lib/queries/catalog";
import { getEditorial } from "@/lib/queries/content";
import { getSeo } from "@/lib/queries/home";
import { withLiveStock } from "@/lib/queries/live-stock";
import { publicPageMetadata } from "@/lib/seo";
import { productCardLinkLabel } from "@/lib/storefront-a11y";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  await deferPublicCacheToRequest();
  const { slug } = await params;
  const path = `/shop/${slug}`;
  const [catalog, seo] = await Promise.all([listCatalog({ collectionSlug: slug }), getSeo(path)]);
  return publicPageMetadata({
    path,
    title:
      seo?.title ??
      (catalog.collection ? `${catalog.collection.name} — EARTHHITTA` : "Collection"),
    description: seo?.description ?? catalog.collection?.description,
  });
}

export default function CollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Collection params={params} />
    </Suspense>
  );
}

async function Collection({ params }: { params: Promise<{ slug: string }> }) {
  await deferPublicCacheToRequest();
  const { slug } = await params;
  const [catalog, faqPage] = await Promise.all([
    listCatalog({ collectionSlug: slug }),
    getEditorial("faq"),
  ]);
  if (!catalog.collection) {
    notFound();
  }

  const products = await withLiveStock(catalog.products);
  const copy = collectionPageCopy(slug);
  if (copy) {
    return (
      <StoreFrame>
        <CollectionView
          collection={catalog.collection}
          copy={copy}
          products={products}
          faqEntries={faqEntriesFromBody(faqPage?.body ?? "")}
        />
      </StoreFrame>
    );
  }

  return (
    <StoreFrame>
      <PageIntro
        eyebrow={catalog.collection.eyebrow}
        title={catalog.collection.name}
        lede={catalog.collection.description}
      />
      <section className="mx-auto grid max-w-7xl gap-8 px-5 pb-16 sm:grid-cols-2 lg:grid-cols-3 md:px-10 lg:px-16">
        {products.length === 0 ? (
          <p className="font-body text-body text-on-surface-variant">
            This collection has no published formulations.
          </p>
        ) : null}
        {products.map((product) => (
          <article key={product.id} className="flex flex-col overflow-hidden rounded-xl bg-surface-low shadow-sm">
            <Link
              href={`/products/${product.slug}`}
              aria-label={productCardLinkLabel(product.name)}
              className="relative block h-72 bg-surface-container"
            >
              <Photo src={product.image} alt={product.imageAlt} sizes={IMAGE_SIZES.productGrid} />
            </Link>
            <div className="flex flex-1 flex-col gap-3 p-4">
              <h2 className="font-display text-headline-sm text-primary">
                <Link href={`/products/${product.slug}`} aria-label={productCardLinkLabel(product.name)}>
                  {product.name}
                </Link>
              </h2>
              <p className="font-body text-body text-primary">{formatMoney(product.priceCents)}</p>
              <p className="font-body text-xs text-on-surface-variant">
                {product.stock} in this batch
              </p>
              <AddButton productId={product.id} productName={product.name} stock={product.stock} />
            </div>
          </article>
        ))}
      </section>
    </StoreFrame>
  );
}
