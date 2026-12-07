import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AddButton } from "@/components/storefront/add-button";
import { Photo } from "@/components/storefront/photo";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { PageIntro, fieldClass, primaryButton } from "@/components/ui/forms";
import { formatMoney } from "@/lib/money";
import { listCatalog } from "@/lib/queries/catalog";
import { getSeo } from "@/lib/queries/home";
import type { Ritual } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeo("/shop");
  return { title: seo?.title ?? "Shop", description: seo?.description };
}

export default function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; ritual?: string; sort?: string; page?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Shop searchParams={searchParams} />
    </Suspense>
  );
}

async function Shop({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; ritual?: string; sort?: string; page?: string }>;
}) {
  const params = await searchParams;
  const ritual: Ritual | "" = params.ritual === "skincare" || params.ritual === "teas" ? params.ritual : "";
  const sort =
    params.sort === "price-asc" || params.sort === "price-desc" || params.sort === "name"
      ? params.sort
      : "featured";
  const catalog = await listCatalog({
    q: params.q ?? "",
    ritual,
    sort,
    page: Number(params.page) || 1,
  });
  const pages = Math.max(1, Math.ceil(catalog.total / catalog.pageSize));

  return (
    <StoreFrame>
      <PageIntro
        eyebrow="Dispensary"
        title="Shop all formulations"
        lede="Published batches currently on the shelf. Prices and stock come from the apothecary records."
      />
      <form className="mx-auto flex max-w-7xl flex-wrap items-end gap-3 px-5 pb-8 md:px-10 lg:px-16" method="get">
        <label className="flex min-w-48 flex-1 flex-col gap-1 font-body text-label-sm uppercase text-primary">
          Search
          <input name="q" defaultValue={params.q ?? ""} className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1 font-body text-label-sm uppercase text-primary">
          Ritual
          <select name="ritual" defaultValue={ritual} className={fieldClass}>
            <option value="">All</option>
            <option value="skincare">Skincare</option>
            <option value="teas">Teas</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 font-body text-label-sm uppercase text-primary">
          Sort
          <select name="sort" defaultValue={sort} className={fieldClass}>
            <option value="featured">Featured</option>
            <option value="price-asc">Price, low to high</option>
            <option value="price-desc">Price, high to low</option>
            <option value="name">Name</option>
          </select>
        </label>
        <button className={primaryButton}>Apply</button>
      </form>
      <section className="mx-auto grid max-w-7xl gap-8 px-5 pb-16 sm:grid-cols-2 lg:grid-cols-3 md:px-10 lg:px-16">
        {catalog.products.length === 0 ? (
          <p className="font-body text-body text-on-surface-variant">No formulations match this search.</p>
        ) : null}
        {catalog.products.map((product) => (
          <article key={product.id} className="flex flex-col overflow-hidden rounded-xl bg-surface-low shadow-sm">
            <Link href={`/products/${product.slug}`} className="relative block h-72 bg-surface-container">
              <Photo src={product.image} alt={product.imageAlt} sizes="33vw" />
            </Link>
            <div className="flex flex-1 flex-col gap-3 p-4">
              <p className="font-body text-label-sm uppercase text-secondary">{product.latin}</p>
              <h2 className="font-display text-headline-sm text-primary">
                <Link href={`/products/${product.slug}`}>{product.name}</Link>
              </h2>
              <p className="font-body text-body text-primary">{formatMoney(product.priceCents)}</p>
              <p className="font-body text-xs text-on-surface-variant">{product.stock} in this batch</p>
              <AddButton productId={product.id} stock={product.stock} />
            </div>
          </article>
        ))}
      </section>
      {pages > 1 ? (
        <nav className="mx-auto flex max-w-7xl gap-4 px-5 pb-16 font-body text-label uppercase md:px-10" aria-label="Pages">
          {Array.from({ length: pages }, (_, index) => {
            const page = index + 1;
            const search = new URLSearchParams();
            if (params.q) search.set("q", params.q);
            if (ritual) search.set("ritual", ritual);
            if (sort !== "featured") search.set("sort", sort);
            search.set("page", String(page));
            return (
              <Link key={page} href={`/shop?${search}`} className={page === catalog.page ? "text-primary" : "text-on-surface-variant"}>
                {page}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </StoreFrame>
  );
}
