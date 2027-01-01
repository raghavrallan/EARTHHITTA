import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { removeWishlistItem } from "@/app/account/wishlist/actions";
import { AddButton } from "@/components/storefront/add-button";
import { Photo } from "@/components/storefront/photo";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import { RouteLoading } from "@/components/storefront/route-loading";
import { quietButton } from "@/components/ui/forms";
import { formatMoney } from "@/lib/money";
import { listWishlistItemsFromSession } from "@/lib/queries/account";
import { privatePageMetadata } from "@/lib/seo";
import { productCardLinkLabel, wishlistRemoveLabel } from "@/lib/storefront-a11y";

export const metadata: Metadata = privatePageMetadata({
  path: "/account/wishlist",
  title: "Saved items — EARTHHITTA",
  description: "Formulations you saved for later.",
});

export default function WishlistPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading label="Saved items" />}>
      <Wishlist searchParams={searchParams} />
    </Suspense>
  );
}

/** Layout already verified the session (proxy + session RLS profile) — avoid a second auth.getUser() in this segment. */
async function Wishlist({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const items = await listWishlistItemsFromSession();

  return (
    <div className="flex flex-col gap-8">
      {notice ? <p className="font-body text-body text-primary">{notice}</p> : null}

      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h2 className="font-display text-headline-sm text-primary">Saved items</h2>
            <p className="mt-2 max-w-xl font-body text-body text-on-surface-variant">
              Formulations you set aside. Saving never holds stock — add to bag when you are ready.
            </p>
          </div>
          <Link href="/shop" className="font-body text-body text-primary underline-offset-4 hover:underline">
            Shop
          </Link>
        </div>

        {items.length === 0 ? (
          <div className="border border-outline-variant/80 bg-surface-low px-5 py-8">
            <p className="font-display text-headline-sm text-primary">Nothing saved yet</p>
            <p className="mt-2 max-w-md font-body text-body text-on-surface-variant">
              Tap the heart on a formulation in the shop or on its page to keep it here.
            </p>
            <p className="mt-4">
              <Link href="/shop" className="font-body text-body text-primary underline-offset-4 hover:underline">
                Browse the dispensary
              </Link>
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-4">
            {items.map((item) => (
              <li
                key={item.id}
                className="grid gap-4 border border-outline-variant/80 bg-surface-low p-5 sm:grid-cols-[112px_minmax(0,1fr)]"
              >
                <Link
                  href={`/products/${item.slug}`}
                  aria-label={productCardLinkLabel(item.name)}
                  className="relative block h-28 overflow-hidden bg-surface-container sm:h-auto sm:min-h-[112px]"
                >
                  <Photo src={item.image} alt={item.imageAlt} sizes={IMAGE_SIZES.cartThumb} />
                </Link>
                <div className="flex min-w-0 flex-col gap-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <div>
                      <h3 className="font-display text-title text-primary">
                        <Link href={`/products/${item.slug}`} aria-label={productCardLinkLabel(item.name)}>
                          {item.name}
                        </Link>
                      </h3>
                      <p className="mt-1 font-body text-body text-on-surface-variant">
                        {formatMoney(item.priceCents)}
                        {item.stock < 1 ? " · Out of stock" : null}
                      </p>
                    </div>
                    <form action={removeWishlistItem}>
                      <input type="hidden" name="productId" value={item.productId} />
                      <button
                        type="submit"
                        className={quietButton}
                        aria-label={wishlistRemoveLabel(item.name)}
                      >
                        Remove
                      </button>
                    </form>
                  </div>
                  <div className="max-w-xs">
                    <AddButton
                      productId={item.productId}
                      productName={item.name}
                      stock={item.stock}
                      label="Add to bag"
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
