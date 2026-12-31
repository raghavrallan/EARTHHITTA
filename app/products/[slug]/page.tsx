import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductDetail } from "@/components/storefront/product-detail";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { getProfile } from "@/lib/auth";
import { getProductBySlug, listCompanionProducts } from "@/lib/queries/catalog";
import { listWishlistProductIds } from "@/lib/queries/account";
import { getSeo } from "@/lib/queries/home";
import { getFormulationNotes } from "@/lib/queries/product-page";
import { mapListReviewRow } from "@/lib/reviews";
import { productJsonLd, publicPageMetadata, serializeJsonLd } from "@/lib/seo";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";
import { reviewAllowed } from "@/lib/validation";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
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

async function loadCanReview(userId: string, productId: string): Promise<boolean> {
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
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) {
    notFound();
  }

  const supabase = createPublicClient();
  const [reviewResponse, notes, companions, profile] = await Promise.all([
    supabase.rpc("list_reviews", {
      p_product: product.id,
      p_limit: 20,
    }),
    getFormulationNotes(`${product.name}\n${product.latin}\n${product.summary}\n${product.description}`),
    listCompanionProducts({
      id: product.id,
      ritual: product.ritual,
      collectionId: product.collectionId,
    }),
    getProfile(),
  ]);
  if (reviewResponse.error) {
    throw new Error(reviewResponse.error.message);
  }
  type ListReviewRow = {
    id: string;
    reviewer?: string | null;
    rating: number;
    location?: string | null;
    body: string;
    verified_buyer?: boolean | null;
  };
  const reviews = ((reviewResponse.data ?? []) as ListReviewRow[]).map((row) => mapListReviewRow(row));

  const [savedIds, canReview] = await Promise.all([
    listWishlistProductIds(profile?.id),
    profile ? loadCanReview(profile.id, product.id) : Promise.resolve(false),
  ]);

  const jsonLd = productJsonLd(product);

  return (
    <StoreFrame>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <ProductDetail
        product={product}
        reviews={reviews}
        companions={companions}
        notes={notes}
        canReview={canReview}
        signedIn={Boolean(profile)}
        wishlistSaved={savedIds.has(product.id)}
      />
    </StoreFrame>
  );
}
