import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AddButton } from "@/components/storefront/add-button";
import { NewsletterForm } from "@/components/storefront/newsletter-form";
import { Photo } from "@/components/storefront/photo";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { WishlistButton } from "@/components/storefront/wishlist-button";
import { PageIntro, fieldClass, primaryButton } from "@/components/ui/forms";
import { getOwnProfileFromSession } from "@/lib/auth";
import {
  catalogPageCount,
  shopClearHref,
  shopFacetsQuery,
  shopPageHref,
  type ShopQuery,
  type ShopRitual,
  type ShopSort,
} from "@/lib/catalog";
import { formatMoney } from "@/lib/money";
import { listWishlistProductIdsFromSession } from "@/lib/queries/account";
import { deferPublicCacheToRequest } from "@/lib/cache/defer-public-read";
import { listCatalog, listShopCollections } from "@/lib/queries/catalog";
import { getSeo } from "@/lib/queries/home";
import { withLiveStock } from "@/lib/queries/live-stock";
import { publicPageMetadata } from "@/lib/seo";
import {
  paginationNextLabel,
  paginationPageLabel,
  paginationPreviousLabel,
  productCardLinkLabel,
} from "@/lib/storefront-a11y";

export async function generateMetadata(): Promise<Metadata> {
  await deferPublicCacheToRequest();
  const seo = await getSeo("/shop");
  return publicPageMetadata({
    path: "/shop",
    title: seo?.title ?? "Shop",
    description: seo?.description,
  });
}

const ritualChips: { id: ShopRitual | "all"; label: string }[] = [
  { id: "all", label: "All Formulations" },
  { id: "skincare", label: "Skincare" },
  { id: "teas", label: "Teas" },
];

type ShopSearchParams = {
  q?: string;
  ritual?: string;
  sort?: string;
  page?: string;
  collection?: string;
  in_stock?: string;
};

export default function ShopPage({
  searchParams,
}: {
  searchParams: Promise<ShopSearchParams>;
}) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Shop searchParams={searchParams} />
    </Suspense>
  );
}

function facetHref(
  query: ShopQuery,
  patch: {
    ritual?: ShopRitual | "all";
    collection?: string | "all";
    inStock?: boolean;
    sort?: ShopSort;
    page?: number;
  },
): string {
  const ritual =
    patch.ritual === undefined ? query.ritual : patch.ritual === "all" ? "" : patch.ritual;
  const collection =
    patch.collection === undefined ? query.collection : patch.collection === "all" ? "" : patch.collection;
  const inStock = patch.inStock === undefined ? query.inStock : patch.inStock;
  return shopPageHref({
    q: query.q || undefined,
    ritual,
    collection: collection || undefined,
    inStock,
    sort: patch.sort ?? query.sort,
    page: patch.page ?? 1,
  });
}

/**
 * Session-bound wishlist hearts via RLS (no auth.getUser()). SessionChrome owns
 * the single render getAuthUser().
 */
/**
 * Uncached Suspense island: one live stock query for the page of cards, then
 * session wishlist hearts. Catalog rows above stay `"use cache"`.
 */
async function ShopProductCards({
  products,
  hasActiveFacets,
}: {
  products: Awaited<ReturnType<typeof listCatalog>>["products"];
  hasActiveFacets: boolean;
}) {
  const [liveProducts, profile, savedIds] = await Promise.all([
    withLiveStock(products),
    getOwnProfileFromSession(),
    listWishlistProductIdsFromSession(),
  ]);
  const signedIn = Boolean(profile);

  return (
    <>
      {liveProducts.length === 0 ? (
        <div className="flex flex-col gap-4 font-body text-body text-on-surface-variant sm:col-span-2">
          <p>No formulations match this search.</p>
          {hasActiveFacets ? (
            <Link
              href={shopClearHref()}
              className="inline-flex w-fit items-center justify-center rounded-[0.125rem] bg-primary-container px-5 py-2.5 font-body text-label-sm uppercase tracking-wider text-on-primary transition hover:bg-primary"
            >
              Reset filters
            </Link>
          ) : null}
        </div>
      ) : null}
      {liveProducts.map((product) => (
        <article key={product.id} className="flex flex-col overflow-hidden rounded-xl bg-surface-low shadow-sm">
          <div className="relative">
            <Link
              href={`/products/${product.slug}`}
              aria-label={productCardLinkLabel(product.name)}
              className="relative block h-72 bg-surface-container"
            >
              <Photo src={product.image} alt={product.imageAlt} sizes={IMAGE_SIZES.productGrid} />
            </Link>
            <div className="absolute top-3 right-3 z-10">
              <WishlistButton
                productId={product.id}
                productName={product.name}
                saved={savedIds.has(product.id)}
                signedIn={signedIn}
                variant="card"
              />
            </div>
          </div>
          <div className="flex flex-1 flex-col gap-3 p-4">
            <p className="font-body text-label-sm uppercase text-secondary">{product.latin}</p>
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
    </>
  );
}

async function Shop({
  searchParams,
}: {
  searchParams: Promise<ShopSearchParams>;
}) {
  await deferPublicCacheToRequest();
  const params = await searchParams;
  const collections = await listShopCollections();
  const knownCollections = collections.map((item) => item.slug);
  const query = shopFacetsQuery(params, { knownCollections });
  const catalog = await listCatalog({
    q: query.q,
    ritual: query.ritual,
    sort: query.sort,
    page: query.page,
    collectionSlug: query.collection || undefined,
    inStock: query.inStock,
  });
  // catalogPageCount floors at 1; hide the pager when the result set is empty.
  const pages = Math.max(1, catalogPageCount(catalog.total, catalog.pageSize));
  const currentPage = Math.min(Math.max(1, catalog.page), pages);
  const hasPrev = currentPage > 1;
  const hasNext = currentPage < pages;
  const showPagination = catalog.total > 0;
  const activeRitual: ShopRitual | "all" = query.ritual || "all";
  const hasActiveFacets = Boolean(
    query.q || query.ritual || query.collection || query.inStock || query.sort !== "featured",
  );

  return (
    <StoreFrame>
      <PageIntro
        eyebrow="Dispensary"
        title="Apothecary Dispensary & Botanical Formulations"
        lede="Every preparation is handcrafted in limited batches of 40 vessels using cold-infused wild herbs, stone-ground botanicals, and time-honored Ayurvedic wisdom. Explore our complete collection of seasonal elixirs, ubtans, and sacred teas."
      />

      <div className="mx-auto grid max-w-7xl gap-10 px-5 pb-12 md:px-10 lg:grid-cols-12 lg:gap-8 lg:px-16">
        <aside className="lg:col-span-3">
          <form
            key={`${query.q}|${query.ritual}|${query.collection}|${query.inStock}|${query.sort}`}
            method="get"
            className="flex flex-col gap-5 rounded-xl bg-surface-low p-6 shadow-sm lg:sticky lg:top-28"
          >
            <div className="flex items-center justify-between gap-3 pb-1">
              <h2 className="font-display text-headline-sm text-primary">Dispensary Filters</h2>
              <Link
                href={shopClearHref()}
                className="font-body text-label-sm uppercase tracking-wider text-tertiary-container hover:underline"
              >
                Clear
              </Link>
            </div>
            <label className="flex flex-col gap-1 font-body text-label-sm uppercase text-primary">
              Search
              <input name="q" defaultValue={query.q} className={fieldClass} />
            </label>
            <label className="flex flex-col gap-1 font-body text-label-sm uppercase text-primary">
              Collection
              <select name="collection" defaultValue={query.collection} className={fieldClass}>
                <option value="">All collections</option>
                {collections.map((item) => (
                  <option key={item.slug} value={item.slug}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 font-body text-label-sm uppercase text-primary">
              Ritual
              <select name="ritual" defaultValue={query.ritual} className={fieldClass}>
                <option value="">All</option>
                <option value="skincare">Skincare</option>
                <option value="teas">Teas</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 font-body text-label-sm uppercase text-primary">
              Sort
              <select name="sort" defaultValue={query.sort} className={fieldClass}>
                <option value="featured">Featured</option>
                <option value="price-asc">Price, low to high</option>
                <option value="price-desc">Price, high to low</option>
                <option value="name">Name</option>
              </select>
            </label>
            <label className="flex items-center gap-3 font-body text-label-sm uppercase text-primary">
              <input
                type="checkbox"
                name="in_stock"
                value="1"
                defaultChecked={query.inStock}
                className="size-4 rounded-[0.125rem] border-outline-variant text-primary accent-primary"
              />
              In stock only
            </label>
            <button className={primaryButton}>Apply</button>
          </form>
        </aside>

        <div className="flex flex-col gap-8 lg:col-span-9">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by ritual">
              {ritualChips.map((item) => {
                const active = activeRitual === item.id;
                return (
                  <Link
                    key={item.id}
                    href={facetHref(query, { ritual: item.id })}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-full px-4 py-2 font-body text-label-sm uppercase tracking-wider transition-colors ${
                      active
                        ? "bg-primary text-on-primary shadow-sm"
                        : "bg-surface-container text-on-surface-variant hover:text-primary"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by collection">
              <Link
                href={facetHref(query, { collection: "all" })}
                aria-current={!query.collection ? "page" : undefined}
                className={`rounded-full px-4 py-2 font-body text-label-sm uppercase tracking-wider transition-colors ${
                  !query.collection
                    ? "bg-primary text-on-primary shadow-sm"
                    : "bg-surface-container text-on-surface-variant hover:text-primary"
                }`}
              >
                All collections
              </Link>
              {collections.map((item) => {
                const active = query.collection === item.slug;
                return (
                  <Link
                    key={item.slug}
                    href={facetHref(query, { collection: item.slug })}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-full px-4 py-2 font-body text-label-sm uppercase tracking-wider transition-colors ${
                      active
                        ? "bg-primary text-on-primary shadow-sm"
                        : "bg-surface-container text-on-surface-variant hover:text-primary"
                    }`}
                  >
                    {item.name}
                  </Link>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Stock filter">
              <Link
                href={facetHref(query, { inStock: !query.inStock })}
                aria-current={query.inStock ? "page" : undefined}
                className={`rounded-full px-4 py-2 font-body text-label-sm uppercase tracking-wider transition-colors ${
                  query.inStock
                    ? "bg-primary text-on-primary shadow-sm"
                    : "bg-surface-container text-on-surface-variant hover:text-primary"
                }`}
              >
                In stock only
              </Link>
            </div>
          </div>

          <section className="grid gap-8 sm:grid-cols-2 xl:grid-cols-3">
            <article className="flex flex-col justify-between gap-4 overflow-hidden rounded-xl bg-primary p-6 text-on-primary shadow-sm sm:col-span-2 xl:col-span-1">
              <div className="flex items-center justify-between font-body text-label-sm uppercase tracking-wider text-primary-fixed-dim">
                <span>Lunar Extraction</span>
                <span aria-hidden="true" className="font-display text-title">
                  ◐
                </span>
              </div>
              <div>
                <div className="flex items-baseline gap-2">
                  <h2 className="font-display text-headline-md text-on-primary">Batch 04</h2>
                  <span className="font-body text-label-sm text-primary-fixed-dim">/ 40 Crafted</span>
                </div>
                <p className="mt-3 font-body text-body text-primary-fixed-dim">
                  Cured over 28 solar cycles in clay vats
                </p>
              </div>
              <p className="font-body text-label-sm uppercase tracking-wider text-primary-fixed">
                Current micro-brew lot
              </p>
            </article>

            <Suspense fallback={null}>
              <ShopProductCards products={catalog.products} hasActiveFacets={hasActiveFacets} />
            </Suspense>
          </section>

          {showPagination ? (
            <nav
              className="flex flex-wrap items-center justify-between gap-4 font-body text-label uppercase"
              aria-label="Pages"
            >
              <div className="flex items-center gap-2">
                {hasPrev ? (
                  <Link
                    href={shopPageHref({
                      q: query.q || undefined,
                      ritual: query.ritual,
                      collection: query.collection || undefined,
                      inStock: query.inStock,
                      sort: query.sort,
                      page: currentPage - 1,
                    })}
                    aria-label={paginationPreviousLabel(currentPage - 1)}
                    className="inline-flex h-9 items-center justify-center rounded-[0.125rem] bg-surface-container px-3 text-primary transition-colors hover:bg-surface-high"
                  >
                    Previous
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    className="inline-flex h-9 items-center justify-center rounded-[0.125rem] bg-surface-container px-3 text-outline-variant"
                  >
                    Previous
                  </span>
                )}
                {hasNext ? (
                  <Link
                    href={shopPageHref({
                      q: query.q || undefined,
                      ritual: query.ritual,
                      collection: query.collection || undefined,
                      inStock: query.inStock,
                      sort: query.sort,
                      page: currentPage + 1,
                    })}
                    aria-label={paginationNextLabel(currentPage + 1)}
                    className="inline-flex h-9 items-center justify-center rounded-[0.125rem] bg-surface-container px-3 text-primary transition-colors hover:bg-surface-high"
                  >
                    Next
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    className="inline-flex h-9 items-center justify-center rounded-[0.125rem] bg-surface-container px-3 text-outline-variant"
                  >
                    Next
                  </span>
                )}
              </div>
              <p className="font-body text-label tracking-wider text-on-surface-variant" aria-live="polite">
                <span className="sr-only">{paginationPageLabel(currentPage, pages)}. </span>
                {currentPage} of {pages}
              </p>
            </nav>
          ) : null}
        </div>
      </div>

      <section className="bg-surface-container px-5 py-12 md:px-10 lg:px-16">
        <div className="mx-auto max-w-4xl">
          <blockquote className="relative overflow-hidden rounded-xl bg-surface-low p-6 shadow-sm md:p-8">
            <span className="pointer-events-none absolute -top-4 right-4 font-display text-display text-primary/10">
              “
            </span>
            <p className="font-body text-label uppercase tracking-widest text-secondary">
              The Earthhitta Micro-Brew Ethos
            </p>
            <p className="mt-3 font-display text-headline-sm leading-relaxed text-primary italic">
              Prepared slowly over copper alembics and clay pots. Strictly limited to 40 bottles per brew.
            </p>
            <footer className="mt-4 flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-container font-display text-xs text-on-primary">
                A
              </div>
              <div>
                <p className="font-body text-label tracking-wide text-primary">Anita Bhalla</p>
                <p className="font-body text-label-sm text-on-surface-variant">Founder</p>
              </div>
            </footer>
          </blockquote>
        </div>
      </section>

      <section className="relative overflow-hidden bg-primary px-5 py-12 text-on-primary md:px-10 lg:px-16">
        <div className="relative z-10 mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 md:flex-row md:items-center">
          <div className="flex max-w-lg flex-col gap-2">
            <div className="flex items-center gap-2 font-body text-label-sm uppercase tracking-widest text-primary-fixed-dim">
              <span className="h-2 w-2 rounded-full bg-primary-fixed-dim" aria-hidden="true" />
              <span>Botanical Gazette & Seasonal Drops</span>
            </div>
            <h2 className="font-display text-headline-md text-on-primary">A Little Nature in Your Inbox</h2>
            <p className="font-body text-body text-primary-fixed-dim">
              Receive notification when fresh solar infusions cure, invitation to private lot reservations, and
              Ayurvedic seasonal guides.
            </p>
          </div>
          <div className="w-full shrink-0 md:w-auto md:min-w-[280px]">
            <NewsletterForm variant="banner" submitLabel="Subscribe" />
          </div>
        </div>
      </section>
    </StoreFrame>
  );
}
