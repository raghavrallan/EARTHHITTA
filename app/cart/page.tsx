import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CartEditor } from "@/components/storefront/cart-editor";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { PageIntro, primaryButton } from "@/components/ui/forms";
import { formatMoney } from "@/lib/money";
import { getCart } from "@/lib/queries/commerce";
import { getSeo } from "@/lib/queries/home";

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeo("/cart");
  return { title: seo?.title ?? "Your bag", description: seo?.description };
}

export default function CartPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Cart />
    </Suspense>
  );
}

async function Cart() {
  const { lines, quote } = await getCart();

  return (
    <StoreFrame>
      <PageIntro eyebrow="Bag" title="Your bag" lede="Quantities are checked against the batch still on the shelf." />
      <div className="mx-auto grid max-w-7xl gap-10 px-5 pb-16 md:px-10 lg:grid-cols-[1.4fr_0.8fr] lg:px-16">
        {lines.length === 0 ? (
          <p className="font-body text-body text-on-surface-variant">
            The bag is empty.{" "}
            <Link href="/shop" className="text-primary">
              Browse the dispensary.
            </Link>
          </p>
        ) : (
          <CartEditor lines={lines} />
        )}
        <aside className="h-fit rounded-2xl bg-surface-low p-6">
          <h2 className="font-display text-headline-sm text-primary">Quote</h2>
          <dl className="mt-4 flex flex-col gap-2 font-body text-body">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd>{formatMoney(quote.subtotalCents)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Delivery</dt>
              <dd>{formatMoney(quote.shippingCents)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Tax</dt>
              <dd>{formatMoney(quote.taxCents)}</dd>
            </div>
            <div className="flex justify-between font-semibold text-primary">
              <dt>Total</dt>
              <dd>{formatMoney(quote.totalCents)}</dd>
            </div>
          </dl>
          {lines.length > 0 ? (
            <Link href="/checkout" className={`${primaryButton} mt-6 w-full`}>
              Checkout
            </Link>
          ) : null}
        </aside>
      </div>
    </StoreFrame>
  );
}
