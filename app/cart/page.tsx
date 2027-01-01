import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BagTotals, DeliveryMeter } from "@/components/storefront/bag-quote";
import { CartEditor } from "@/components/storefront/cart-editor";
import { CheckoutForm } from "@/components/storefront/checkout-form";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { primaryButton } from "@/components/ui/forms";
import { getOwnProfileFromSession } from "@/lib/auth";
import { evaluateCheckoutGate } from "@/lib/checkout-ux";
import { checkoutChargesCard } from "@/lib/payments/checkout";
import {
  listCustomerAddressesFromSession,
  type CustomerAddress,
} from "@/lib/queries/account";
import { getCartFromSession, getShippingRule } from "@/lib/queries/commerce";
import { deferPublicCacheToRequest } from "@/lib/cache/defer-public-read";
import { getSeo } from "@/lib/queries/home";
import { privatePageMetadata } from "@/lib/seo";

/** Defaults first, then newest. Empty when none saved or the load fails. */
async function loadSavedAddresses(): Promise<CustomerAddress[]> {
  try {
    return await listCustomerAddressesFromSession();
  } catch {
    return [];
  }
}

export async function generateMetadata(): Promise<Metadata> {
  await deferPublicCacheToRequest();
  const seo = await getSeo("/cart");
  return privatePageMetadata({
    path: "/cart",
    title: seo?.title ?? "Your bag",
    description: seo?.description,
  });
}

export default function CartPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Cart />
    </Suspense>
  );
}

async function Cart() {
  // Public / non-session reads outside StoreFrame; session reads inside so they
  // share React cache() with the frame bag/account islands under PPR.
  await deferPublicCacheToRequest();
  const [rule, chargesCard] = await Promise.all([getShippingRule(), checkoutChargesCard()]);

  return (
    <StoreFrame>
      <Suspense fallback={<RouteLoading />}>
        <CartBody rule={rule} chargesCard={chargesCard} />
      </Suspense>
    </StoreFrame>
  );
}

async function CartBody({
  rule,
  chargesCard,
}: {
  rule: Awaited<ReturnType<typeof getShippingRule>>;
  chargesCard: Awaited<ReturnType<typeof checkoutChargesCard>>;
}) {
  // Session RLS only — SessionChrome owns the single render getAuthUser().
  const [profile, { lines, quote }] = await Promise.all([
    getOwnProfileFromSession(),
    getCartFromSession(),
  ]);
  const savedAddresses = await loadSavedAddresses();
  const minimumCents = 19900;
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
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 py-6 md:px-10 lg:px-16">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 font-body text-label-sm uppercase">
        <Link href="/shop" className="text-on-surface-variant hover:text-primary">
          Shop
        </Link>
        <span className="text-outline" aria-hidden="true">
          /
        </span>
        <span className="text-primary">Bag</span>
      </nav>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-10">
        <section className="flex flex-col gap-5 rounded-xl bg-surface-low p-5 shadow-sm lg:col-span-7 lg:p-8">
          <header className="border-b border-primary/10 pb-4">
            <p className="font-body text-label-sm uppercase text-secondary">Bag</p>
            <h1 className="mt-1 font-display text-headline-md text-primary">Your bag</h1>
            <p className="mt-2 font-body text-xs text-on-surface-variant">
              Quantities are checked against the batch still on the shelf. Unavailable or low-stock
              lines must be adjusted or removed before checkout — quantities are never truncated
              silently.
            </p>
          </header>
          <DeliveryMeter quote={quote} rule={rule} />
          {lines.length === 0 ? (
            <div className="rounded-lg bg-surface p-5 shadow-sm">
              <h2 className="font-display text-headline-sm text-primary">The bag is empty</h2>
              <p className="mt-2 font-body text-body text-on-surface-variant">
                Browse the dispensary and add a formulation.
              </p>
              <Link href="/shop" className={`${primaryButton} mt-4`}>
                Browse the dispensary
              </Link>
            </div>
          ) : (
            <CartEditor lines={lines} lineIssues={gate.lineIssues} />
          )}
          <BagTotals
            quote={quote}
            minimumCents={minimumCents}
            gateMessage={!gate.canSubmit ? gate.blockingReason : null}
          />
        </section>
        <aside className="rounded-xl bg-surface-low p-5 shadow-sm lg:col-span-5 lg:p-7">
          <header className="border-b border-primary/10 pb-4">
            <p className="font-body text-label-sm uppercase text-secondary">Checkout</p>
            <h2 className="mt-1 font-display text-headline-sm text-primary">Delivery</h2>
            <p className="mt-2 font-body text-xs text-on-surface-variant">
              Apply a promo for a live quote. Place order stays disabled while the bag is below the
              ₹199 minimum or holds unavailable lines.
            </p>
          </header>
          <div className="mt-5">
            {lines.length > 0 && profile ? (
              <CheckoutForm
                defaultName={profile.full_name}
                chargesCard={chargesCard}
                quote={quote}
                lines={gateLines}
                minimumOrderCents={minimumCents}
                savedAddresses={savedAddresses}
              />
            ) : (
              <p className="font-body text-body text-on-surface-variant">
                Add a formulation before checkout.{" "}
                <Link href="/shop" className="text-primary">
                  Browse the dispensary.
                </Link>
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
