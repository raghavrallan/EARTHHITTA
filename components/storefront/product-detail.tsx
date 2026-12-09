import Link from "next/link";
import { AddButton } from "@/components/storefront/add-button";
import { Icon } from "@/components/storefront/icon";
import { Photo } from "@/components/storefront/photo";
import { ReviewForm } from "@/components/storefront/review-form";
import { formatMoney } from "@/lib/money";
import type { FormulationNotes } from "@/lib/queries/product-page";
import type { Product } from "@/lib/types";

export interface ProductReview {
  id: string;
  reviewer: string;
  rating: number;
  location: string;
  body: string;
}

interface Formulation extends Product {
  description: string;
  collectionSlug: string;
  collectionName: string;
}

interface ProductDetailProps {
  product: Formulation;
  reviews: ProductReview[];
  companions: Product[];
  notes: FormulationNotes;
  canReview: boolean;
  signedIn: boolean;
}

const band = "px-5 md:px-10 lg:px-16";
const wrap = "mx-auto w-full max-w-7xl";

const badgeClass: Record<Product["badgeTone"], string> = {
  primary: "bg-primary text-on-primary",
  secondary: "bg-secondary text-on-secondary",
  tertiary: "bg-tertiary-container text-on-tertiary-container",
};

function instructions(summary: string, description: string): string | null {
  const lead = summary.trim();
  const full = description.trim();
  if (!full || full === lead) {
    return null;
  }
  if (lead && full.startsWith(lead)) {
    const rest = full.slice(lead.length).trim();
    return rest.length > 0 ? rest : null;
  }
  return full;
}

function Stars({ rating }: { rating: number }) {
  const filled = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span className="inline-flex text-tertiary-container" aria-hidden="true">
      {Array.from({ length: 5 }, (_, index) => (
        <Icon key={index} name="star" filled={index < filled} className="text-[18px]" />
      ))}
    </span>
  );
}

function ratingLine(product: Formulation): string {
  if (product.reviewCount === 0 || product.rating == null) {
    return "No reviews yet.";
  }
  const noun = product.reviewCount === 1 ? "review" : "reviews";
  return `${product.rating.toFixed(1)} from ${product.reviewCount} ${noun}.`;
}

export function ProductDetail({
  product,
  reviews,
  companions,
  notes,
  canReview,
  signedIn,
}: ProductDetailProps) {
  const howTo = instructions(product.summary, product.description);
  const quote = notes.quote;
  const botanicalCols =
    notes.botanicals.length >= 4
      ? "sm:grid-cols-2 lg:grid-cols-4"
      : notes.botanicals.length === 3
        ? "sm:grid-cols-2 lg:grid-cols-3"
        : notes.botanicals.length === 2
          ? "sm:grid-cols-2"
          : "";

  return (
    <div className="flex flex-col">
      <section className={`bg-surface-low ${band} py-4 max-md:pt-16`}>
        <div className={`${wrap} flex flex-col gap-3 md:flex-row md:items-center md:justify-between`}>
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 font-body text-label-sm uppercase text-on-surface-variant">
            <Link href="/" className="hover:text-primary">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/shop" className="hover:text-primary">
              Shop
            </Link>
            <span aria-hidden="true">/</span>
            <Link href={`/shop/${product.collectionSlug}`} className="hover:text-primary">
              {product.collectionName}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-primary">{product.name}</span>
          </nav>
          <p className="flex flex-wrap items-center gap-2 font-body text-label-sm text-on-surface">
            {product.badge ? <span className="rounded-full bg-surface-container px-3 py-1">{product.badge}</span> : null}
            <span className="text-on-surface-variant">{product.stock} left in this batch.</span>
          </p>
        </div>
      </section>

      <section className={`${band} py-6 lg:py-8`}>
        <div className={`${wrap} grid items-start gap-8 lg:grid-cols-12 lg:gap-10`}>
          <div className="flex flex-col gap-4 lg:col-span-7">
            <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-surface-container shadow-sm">
              <Photo src={product.image} alt={product.imageAlt} priority sizes="(min-width: 1024px) 58vw, 100vw" />
              {product.badge ? (
                <span
                  className={`absolute top-5 left-5 rounded-full px-3 py-1 font-body text-label-sm uppercase ${badgeClass[product.badgeTone]}`}
                >
                  {product.badge}
                </span>
              ) : null}
            </div>
            <div className="flex flex-col gap-3 rounded-xl bg-surface-high p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-body text-label uppercase text-primary">{product.latin}</p>
                <p className="mt-1 font-body text-body text-on-surface-variant">{product.collectionName}</p>
              </div>
              <Link href="/ingredients" className="font-body text-label uppercase text-tertiary hover:underline">
                Ingredients
              </Link>
            </div>
          </div>

          <div className="flex flex-col gap-5 lg:sticky lg:top-28 lg:col-span-5">
            <div className="flex flex-col gap-2">
              <p className="font-body text-label uppercase text-tertiary">{product.latin}</p>
              <h1 className="font-display text-headline-lg tracking-tight text-primary">{product.name}</h1>
              <p className="font-body text-body-lg text-on-surface-variant">{product.summary}</p>
            </div>

            <p className="flex flex-wrap items-center gap-2 font-body text-body text-on-surface">
              {product.reviewCount > 0 && product.rating != null ? <Stars rating={product.rating} /> : null}
              <a href="#reviews" className="underline decoration-outline-variant underline-offset-4 hover:text-primary">
                {ratingLine(product)}
              </a>
            </p>

            <div className="rounded-xl bg-surface-container p-5">
              <p className="font-display text-headline-lg tabular-nums text-primary">{formatMoney(product.priceCents)}</p>
              <p className="mt-1 font-body text-body text-on-surface-variant">{product.latin}</p>
            </div>

            <AddButton productId={product.id} stock={product.stock} showQuantity />

            {howTo ? (
              <div className="rounded-xl bg-surface-container p-5">
                <h2 className="font-body text-label uppercase text-primary">How to use it</h2>
                <p className="mt-2 font-body text-body leading-relaxed text-on-surface">{howTo}</p>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {notes.craft || quote ? (
        <section className={`bg-surface-low ${band} py-10 lg:py-12`}>
          <div className={`${wrap} flex flex-col gap-8`}>
            <div className="grid items-start gap-8 lg:grid-cols-12">
              <div className={quote ? "lg:col-span-7" : "lg:col-span-12"}>
                {notes.craft?.eyebrow ? (
                  <p className="font-body text-label uppercase text-tertiary">{notes.craft.eyebrow}</p>
                ) : null}
                <h2 className="mt-1 font-display text-headline-lg tracking-tight text-primary">
                  {notes.craft?.title ?? "From the workshop"}
                </h2>
                {notes.craft?.intro ? (
                  <p className="mt-2 font-body text-body-lg text-on-surface-variant">{notes.craft.intro}</p>
                ) : null}
              </div>
              {quote ? (
                <blockquote className="rounded-xl bg-surface p-6 shadow-sm lg:col-span-5">
                  <p className="font-display text-headline-sm leading-relaxed text-primary">{quote.text}</p>
                  <footer className="mt-4">
                    <p className="font-body text-label text-primary">{quote.name}</p>
                    {quote.role ? <p className="font-body text-label-sm text-on-surface-variant">{quote.role}</p> : null}
                  </footer>
                </blockquote>
              ) : null}
            </div>
            {notes.craft ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {notes.craft.steps.map((step) => (
                <article key={step.number} className="flex flex-col justify-between gap-4 rounded-xl bg-surface p-5 shadow-sm">
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-body text-label-sm uppercase text-tertiary">{step.number}</span>
                      <Icon name={step.icon} className="text-[18px] text-secondary" />
                    </div>
                    <h3 className="mt-3 font-display text-headline-sm text-primary">{step.title}</h3>
                    <p className="mt-2 font-body text-body text-on-surface-variant">{step.body}</p>
                  </div>
                  <p className="font-body text-label-sm uppercase text-secondary">{step.label}</p>
                </article>
              ))}
            </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {notes.botanicals.length > 0 ? (
        <section className={`${band} py-10 lg:py-12`}>
          <div className={`${wrap} flex flex-col gap-6`}>
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div className="max-w-2xl">
                <p className="font-body text-label uppercase text-tertiary">Botanicals</p>
                <h2 className="mt-1 font-display text-headline-lg tracking-tight text-primary">Named in this formulation</h2>
              </div>
              <Link href="/ingredients" className="font-body text-label uppercase text-primary hover:underline">
                All botanicals
              </Link>
            </div>
            <div className={`grid gap-4 ${botanicalCols}`}>
              {notes.botanicals.map((item) => (
                <article
                  key={item.name}
                  className={`gap-4 rounded-xl bg-surface-low p-5 ${
                    notes.botanicals.length === 1 ? "flex max-w-3xl items-start" : "flex flex-col"
                  }`}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary-container text-primary">
                    <Icon name={item.icon} className="text-[18px]" />
                  </div>
                  <div>
                    <p className="font-body text-label-sm uppercase text-tertiary">{item.origin}</p>
                    <h3 className="mt-1 font-display text-headline-sm text-primary">{item.name}</h3>
                    <p className="font-body text-label-sm text-on-surface-variant">{item.latin}</p>
                  </div>
                  <p className="font-body text-body text-on-surface-variant">{item.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {companions.length > 0 ? (
        <section className={`bg-surface-container ${band} py-10 lg:py-12`}>
          <div className={`${wrap} flex flex-col gap-6`}>
            <div>
              <p className="font-body text-label uppercase text-tertiary">The apothecary</p>
              <h2 className="mt-1 font-display text-headline-lg tracking-tight text-primary">Other formulations</h2>
            </div>
            <div
              className={`grid gap-6 ${
                companions.length >= 3 ? "sm:grid-cols-2 lg:grid-cols-3" : companions.length === 2 ? "sm:grid-cols-2" : "max-w-md"
              }`}
            >
              {companions.map((item) => (
                <article key={item.id} className="flex flex-col overflow-hidden rounded-xl bg-surface shadow-sm">
                  <Link href={`/products/${item.slug}`} className="relative block h-64 overflow-hidden bg-surface-high">
                    <Photo src={item.image} alt={item.imageAlt} sizes="(min-width: 1024px) 30vw, 100vw" />
                    {item.badge ? (
                      <span className={`absolute top-3 left-3 rounded px-2.5 py-1 font-body text-label-sm ${badgeClass[item.badgeTone]}`}>
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                  <div className="flex flex-1 flex-col gap-3 p-5">
                    <div>
                      <p className="font-body text-label-sm uppercase text-secondary">{item.latin}</p>
                      <h3 className="mt-1 font-display text-headline-sm text-primary">
                        <Link href={`/products/${item.slug}`} className="hover:text-tertiary">
                          {item.name}
                        </Link>
                      </h3>
                      <p className="mt-2 font-body text-body text-on-surface-variant">{item.summary}</p>
                    </div>
                    <p className="font-body text-title tabular-nums text-primary">{formatMoney(item.priceCents)}</p>
                    <AddButton productId={item.id} stock={item.stock} />
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section id="reviews" style={{ scrollMarginTop: "12rem" }} className={`bg-surface-low ${band} py-10 lg:py-14`}>
        <div className={`${wrap} flex flex-col gap-6`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-headline-lg text-primary">Reviews</h2>
            <p className="flex flex-wrap items-center gap-2 font-body text-body text-on-surface">
              {product.reviewCount > 0 && product.rating != null ? <Stars rating={product.rating} /> : null}
              <span className="tabular-nums">{ratingLine(product)}</span>
            </p>
          </div>

          {reviews.length === 0 ? (
            <p className="font-body text-body text-on-surface-variant">No one has reviewed this formulation yet.</p>
          ) : (
            <ul className={`grid gap-4 ${reviews.length >= 3 ? "md:grid-cols-3" : reviews.length === 2 ? "md:grid-cols-2" : ""}`}>
              {reviews.map((review) => (
                <li key={review.id} className="flex flex-col gap-3 rounded-xl bg-surface p-5 shadow-sm">
                  <p className="flex flex-wrap items-center justify-between gap-2">
                    <Stars rating={review.rating} />
                    <span className="font-body text-label-sm text-secondary">{review.rating} / 5</span>
                  </p>
                  <p className="font-body text-body leading-relaxed text-on-surface">{review.body}</p>
                  <p className="mt-auto font-body text-label text-primary">
                    {review.reviewer || "Ritualist"}
                    {review.location ? <span className="font-normal text-on-surface-variant"> · {review.location}</span> : null}
                  </p>
                </li>
              ))}
            </ul>
          )}

          {canReview ? <ReviewForm productId={product.id} /> : null}
          {signedIn && !canReview ? (
            <p className="font-body text-body text-on-surface-variant">
              A review opens after you order this formulation, and only once.
            </p>
          ) : null}
          {!signedIn ? (
            <p className="font-body text-body text-on-surface-variant">
              <Link href={`/login?next=/products/${product.slug}`} className="text-primary">
                Sign in
              </Link>{" "}
              to review a formulation you have ordered.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
