import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { PageIntro, fieldClass, primaryButton } from "@/components/ui/forms";
import { formatMoney } from "@/lib/money";
import { deferPublicCacheToRequest } from "@/lib/cache/defer-public-read";
import { listCatalog, searchJournal } from "@/lib/queries/catalog";
import { getSeo } from "@/lib/queries/home";
import { publicPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await deferPublicCacheToRequest();
  const seo = await getSeo("/search");
  return publicPageMetadata({
    path: "/search",
    title: seo?.title ?? "Search",
    description: seo?.description,
  });
}

export default function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Search searchParams={searchParams} />
    </Suspense>
  );
}

async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await deferPublicCacheToRequest();
  const { q = "" } = await searchParams;
  const [catalog, essays] = await Promise.all([
    listCatalog({ q, page: 1 }),
    searchJournal(q),
  ]);

  return (
    <StoreFrame>
      <PageIntro eyebrow="Search" title="Find a formulation or an essay" />
      <form method="get" className="mx-auto flex max-w-3xl gap-3 px-5 pb-10">
        <input name="q" defaultValue={q} className={fieldClass} aria-label="Search" />
        <button className={primaryButton}>Search</button>
      </form>
      <div className="mx-auto grid max-w-3xl gap-10 px-5 pb-16">
        <section>
          <h2 className="font-display text-headline-sm text-primary">Formulations</h2>
          {q.trim() === "" ? (
            <p className="mt-3 font-body text-body text-on-surface-variant">Type a plant, a tea, or a formulation name.</p>
          ) : catalog.products.length === 0 ? (
            <p className="mt-3 font-body text-body text-on-surface-variant">No formulations match.</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {catalog.products.map((product) => (
                <li key={product.id}>
                  <Link href={`/products/${product.slug}`} className="font-body text-body text-primary">
                    {product.name}
                  </Link>
                  <span className="ml-3 font-body text-body text-on-surface-variant">
                    {formatMoney(product.priceCents)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2 className="font-display text-headline-sm text-primary">Journal</h2>
          {essays.length === 0 ? (
            <p className="mt-3 font-body text-body text-on-surface-variant">No essays match.</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {essays.map((essay) => (
                <li key={essay.slug}>
                  <Link href={`/journal/${essay.slug}`} className="font-body text-body text-primary">
                    {essay.title}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </StoreFrame>
  );
}
