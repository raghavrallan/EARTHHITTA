import Link from "next/link";
import { AddButton } from "@/components/storefront/add-button";
import { CollectionFaq } from "@/components/storefront/collection-faq";
import { Icon } from "@/components/storefront/icon";
import { Photo } from "@/components/storefront/photo";
import type { CollectionPageCopy } from "@/lib/collection-pages";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import { formatMoney } from "@/lib/money";
import { productCardLinkLabel } from "@/lib/storefront-a11y";
import type { Product } from "@/lib/types";

interface CollectionViewProps {
  collection: {
    slug: string;
    name: string;
    eyebrow: string;
    headline: string | null;
    description: string;
    image: string;
    imageAlt: string;
  };
  copy: CollectionPageCopy;
  products: Product[];
  faqEntries: { question: string; answer: string }[];
}

export function CollectionView({ collection, copy, products, faqEntries }: CollectionViewProps) {
  return (
    <>
      <section className="bg-surface px-5 py-space-xl md:px-10 lg:px-16">
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div className="flex flex-col gap-5">
            <span className="font-body text-label uppercase text-secondary">{collection.eyebrow}</span>
            <h1 className="font-display text-display tracking-tight text-primary">{collection.name}</h1>
            <p className="max-w-xl font-display text-headline-md italic text-primary-container">
              {collection.headline?.trim() || copy.heroAccent}
            </p>
            <p className="max-w-xl font-body text-body-lg leading-relaxed text-on-surface-variant">
              {collection.description}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="#collection-formulations"
                className="inline-flex items-center justify-center rounded-[0.125rem] bg-primary-container px-8 py-3.5 font-body text-label uppercase tracking-wider text-on-primary shadow-md transition hover:bg-primary"
              >
                {copy.primaryCta}
              </a>
              <a
                href="#collection-values"
                className="group inline-flex items-center gap-2 px-4 py-3 font-body text-label uppercase tracking-wider text-tertiary-container hover:text-primary"
              >
                <span>{copy.secondaryCta}</span>
                <Icon
                  name="arrow_downward"
                  className="text-[16px] transition-transform duration-300 group-hover:translate-y-0.5"
                />
              </a>
            </div>
            {copy.stats.length > 0 ? (
              <div className="mt-4 grid gap-4 border-t border-primary/10 pt-6 sm:grid-cols-3">
                {copy.stats.map((stat) => (
                  <div key={stat.label}>
                    <p className="font-display text-headline-md text-primary">{stat.value}</p>
                    <p className="mt-1 font-body text-label-sm uppercase tracking-wider text-on-surface-variant">
                      {stat.label}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          <div className="relative">
            <div className="relative h-[420px] overflow-hidden rounded-2xl bg-surface-container shadow-lg sm:h-[520px]">
              <Photo src={collection.image} alt={collection.imageAlt} preload sizes={IMAGE_SIZES.mediaForty} />
            </div>
            <p className="mt-4 max-w-md font-body text-body text-on-surface-variant">{copy.imageCaption}</p>
          </div>
        </div>
      </section>

      <section id="collection-values" className="bg-surface-container px-5 py-space-xl md:px-10 lg:px-16">
        <div className="mx-auto flex max-w-7xl flex-col gap-10">
          <div className="max-w-3xl">
            <span className="font-body text-label uppercase text-secondary">{copy.valuesEyebrow}</span>
            <h2 className="mt-2 font-display text-headline-lg tracking-tight text-primary">{copy.valuesTitle}</h2>
            <p className="mt-3 font-body text-body-lg text-on-surface-variant">{copy.valuesIntro}</p>
          </div>
          <div
            className={`grid gap-6 ${copy.values.length === 4 ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}
          >
            {copy.values.map((card) => (
              <article
                key={card.title}
                className="flex h-full flex-col gap-4 rounded-xl bg-surface p-6 shadow-sm transition duration-300 hover:-translate-y-1"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary-container text-primary">
                  <Icon name={card.icon} className="text-[22px]" />
                </div>
                <h3 className="font-display text-headline-sm text-primary">{card.title}</h3>
                <p className="flex-1 font-body text-body text-on-surface-variant">{card.body}</p>
                <p className="font-body text-label-sm uppercase tracking-wider text-secondary">{card.meta}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="collection-formulations" className="bg-surface px-5 py-space-xl md:px-10 lg:px-16">
        <div className="mx-auto flex max-w-7xl flex-col gap-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <span className="font-body text-label uppercase text-secondary">{copy.gridEyebrow}</span>
              <h2 className="mt-1 font-display text-headline-lg tracking-tight text-primary">{copy.gridTitle}</h2>
              <p className="mt-2 max-w-2xl font-body text-body text-on-surface-variant">{copy.gridIntro}</p>
            </div>
            <p className="font-body text-label uppercase tracking-wider text-on-surface-variant">
              {products.length === 1 ? "1 formulation" : `${products.length} formulations`}
            </p>
          </div>
          {products.length === 0 ? (
            <p className="font-body text-body text-on-surface-variant">
              This collection has no published formulations.
            </p>
          ) : (
            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => (
                <article
                  key={product.id}
                  className="group flex flex-col overflow-hidden rounded-xl bg-surface-low shadow-sm transition duration-300 hover:shadow-xl"
                >
                  <Link
                    href={`/products/${product.slug}`}
                    aria-label={productCardLinkLabel(product.name)}
                    className="relative block h-80 overflow-hidden bg-surface-container"
                  >
                    <Photo
                      src={product.image}
                      alt={product.imageAlt}
                      className="object-cover transition duration-500 group-hover:scale-105"
                      sizes={IMAGE_SIZES.productGrid}
                    />
                    {product.badge ? (
                      <span className="absolute top-3 left-3 rounded bg-primary px-2.5 py-1 font-body text-label-sm text-on-primary">
                        {product.badge}
                      </span>
                    ) : null}
                  </Link>
                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <p className="font-body text-label-sm uppercase tracking-widest text-secondary">
                      {product.latin}
                    </p>
                    <h3 className="font-display text-headline-sm text-primary">
                      <Link
                        href={`/products/${product.slug}`}
                        aria-label={productCardLinkLabel(product.name)}
                        className="hover:text-tertiary-container"
                      >
                        {product.name}
                      </Link>
                    </h3>
                    <p className="line-clamp-2 font-body text-xs text-on-surface-variant">{product.summary}</p>
                    <div className="mt-auto flex items-center justify-between gap-3 pt-2">
                      <span className="font-body text-title font-bold text-primary">
                        {formatMoney(product.priceCents)}
                      </span>
                      <p className="font-body text-xs text-on-surface-variant">
                        {product.stock <= 0 ? "Out of stock" : `${product.stock} in this batch`}
                      </p>
                    </div>
                    <AddButton
                      productId={product.id}
                      productName={product.name}
                      stock={product.stock}
                      label="Add to bag"
                    />
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="bg-surface-low px-5 py-space-xl md:px-10 lg:px-16">
        <div className="mx-auto flex max-w-7xl flex-col gap-10">
          <div className="max-w-3xl">
            <span className="font-body text-label uppercase text-secondary">{copy.storyEyebrow}</span>
            <h2 className="mt-2 font-display text-headline-lg tracking-tight text-primary">{copy.storyTitle}</h2>
            <p className="mt-3 font-body text-body-lg text-on-surface-variant">{copy.storyIntro}</p>
          </div>
          {copy.flavors ? (
            <div className="grid gap-6 md:grid-cols-3">
              {copy.flavors.map((flavor) => (
                <article key={flavor.title} className="rounded-xl bg-surface p-6 shadow-sm">
                  <h3 className="font-display text-headline-sm text-primary">{flavor.title}</h3>
                  <p className="mt-3 font-body text-label-sm uppercase tracking-wider text-secondary">
                    Dominant Botanicals
                  </p>
                  <p className="mt-1 font-body text-body text-on-surface">{flavor.botanicals}</p>
                  <p className="mt-3 font-body text-label-sm uppercase tracking-wider text-secondary">
                    Sensory Character
                  </p>
                  <p className="mt-1 font-body text-body text-on-surface-variant">{flavor.character}</p>
                  <p className="mt-4 font-body text-label-sm uppercase tracking-wider text-tertiary-container">
                    {flavor.note}
                  </p>
                </article>
              ))}
            </div>
          ) : null}
          {copy.botanicals ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {copy.botanicals.map((item) => (
                <article key={item.name} className="flex flex-col gap-2 rounded-xl bg-surface p-5 shadow-sm">
                  <span className="font-body text-label-sm uppercase text-tertiary-container">{item.origin}</span>
                  <h3 className="font-display text-headline-sm text-primary">{item.name}</h3>
                  <p className="font-body text-label-sm italic text-on-surface-variant">{item.latin}</p>
                  <p className="font-body text-body text-on-surface-variant">{item.body}</p>
                </article>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      <section className="bg-surface-high px-5 py-space-xl md:px-10 lg:px-16">
        <div className="mx-auto flex max-w-7xl flex-col gap-10">
          <div className="mx-auto max-w-2xl text-center">
            <span className="font-body text-label uppercase text-secondary">{copy.ritualEyebrow}</span>
            <h2 className="mt-2 font-display text-headline-lg tracking-tight text-primary">{copy.ritualTitle}</h2>
            <p className="mt-3 font-body text-body text-on-surface-variant">{copy.ritualIntro}</p>
          </div>
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
            {copy.ritualSteps.map((step) => (
              <article
                key={step.number}
                className="flex flex-col justify-between gap-4 rounded-xl bg-surface p-6 shadow-sm transition duration-300 hover:-translate-y-1"
              >
                <div>
                  <span className="font-display text-headline-lg text-secondary-fixed-dim/60">{step.number}</span>
                  <div className="mt-2 flex items-center gap-2 text-secondary">
                    <Icon name={step.icon} className="text-[18px]" />
                    <h3 className="font-display text-headline-sm text-primary">{step.title}</h3>
                  </div>
                  <p className="mt-3 font-body text-body text-on-surface-variant">{step.body}</p>
                </div>
                <p className="font-body text-label-sm uppercase tracking-wider text-secondary">{step.meta}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-primary px-5 py-space-xl text-on-primary md:px-10 lg:px-16">
        <div className="pointer-events-none absolute -right-20 -bottom-20 h-96 w-96 text-on-primary opacity-5">
          <svg className="h-full w-full" fill="currentColor" viewBox="0 0 200 200" aria-hidden="true">
            <path d="M100 0 C120 50 150 80 200 100 C150 120 120 150 100 200 C80 150 50 120 0 100 C50 80 80 50 100 0 Z" />
          </svg>
        </div>
        <div className="relative z-10 mx-auto flex max-w-7xl flex-col gap-10">
          <div className="max-w-3xl">
            <span className="font-body text-label uppercase text-primary-fixed-dim">{copy.brandEyebrow}</span>
            <h2 className="mt-2 font-display text-headline-lg tracking-tight">{copy.brandTitle}</h2>
            {copy.brandIntro ? (
              <p className="mt-3 font-body text-body-lg text-primary-fixed-dim">{copy.brandIntro}</p>
            ) : null}
          </div>
          <div className="grid gap-8 md:grid-cols-3">
            {copy.brandPoints.map((point) => (
              <article key={point.title} className="flex flex-col gap-3">
                <Icon name={point.icon} className="text-[28px] text-primary-fixed" />
                <h3 className="font-display text-headline-sm">{point.title}</h3>
                <p className="font-body text-body text-primary-fixed-dim">{point.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <CollectionFaq eyebrow={copy.faqEyebrow} intro={copy.faqIntro} entries={faqEntries} />
    </>
  );
}
