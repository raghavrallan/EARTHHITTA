import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CheckoutForm } from "@/components/storefront/checkout-form";
import { BagTotals, DeliveryMeter } from "@/components/storefront/bag-quote";
import { Photo } from "@/components/storefront/photo";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { primaryButton } from "@/components/ui/forms";
import { requireProfile } from "@/lib/auth";
import {
  DEFAULT_MINIMUM_ORDER_CENTS,
  evaluateCheckoutGate,
} from "@/lib/checkout-ux";
import { formatMoney } from "@/lib/money";
import { checkoutChargesCard } from "@/lib/payments/checkout";
import { listCustomerAddresses, type CustomerAddress } from "@/lib/queries/account";
import { getCart, getShippingRule, type CartLine } from "@/lib/queries/commerce";
import { deferPublicCacheToRequest } from "@/lib/cache/defer-public-read";
import { getSeo } from "@/lib/queries/home";
import { privatePageMetadata } from "@/lib/seo";

/** Defaults first, then newest. Empty when none saved or the load fails. */
async function loadSavedAddresses(userId: string): Promise<CustomerAddress[]> {
  try {
    return await listCustomerAddresses(userId);
  } catch {
    return [];
  }
}

export async function generateMetadata(): Promise<Metadata> {
  await deferPublicCacheToRequest();
  const seo = await getSeo("/checkout");
  return privatePageMetadata({
    path: "/checkout",
    title: seo?.title ?? "Checkout",
    description: seo?.description,
  });
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Checkout />
    </Suspense>
  );
}

function BagRecap({ lines }: { lines: CartLine[] }) {
  return (
    <ul className="flex flex-col gap-4">
      {lines.map((line) => (
        <li key={line.id} className="flex flex-col gap-4 rounded-lg bg-surface p-4 shadow-sm sm:flex-row sm:gap-5">
          <div className="relative h-32 w-full shrink-0 overflow-hidden rounded bg-surface-high sm:w-28">
            {line.image ? <Photo src={line.image} alt={line.imageAlt} sizes={IMAGE_SIZES.cartThumb} className="object-cover" /> : null}
          </div>
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display text-headline-sm text-primary">
                <Link href={`/products/${line.slug}`} className="hover:text-tertiary-container">
                  {line.name}
                </Link>
              </h2>
              <p className="shrink-0 font-body text-title font-semibold tabular-nums text-primary">
                {formatMoney(line.priceCents * line.quantity)}
              </p>
            </div>
            <p className="font-body text-xs text-on-surface-variant">
              Qty {line.quantity}
              {line.quantity > 1 ? ` · ${formatMoney(line.priceCents)} each` : ""}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

async function Checkout() {
  const profile = await requireProfile("/checkout");
  const [{ lines, quote }, rule, chargesCard, savedAddresses] = await Promise.all([
    getCart(),
    getShippingRule(),
    checkoutChargesCard(),
    loadSavedAddresses(profile.id),
  ]);
  const minimumCents = DEFAULT_MINIMUM_ORDER_CENTS;
  const gateLines = lines.map((line) => ({
    id: line.id,
    name: line.name,
    quantity: line.quantity,
    stock: line.stock,
    published: line.published,
  }));
  const gate = evaluateCheckoutGate({
    lines: gateLines,
    subtotalCents: quote.subtotalCents,
    totalCents: quote.totalCents,
    minimumOrderCents: minimumCents,
  });

  return (
    <StoreFrame>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 py-6 md:px-10 lg:px-16">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 font-body text-label-sm uppercase">
          <Link href="/shop" className="text-on-surface-variant hover:text-primary">
            Shop
          </Link>
          <span className="text-outline" aria-hidden="true">
            /
          </span>
          <Link href="/cart" className="text-on-surface-variant hover:text-primary">
            Bag
          </Link>
          <span className="text-outline" aria-hidden="true">
            /
          </span>
          <span className="text-primary">Checkout</span>
        </nav>
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-10">
          <section className="flex flex-col gap-5 rounded-xl bg-surface-low p-5 shadow-sm lg:col-span-7 lg:p-8">
            <header className="flex flex-col gap-2 border-b border-primary/10 pb-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-body text-label-sm uppercase text-secondary">Bag</p>
                <h1 className="mt-1 font-display text-headline-md text-primary">Your bag</h1>
              </div>
              {lines.length > 0 ? (
                <Link href="/cart" className="font-body text-xs text-primary hover:text-tertiary-container">
                  Change quantities
                </Link>
              ) : null}
            </header>
            <DeliveryMeter quote={quote} rule={rule} />
            {lines.length === 0 ? (
              <div className="rounded-lg bg-surface p-5 shadow-sm">
                <h2 className="font-display text-headline-sm text-primary">The bag is empty</h2>
                <p className="mt-2 font-body text-body text-on-surface-variant">
                  Add a formulation before checkout.
                </p>
                <Link href="/shop" className={`${primaryButton} mt-4`}>
                  Browse the dispensary
                </Link>
              </div>
            ) : (
              <BagRecap lines={lines} />
            )}
            <BagTotals
              quote={quote}
              minimumCents={minimumCents}
              gateMessage={gate.lineIssues.length > 0 ? gate.blockingReason : null}
            />
          </section>
          <aside className="rounded-xl bg-surface-low p-5 shadow-sm lg:col-span-5 lg:p-7">
            <header className="border-b border-primary/10 pb-4">
              <p className="font-body text-label-sm uppercase text-secondary">Checkout</p>
              <h2 className="mt-1 font-display text-headline-sm text-primary">Delivery</h2>
              <p className="mt-2 font-body text-xs text-on-surface-variant">
                Apply a promo for a live quote. The final total is calculated in SQL when the order
                is placed.
              </p>
            </header>
            <div className="mt-5">
              {lines.length === 0 ? (
                <p className="font-body text-body text-on-surface-variant">
                  Your bag is empty.{" "}
                  <Link href="/shop" className="text-primary">
                    Return to the shop.
                  </Link>
                </p>
              ) : (
                <CheckoutForm
                  defaultName={profile.full_name}
                  chargesCard={chargesCard}
                  quote={quote}
                  lines={gateLines}
                  minimumOrderCents={minimumCents}
                  savedAddresses={savedAddresses}
                />
              )}
            </div>
          </aside>
        </div>
      </div>
    </StoreFrame>
  );
}
