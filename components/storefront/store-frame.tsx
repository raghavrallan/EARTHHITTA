import { Suspense, type ReactNode } from "react";
import { SessionChrome, SessionChromeFallback } from "@/components/storefront/session-chrome";
import { SiteChrome } from "@/components/storefront/site-chrome";
import { SiteFooter } from "@/components/storefront/site-footer";
import { RouteLoading } from "@/components/storefront/route-loading";
import { deferPublicCacheToRequest } from "@/lib/cache/defer-public-read";
import { storeNavigation } from "@/lib/navigation";
import { getFrame } from "@/lib/queries/frame";
import { MAIN_CONTENT_ID } from "@/lib/storefront-a11y";

export function StoreFrame({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <StoreFrameBody>{children}</StoreFrameBody>
    </Suspense>
  );
}

async function StoreFrameBody({ children }: { children: ReactNode }) {
  // getFrame is "use cache" with cacheLife("hours"), so Next would otherwise
  // fill it during prerender. CI and `next build` without a DB must not need it.
  await deferPublicCacheToRequest();
  const frame = await getFrame();

  return (
    <SiteChrome
      announcement={frame.announcement}
      navigation={storeNavigation}
      session={
        <Suspense fallback={<SessionChromeFallback />}>
          <SessionChrome />
        </Suspense>
      }
    >
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className="min-h-screen bg-surface pt-28 outline-none">
        {children}
      </main>
      <SiteFooter footer={frame.footer} />
    </SiteChrome>
  );
}
