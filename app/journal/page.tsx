import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/storefront/icon";
import { NewsletterForm } from "@/components/storefront/newsletter-form";
import { Photo } from "@/components/storefront/photo";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { journalCategoryFromSearchParams } from "@/lib/journal";
import { listPosts } from "@/lib/queries/content";
import { getSeo } from "@/lib/queries/home";

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeo("/journal");
  return { title: seo?.title ?? "Journal", description: seo?.description };
}

export default function JournalPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <JournalIndex searchParams={searchParams} />
    </Suspense>
  );
}

function journalHref(category?: string) {
  if (!category || category === "all") {
    return "/journal";
  }
  return `/journal?category=${encodeURIComponent(category)}`;
}

async function JournalIndex({
  searchParams,
}: {
  searchParams: Promise<{ category?: string | string[] }>;
}) {
  const params = await searchParams;
  const posts = await listPosts();
  const categories = [...new Set(posts.map((post) => post.category).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
  const selectedCategory = journalCategoryFromSearchParams(params.category, categories);
  const filtered =
    selectedCategory === "all"
      ? posts
      : posts.filter((post) => post.category === selectedCategory);
  const [featured, ...rest] = filtered;

  return (
    <StoreFrame>
      <section className="mx-auto max-w-7xl px-5 pt-6 pb-12 md:px-10 lg:px-16">
        <div className="flex items-center gap-3">
          <p className="font-body text-label uppercase tracking-[0.2em] text-tertiary">
            The Earthhitta Journal
          </p>
          <span className="hidden h-px w-12 bg-tertiary/40 sm:block" aria-hidden="true" />
        </div>
        <h1 className="mt-2 max-w-4xl font-display text-headline-lg font-normal tracking-tight text-primary lg:text-[68px] lg:leading-[74px]">
          The Journal{" "}
          <span className="italic text-secondary">(Stories Inspired by Nature)</span>
        </h1>
        <p className="mt-4 max-w-2xl font-body text-body-lg text-on-surface-variant">
          Explore thoughtful perspectives on traditional rituals, botanical ingredients, mindful
          living and everyday wellness decanted from the living pharmacopeia of the subcontinent.
        </p>
      </section>

      <section className="mx-auto max-w-7xl px-5 pb-8 md:px-10 lg:px-16" aria-label="Journal categories">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <CategoryChip href={journalHref("all")} active={selectedCategory === "all"} label="All Stories" />
          {categories.map((category) => (
            <CategoryChip
              key={category}
              href={journalHref(category)}
              active={selectedCategory === category}
              label={category}
            />
          ))}
        </div>
      </section>

      {filtered.length === 0 ? (
        <section className="mx-auto max-w-7xl px-5 pb-12 md:px-10 lg:px-16">
          <p className="font-body text-body text-on-surface-variant">No essays match this category.</p>
        </section>
      ) : null}

      {featured ? (
        <section className="mx-auto max-w-7xl px-5 pb-12 md:px-10 lg:px-16">
          <article className="grid gap-8 rounded-[0.125rem] bg-surface-low p-5 shadow-sm md:p-8 lg:grid-cols-12 lg:gap-10">
            <Link
              href={`/journal/${featured.slug}`}
              className="group relative block overflow-hidden rounded-[0.125rem] bg-surface-container lg:col-span-7"
            >
              <div className="relative h-72 sm:h-[28rem] lg:h-[34rem]">
                <Photo
                  src={featured.image_url}
                  alt={featured.image_alt}
                  priority
                  className="object-cover transition duration-500 group-hover:scale-105"
                  sizes="(min-width: 1024px) 55vw, 100vw"
                />
                <span className="absolute bottom-3 left-3 rounded-[0.125rem] bg-surface/90 px-2.5 py-1 font-body text-label-sm text-primary backdrop-blur-md">
                  {featured.read_minutes} min read
                </span>
                <div className="absolute right-3 bottom-3 max-w-[11rem] rounded-[0.125rem] bg-surface p-3 shadow-sm sm:right-4 sm:bottom-4">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-tertiary" aria-hidden="true" />
                    <span className="font-body text-label-sm font-bold uppercase tracking-widest text-primary">
                      Featured Essay
                    </span>
                  </div>
                  <p className="font-body text-xs leading-snug text-on-surface-variant">
                    Curated by the Botanical Circle for seasonal contemplative living.
                  </p>
                </div>
              </div>
            </Link>
            <div className="flex flex-col justify-center gap-4 lg:col-span-5">
              <span className="inline-flex items-center gap-2 self-start rounded-[0.125rem] bg-secondary-container/60 px-3 py-1 font-body text-label-sm font-semibold uppercase tracking-wider text-secondary">
                <span className="h-1.5 w-1.5 rounded-full bg-secondary" aria-hidden="true" />
                {featured.category}
              </span>
              <h2 className="font-display text-headline-lg tracking-tight text-primary lg:text-[44px] lg:leading-[52px]">
                <Link href={`/journal/${featured.slug}`} className="hover:text-tertiary-container">
                  {featured.title}
                </Link>
              </h2>
              <p className="font-body text-body-lg text-on-surface-variant">{featured.excerpt}</p>
              <div>
                <Link
                  href={`/journal/${featured.slug}`}
                  className="inline-flex items-center gap-2 rounded-[0.125rem] bg-primary px-6 py-3 font-body text-label uppercase tracking-wider text-on-primary shadow-sm transition hover:bg-primary-container"
                >
                  Read Article
                  <Icon name="arrow_forward" className="text-[16px]" />
                </Link>
              </div>
            </div>
          </article>
        </section>
      ) : null}

      {rest.length > 0 ? (
        <section className="mx-auto max-w-7xl px-5 pb-12 md:px-10 lg:px-16">
          <div className="mb-8 flex items-end justify-between gap-4 border-b border-primary/10 pb-4">
            <div>
              <span className="font-body text-label-sm uppercase tracking-widest text-tertiary">
                Curated Folio
              </span>
              <h2 className="mt-1 font-display text-headline-md text-primary">In-Depth Botanical Essays</h2>
            </div>
          </div>
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((post) => (
              <article key={post.slug} className="group flex flex-col gap-3">
                <Link
                  href={`/journal/${post.slug}`}
                  className="relative block h-64 overflow-hidden rounded-[0.125rem] bg-surface-container"
                >
                  <Photo
                    src={post.image_url}
                    alt={post.image_alt}
                    className="object-cover transition duration-500 group-hover:scale-105"
                    sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                  />
                  <span className="absolute bottom-3 left-3 rounded-[0.125rem] bg-surface/90 px-2.5 py-1 font-body text-label-sm text-primary backdrop-blur-md">
                    {post.read_minutes} min
                  </span>
                </Link>
                <p className="font-body text-label-sm font-semibold uppercase tracking-wider text-secondary">
                  {post.category}
                </p>
                <h3 className="font-display text-headline-sm text-primary group-hover:text-tertiary-container">
                  <Link href={`/journal/${post.slug}`}>{post.title}</Link>
                </h3>
                <p className="line-clamp-2 font-body text-body text-on-surface-variant">{post.excerpt}</p>
                <Link
                  href={`/journal/${post.slug}`}
                  className="mt-auto inline-flex items-center gap-1 font-body text-label uppercase tracking-wider text-primary hover:text-tertiary-container"
                >
                  Read Story
                  <span aria-hidden="true">→</span>
                </Link>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <section className="border-t border-primary/10 px-5 py-12 md:px-10 lg:px-16">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-secondary-container text-secondary">
            <Icon name="mark_email_unread" className="text-[24px]" />
          </div>
          <span className="font-body text-label-sm uppercase tracking-widest text-tertiary">
            Apothecary Correspondence
          </span>
          <h2 className="mt-2 font-display text-headline-lg tracking-tight text-primary lg:text-[48px] lg:leading-[56px]">
            Letters from Nature.
          </h2>
          <p className="mt-3 max-w-xl font-body text-body-lg text-on-surface-variant">
            Receive thoughtful stories, botanical inspiration, and seasonal harvest dispatches from
            Earthhitta decanted straight to your inbox.
          </p>
          <NewsletterForm variant="banner" submitLabel="Join Journal Circle" />
          <p className="mt-3 max-w-md font-body text-label-sm uppercase tracking-wider text-on-surface-variant/80">
            Delivered fortnightly at sunrise. No promotions or noise—only botanical wisdom and seasonal
            harvest dispatches.
          </p>
        </div>
      </section>
    </StoreFrame>
  );
}

function CategoryChip({
  href,
  active,
  label,
}: {
  href: string;
  active: boolean;
  label: string;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      className={`shrink-0 rounded-[0.125rem] px-4 py-2 font-body text-label uppercase tracking-wider transition ${
        active
          ? "bg-primary text-on-primary"
          : "bg-surface-high text-on-surface-variant hover:text-primary"
      }`}
      aria-current={active ? "page" : undefined}
    >
      {label}
    </Link>
  );
}
