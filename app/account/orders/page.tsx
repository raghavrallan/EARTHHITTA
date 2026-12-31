import Link from "next/link";
import { Suspense } from "react";
import { OrderCard } from "@/components/account/order-card";
import { RouteLoading } from "@/components/storefront/route-loading";
import { primaryButton } from "@/components/ui/forms";
import { listAccountOrdersFromSession } from "@/lib/queries/account";

export default function OrdersPage() {
  return (
    <Suspense fallback={<RouteLoading label="Orders" />}>
      <Orders />
    </Suspense>
  );
}

/** Layout already verified the session (proxy + session RLS profile) — avoid a second auth.getUser() in this segment. */
async function Orders() {
  const orders = await listAccountOrdersFromSession();

  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-display text-headline-sm text-primary">Orders</h2>
      {orders.length === 0 ? (
        <div className="border border-outline-variant/80 bg-surface-low px-5 py-8">
          <p className="font-body text-body text-on-surface-variant">You have not placed an order.</p>
          <Link href="/shop" className={`${primaryButton} mt-6`}>
            Shop formulations
          </Link>
        </div>
      ) : (
        orders.map((order) => <OrderCard key={order.id} order={order} />)
      )}
    </div>
  );
}
