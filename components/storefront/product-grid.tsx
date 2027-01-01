"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addToCart } from "@/app/actions";
import { Icon } from "@/components/storefront/icon";
import { Photo } from "@/components/storefront/photo";
import { formulationsForRitual } from "@/lib/catalog";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import { formatMoney } from "@/lib/money";
import { addToBagLabel, productCardLinkLabel } from "@/lib/storefront-a11y";
import type { HomeContent, Product, Ritual } from "@/lib/types";

type Filter = "all" | Ritual;

const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "All Formulations" },
  { id: "skincare", label: "Skincare" },
  { id: "teas", label: "Teas" },
];

const badgeClass: Record<Product["badgeTone"], string> = {
  primary: "bg-primary text-on-primary",
  secondary: "bg-secondary text-on-secondary",
  tertiary: "bg-tertiary-container text-on-tertiary-container",
};

interface ProductGridProps {
  dispensary: HomeContent["dispensary"];
}

export function ProductGrid({ dispensary }: ProductGridProps) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const visible = formulationsForRitual(dispensary.products, filter);

  function add(productId: string) {
    setError(null);
    setPendingId(productId);
    startTransition(async () => {
      const result = await addToCart(productId);
      setPendingId(null);
      if (!result.ok) {
        if (result.code === "auth") {
          router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        setError(result.error);
        return;
      }
      setAddedId(productId);
      router.refresh();
    });
  }

  return (
    <section id="featured-products" className="bg-surface px-5 py-space-xl md:px-10 lg:px-16">
      <div className="mx-auto flex max-w-7xl flex-col gap-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="font-body text-label uppercase text-secondary">{dispensary.eyebrow}</span>
            <h2 className="mt-1 font-display text-headline-lg tracking-tight text-primary">
              {dispensary.title}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter formulations">
            {filters.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(item.id)}
                  className={`rounded-full px-4 py-2 font-body text-label-sm uppercase tracking-wider transition-colors ${
                    active
                      ? "bg-primary text-on-primary shadow-sm"
                      : "bg-surface-container text-on-surface-variant hover:text-primary"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
        {error ? (
          <p role="alert" className="font-body text-body text-tertiary">
            {error}
          </p>
        ) : null}
        {visible.length === 0 ? (
          <p className="font-body text-body text-on-surface-variant">No formulations are published in this filter.</p>
        ) : null}
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((product) => {
            const pending = pendingId === product.id;
            const added = addedId === product.id;
            const soldOut = product.stock < 1;
            return (
              <article
                key={product.id}
                className="group flex flex-col overflow-hidden rounded-xl bg-surface-low shadow-sm transition duration-300 hover:shadow-xl"
              >
                <div className="relative h-80 overflow-hidden bg-surface-container">
                  <Photo
                    src={product.image}
                    alt={product.imageAlt}
                    className="object-cover transition duration-500 group-hover:scale-105"
                    sizes={IMAGE_SIZES.productGrid}
                  />
                  <span
                    className={`absolute top-3 left-3 rounded px-2.5 py-1 font-body text-label-sm ${badgeClass[product.badgeTone]}`}
                  >
                    {product.badge}
                  </span>
                  <button
                    type="button"
                    title="Add to bag"
                    aria-label={addToBagLabel(product.name)}
                    disabled={pending || soldOut}
                    onClick={() => add(product.id)}
                    className="icon-only absolute right-3 bottom-3 flex h-10 w-10 items-center justify-center rounded-full bg-surface/90 text-primary shadow-md transition-colors hover:bg-primary hover:text-on-primary disabled:opacity-60"
                  >
                    <Icon name={added ? "check" : "add"} className="text-[20px]" />
                  </button>
                </div>
                <div className="flex flex-1 flex-col justify-between gap-2 p-4">
                  <div>
                    <div className="flex items-center justify-between font-body text-label-sm uppercase tracking-widest text-secondary">
                      <span>{product.latin}</span>
                      <span className="flex items-center gap-1 text-primary">
                        {product.reviewCount === 0 ? (
                          "No reviews yet"
                        ) : (
                          <>
                            <Icon name="star" filled className="text-[14px]" />
                            {product.rating?.toFixed(1)} ({product.reviewCount})
                          </>
                        )}
                      </span>
                    </div>
                    <h3 className="mt-1 font-display text-headline-sm text-primary">
                      <Link
                        href={`/products/${product.slug}`}
                        aria-label={productCardLinkLabel(product.name)}
                        className="hover:text-tertiary-container"
                      >
                        {product.name}
                      </Link>
                    </h3>
                    <p className="mt-1 line-clamp-2 font-body text-xs text-on-surface-variant">
                      {product.summary}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <span className="font-body text-title font-bold text-primary">
                      {formatMoney(product.priceCents)}
                    </span>
                    <button
                      type="button"
                      aria-label={addToBagLabel(product.name)}
                      disabled={pending || soldOut}
                      onClick={() => add(product.id)}
                      className="rounded-[0.125rem] bg-primary-container px-4 py-2 font-body text-label-sm uppercase tracking-wider text-on-primary shadow-sm transition-colors hover:bg-primary disabled:opacity-60"
                    >
                      {soldOut ? "Sold through" : pending ? "Adding" : added ? "Added" : "Add to Bag"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
