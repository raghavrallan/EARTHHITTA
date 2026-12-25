import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { IngredientsAlchemy } from "@/components/storefront/ingredients-alchemy";
import { IngredientsCta } from "@/components/storefront/ingredients-cta";
import { IngredientsHero } from "@/components/storefront/ingredients-hero";
import { IngredientsLibrary } from "@/components/storefront/ingredients-library";
import { IngredientsRitus } from "@/components/storefront/ingredients-ritus";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import {
  INGREDIENTS_EDITORIAL_SLUG,
  mapBotanicalRow,
} from "@/lib/ingredients";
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
  const page = await getEditorial(INGREDIENTS_EDITORIAL_SLUG);
  if (!page) {
    notFound();
  }
  const supabase = createPublicClient();
  const { data, error } = await supabase.from("botanicals").select("*").order("sort_order");
  if (error) {
    throw new Error(error.message);
  }

  const botanicals = (data ?? []).map((item) => mapBotanicalRow(item as Record<string, unknown>));

  return (
    <StoreFrame>
      <IngredientsHero
        kicker={page.kicker}
        title={page.title}
        subtitle={page.subtitle}
        body={page.body}
        imageUrl={page.image_url}
        imageAlt={page.image_alt}
      />
      <IngredientsLibrary botanicals={botanicals} />
      <IngredientsRitus />
      <IngredientsAlchemy />
      <IngredientsCta />
    </StoreFrame>
  );
}
