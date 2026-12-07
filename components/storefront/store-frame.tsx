import type { ReactNode } from "react";
import { BagBadge } from "@/components/storefront/bag-count";
import { SiteChrome } from "@/components/storefront/site-chrome";
import { SiteFooter } from "@/components/storefront/site-footer";
import { storeNavigation } from "@/lib/navigation";
import { getFrame } from "@/lib/queries/frame";

export async function StoreFrame({ children }: { children: ReactNode }) {
  const frame = await getFrame();

  return (
    <SiteChrome
      announcement={frame.announcement}
      navigation={storeNavigation}
      bag={<BagBadge count={frame.cartCount} />}
      account={frame.account}
    >
      <main className="min-h-screen bg-surface pt-28">{children}</main>
      <SiteFooter footer={frame.footer} />
    </SiteChrome>
  );
}
