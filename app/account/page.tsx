import Link from "next/link";
import { Suspense } from "react";
import { OrderCard } from "@/components/account/order-card";
import { RouteLoading } from "@/components/storefront/route-loading";
import { primaryButton } from "@/components/ui/forms";
import { formatMoney } from "@/lib/money";
import { listAccountOrdersFromSession, orderFigures } from "@/lib/queries/account";

export default function AccountPage() {
  return (
    <Suspense fallback={<RouteLoading label="Account" />}>
      <AccountHome />
    </Suspense>
  );
}

/**
 * Layout already verified the session (proxy + session profile). Avoid a second auth.getUser() here — under
 * Cache Components, the page segment does not share React cache() with the layout.
 * Order figures use the caller's orders only.
 */
async function AccountHome() {
  const orders = await listAccountOrdersFromSession();
  const figures = orderFigures(orders);
  const recent = orders.slice(0, 3);

  return (
    <div className="flex flex-col gap-8">
      <dl className="grid grid-cols-3 border border-outline-variant/80 bg-surface-low">
        <div className="border-r border-outline-variant/80 px-4 py-5">
          <dt className="font-body text-label uppercase text-secondary">Orders</dt>
          <dd className="mt-2 font-display text-headline-md text-primary">{figures.count}</dd>
        </div>
        <div className="border-r border-outline-variant/80 px-4 py-5">
          <dt className="font-body text-label uppercase text-secondary">Open</dt>
          <dd className="mt-2 font-display text-headline-md text-primary">{figures.open}</dd>
        </div>
        <div className="px-4 py-5">
          <dt className="font-body text-label uppercase text-secondary">Spent</dt>
          <dd className="mt-2 font-display text-headline-md text-primary">{formatMoney(figures.spentCents)}</dd>
        </div>
      </dl>

      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-headline-sm text-primary">Recent orders</h2>
          {orders.length > 0 ? (
            <Link href="/account/orders" className="font-body text-body text-primary underline-offset-4 hover:underline">
              All orders
            </Link>
          ) : null}
        </div>
        {recent.length === 0 ? (
          <div className="border border-outline-variant/80 bg-surface-low px-5 py-8">
            <p className="font-display text-headline-sm text-primary">Nothing dispatched yet</p>
            <p className="mt-2 max-w-md font-body text-body text-on-surface-variant">
              Orders placed from the shop are listed here, with the formulation and the amount paid.
            </p>
            <Link href="/shop" className={`${primaryButton} mt-6`}>
              Shop formulations
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {recent.map((order) => (
              <OrderCard key={order.id} order={order} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
