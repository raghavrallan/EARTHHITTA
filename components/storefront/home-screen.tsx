import type { ReactNode } from "react";
import { Botanicals } from "@/components/storefront/botanicals";
import { Collections } from "@/components/storefront/collections";
import { Craft } from "@/components/storefront/craft";
import { Hero } from "@/components/storefront/hero";
import { Journal } from "@/components/storefront/journal";
import { Philosophy } from "@/components/storefront/philosophy";
import { ProductGrid } from "@/components/storefront/product-grid";
import { Sanctuary } from "@/components/storefront/sanctuary";
import { type AccountMenuIdentity } from "@/components/storefront/account-menu";
import { SiteChrome } from "@/components/storefront/site-chrome";
import { SiteFooter } from "@/components/storefront/site-footer";
import { Testimonials } from "@/components/storefront/testimonials";
import type { HomeContent } from "@/lib/types";

interface HomeScreenProps {
  content: HomeContent;
  bag: ReactNode;
  account: AccountMenuIdentity | null;
}

export function HomeScreen({ content, bag, account }: HomeScreenProps) {
  return (
    <SiteChrome
      announcement={content.announcement}
      navigation={content.navigation}
      bag={bag}
      account={account}
    >
      <main className="bg-surface pt-28">
        <Hero hero={content.hero} />
        <Philosophy philosophy={content.philosophy} />
        <Collections collections={content.collections} />
        <Craft craft={content.craft} />
        <ProductGrid dispensary={content.dispensary} />
        <Botanicals botanicals={content.botanicals} />
        <Testimonials reflections={content.reflections} />
        <Journal journal={content.journal} />
        <Sanctuary sanctuary={content.sanctuary} />
      </main>
      <SiteFooter footer={content.footer} />
    </SiteChrome>
  );
}
