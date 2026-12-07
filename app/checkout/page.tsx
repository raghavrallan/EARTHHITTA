import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CheckoutForm } from "@/components/storefront/checkout-form";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { PageIntro } from "@/components/ui/forms";
import { requireProfile } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { checkoutChargesCard } from "@/lib/payments/checkout";
import { getCart } from "@/lib/queries/commerce";
import { getSeo } from "@/lib/queries/home";

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeo("/checkout");
  return { title: seo?.title ?? "Checkout", description: seo?.description };
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Checkout />
    </Suspense>
  );
}

async function Checkout() {
  const profile = await requireProfile("/checkout");
  const [{ lines, quote }, chargesCard] = await Promise.all([getCart(), checkoutChargesCard()]);

  return (
    <StoreFrame>
      <PageIntro
        eyebrow="Checkout"
        title="Delivery"
        lede="The total is calculated from the shop settings when the order is placed."
      />
      <div className="mx-auto grid max-w-7xl gap-10 px-5 pb-16 md:px-10 lg:grid-cols-2 lg:px-16">
        {lines.length === 0 ? (
          <p className="font-body text-body text-on-surface-variant">
            Your bag is empty.{" "}
            <Link href="/shop" className="text-primary">
              Return to the shop.
            </Link>
          </p>
        ) : (
          <CheckoutForm defaultName={profile.full_name} chargesCard={chargesCard} />
        )}
        <aside className="h-fit rounded-2xl bg-surface-low p-6">
          <ul className="flex flex-col gap-3">
            {lines.map((line) => (
              <li key={line.id} className="flex justify-between font-body text-body">
                <span>
                  {line.name} × {line.quantity}
                </span>
                <span>{formatMoney(line.priceCents * line.quantity)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 font-body text-body font-semibold text-primary">Total {formatMoney(quote.totalCents)}</p>
          <p className="mt-2 font-body text-xs text-on-surface-variant">
            Delivery {formatMoney(quote.shippingCents)} · Tax {formatMoney(quote.taxCents)}
          </p>
        </aside>
      </div>
    </StoreFrame>
  );
}
