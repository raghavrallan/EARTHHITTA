import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AddButton } from "@/components/storefront/add-button";
import { Photo } from "@/components/storefront/photo";
import { ReviewForm } from "@/components/storefront/review-form";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { getProfile } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { getProductBySlug } from "@/lib/queries/catalog";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  return {
    title: product ? `${product.name} — EARTHHITTA` : "Formulation",
    description: product?.summary,
  };
}

export default function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Product params={params} />
    </Suspense>
  );
}

async function Product({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) {
    notFound();
  }

  const supabase = createPublicClient();
  const { data: reviews, error } = await supabase.rpc("list_reviews", {
    p_product: product.id,
    p_limit: 20,
  });
  if (error) {
    throw new Error(error.message);
  }

  const profile = await getProfile();
  let canReview = false;
  if (profile) {
    const session = await createClient();
    const { data: orders } = await session
      .from("orders")
      .select("status, order_items(product_id)")
      .neq("status", "cancelled");
    const bought = (orders ?? []).some((order) =>
      (order.order_items as { product_id: string }[]).some((item) => item.product_id === product.id),
    );
    const { data: mine } = await session
      .from("product_reviews")
      .select("id")
      .eq("product_id", product.id)
      .maybeSingle();
    canReview = bought && !mine;
  }

  return (
    <StoreFrame>
      <article className="mx-auto grid max-w-7xl gap-10 px-5 py-8 md:px-10 lg:grid-cols-2 lg:px-16">
        <div className="relative h-[520px] overflow-hidden rounded-2xl bg-surface-container">
          <Photo src={product.image} alt={product.imageAlt} priority sizes="50vw" />
        </div>
        <div className="flex flex-col gap-4">
          <p className="font-body text-label uppercase text-secondary">
            <Link href={`/shop/${product.collectionSlug}`}>{product.collectionName}</Link>
          </p>
          <h1 className="font-display text-headline-lg text-primary">{product.name}</h1>
          <p className="font-body text-label-sm uppercase tracking-widest text-secondary">{product.latin}</p>
          <p className="font-body text-title text-primary">{formatMoney(product.priceCents)}</p>
          <p className="font-body text-body leading-relaxed text-on-surface-variant">{product.description}</p>
          <p className="font-body text-body text-on-surface">
            {product.reviewCount === 0
              ? "No reviews yet."
              : `${product.rating?.toFixed(1)} from ${product.reviewCount} review${product.reviewCount === 1 ? "" : "s"}.`}
          </p>
          <p className="font-body text-body text-on-surface">{product.stock} left in this batch.</p>
          <AddButton productId={product.id} stock={product.stock} showQuantity />
        </div>
      </article>
      <section className="mx-auto flex max-w-7xl flex-col gap-6 px-5 pb-16 md:px-10 lg:px-16">
        <h2 className="font-display text-headline-sm text-primary">Reviews</h2>
        {(reviews ?? []).length === 0 ? (
          <p className="font-body text-body text-on-surface-variant">No one has reviewed this formulation yet.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {reviews?.map((review: {
              id: string;
              reviewer: string;
              rating: number;
              location: string;
              body: string;
            }) => (
              <li key={review.id} className="rounded-2xl bg-surface-low p-5">
                <p className="font-body text-label text-primary">
                  {review.reviewer || "Ritualist"} · {review.rating} / 5
                  {review.location ? ` · ${review.location}` : ""}
                </p>
                <p className="mt-2 font-body text-body text-on-surface">{review.body}</p>
              </li>
            ))}
          </ul>
        )}
        {canReview ? <ReviewForm productId={product.id} /> : null}
        {profile && !canReview ? (
          <p className="font-body text-body text-on-surface-variant">
            A review opens after you order this formulation, and only once.
          </p>
        ) : null}
        {!profile ? (
          <p className="font-body text-body text-on-surface-variant">
            <Link href={`/login?next=/products/${product.slug}`} className="text-primary">
              Sign in
            </Link>{" "}
            to review a formulation you have ordered.
          </p>
        ) : null}
      </section>
    </StoreFrame>
  );
}
