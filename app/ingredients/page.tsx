import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditorialArticle } from "@/components/storefront/editorial-article";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { getEditorial } from "@/lib/queries/content";
import { getSeo } from "@/lib/queries/home";
import { publicPageMetadata } from "@/lib/seo";
import { createPublicClient } from "@/lib/supabase/public";

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeo("/ingredients");
  return publicPageMetadata({
    path: "/ingredients",
    title: seo?.title ?? "Ingredients",
    description: seo?.description,
  });
}

export default function IngredientsPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Ingredients />
    </Suspense>
  );
}

async function Ingredients() {
  const page = await getEditorial("ingredients");
  if (!page) {
    notFound();
  }
  const supabase = createPublicClient();
  const { data, error } = await supabase.from("botanicals").select("*").order("sort_order");
  if (error) {
    throw new Error(error.message);
  }

  return (
    <StoreFrame>
      <EditorialArticle
        kicker={page.kicker}
        title={page.title}
        subtitle={page.subtitle}
        body={page.body}
        imageUrl={page.image_url}
        imageAlt={page.image_alt}
      />
      <ul className="mx-auto grid max-w-5xl gap-4 px-5 pb-16 md:grid-cols-2 md:px-10">
        {(data ?? []).length === 0 ? (
          <li className="font-body text-body text-on-surface-variant">No botanicals are published.</li>
        ) : null}
        {(data ?? []).map((item) => (
          <li key={item.id} className="rounded-2xl bg-surface-low p-5">
            <p className="font-body text-label-sm uppercase text-secondary">{item.origin}</p>
            <h2 className="font-display text-headline-sm text-primary">{item.name}</h2>
            <p className="font-body text-label-sm italic text-on-surface-variant">{item.latin}</p>
            <p className="mt-2 font-body text-body text-on-surface">{item.body}</p>
          </li>
        ))}
      </ul>
    </StoreFrame>
  );
}
