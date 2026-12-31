import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductDetail } from "@/components/storefront/product-detail";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { getOwnProfileFromSession, getSessionUserId } from "@/lib/auth";
import { deferPublicCacheToRequest } from "@/lib/cache/defer-public-read";
import { getProductBySlug, listCompanionProducts, listProductReviews } from "@/lib/queries/catalog";
import { listWishlistProductIdsFromSession } from "@/lib/queries/account";
import { getSeo } from "@/lib/queries/home";
import { withLiveProductStock, withLiveStock } from "@/lib/queries/live-stock";
import { getFormulationNotes } from "@/lib/queries/product-page";
import { mapListReviewRow } from "@/lib/reviews";
import { productJsonLd, publicPageMetadata, serializeJsonLd } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";
import { reviewAllowed } from "@/lib/validation";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  await deferPublicCacheToRequest();
  const { slug } = await params;
  const path = `/products/${slug}`;
  const [product, seo] = await Promise.all([getProductBySlug(slug), getSeo(path)]);
  return publicPageMetadata({
    path,
    title: seo?.title ?? (product ? `${product.name} — EARTHHITTA` : "Formulation"),
    description: seo?.description ?? product?.summary,
    image: product?.image,
  });
}

export default function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Product params={params} />
    </Suspense>
  );
}

/** Review eligibility via session id + RLS — no auth.getUser(). False when signed out. */
async function loadCanReviewFromSession(productId: string): Promise<boolean> {
  const userId = await getSessionUserId();
  if (!userId) {
    return false;
  }
  const session = await createClient();
  const [ordersResult, mineResult] = await Promise.all([
    session
      .from("orders")
      .select("status, payment_status, order_items(product_id)")
      .eq("user_id", userId)
      .eq("payment_status", "paid")
      .neq("status", "cancelled"),
    session
      .from("product_reviews")
      .select("id")
      .eq("product_id", productId)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  const bought = (ordersResult.data ?? []).some((order) =>
    (order.order_items as { product_id: string }[]).some((item) => item.product_id === productId),
  );
  return reviewAllowed(bought, Boolean(mineResult.data));
}

async function Product({ params }: { params: Promise<{ slug: string }> }) {
  await deferPublicCacheToRequest();
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) {
    notFound();
  }

  const [reviewRows, notes, companionsCached] = await Promise.all([
    listProductReviews(product.id, 20),
    getFormulationNotes(
      `${product.name}\n${product.latin}\n${product.summary}\n${product.description}`,
    ),
    listCompanionProducts({
      id: product.id,
      ritual: product.ritual,
      collectionId: product.collectionId,
    }),
  ]);

  type ListReviewRow = {
    id: string;
    reviewer?: string | null;
    rating: number;
    location?: string | null;
    body: string;
    verified_buyer?: boolean | null;
  };
  const reviews = (reviewRows as ListReviewRow[]).map((row) => mapListReviewRow(row));
  // Live shelf units for PDP + companions (uncached). Cached product.stock is a placeholder.
  const [liveProduct, companions] = await Promise.all([
    withLiveProductStock(product),
    withLiveStock(companionsCached),
  ]);
  const jsonLd = productJsonLd(liveProduct);

  return (
    <StoreFrame>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <Suspense fallback={null}>
        <ProductSessionDetail
          product={liveProduct}
          reviews={reviews}
          companions={companions}
          notes={notes}
        />
      </Suspense>
    </StoreFrame>
  );
}

async function ProductSessionDetail({
  product,
  reviews,
  companions,
  notes,
}: {
  product: NonNullable<Awaited<ReturnType<typeof getProductBySlug>>> & { stock: number };
  reviews: ReturnType<typeof mapListReviewRow>[];
  companions: Awaited<ReturnType<typeof listCompanionProducts>>;
  notes: Awaited<ReturnType<typeof getFormulationNotes>>;
}) {
  // Session RLS only — SessionChrome owns the single render getAuthUser().
  const [profile, savedIds] = await Promise.all([
    getOwnProfileFromSession(),
    listWishlistProductIdsFromSession(),
  ]);
  const canReview = profile ? await loadCanReviewFromSession(product.id) : false;
  return (
    <ProductDetail
      product={product}
      reviews={reviews}
      companions={companions}
      notes={notes}
      canReview={canReview}
      signedIn={Boolean(profile)}
      wishlistSaved={savedIds.has(product.id)}
    />
  );
}
