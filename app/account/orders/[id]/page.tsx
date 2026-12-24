import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { formatOrderDate, OrderCard } from "@/components/account/order-card";
import { PayAgainButton } from "@/components/account/pay-again-button";
import { ReturnRequestPanel } from "@/components/account/return-request-panel";
import { RouteLoading } from "@/components/storefront/route-loading";
import { CancelOrderButton } from "@/components/storefront/cancel-order";
import { Photo } from "@/components/storefront/photo";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import {
  canCancelAccountOrder,
  orderStatusLabel,
  paymentLabel,
  shownPhone,
} from "@/lib/account";
import { requireProfile } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { isOrderPayAgainEligible, payAgainRemainingMinutes } from "@/lib/payments/pay-again";
import {
  getAccountOrder,
  getAccountOrderReturnWindow,
  listAccountOrders,
  listAccountReturnRequestsForOrder,
} from "@/lib/queries/account";

export default function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading label="Order" />}>
      <Order params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Order({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const profile = await requireProfile("/account/orders");
  const { id } = await params;
  const { notice } = await searchParams;
  const [order, orders, returnRequests, returnWindow] = await Promise.all([
    getAccountOrder(profile.id, id),
    listAccountOrders(profile.id),
    listAccountReturnRequestsForOrder(profile.id, id),
    getAccountOrderReturnWindow(profile.id, id),
  ]);
  if (!order) {
    notFound();
  }
  const others = orders.filter((row) => row.id !== order.id);
  const lead = order.items[0];
  const showCancel = canCancelAccountOrder(order, order.shipment);
  const now = new Date();
  const showPayAgain = isOrderPayAgainEligible(
    {
      status: order.status,
      paymentStatus: order.paymentStatus,
      expiredAt: order.expiredAt,
      createdAt: order.createdAt,
    },
    now,
  );
  const payAgainMinutesLeft = payAgainRemainingMinutes({ createdAt: order.createdAt }, now);

  return (
    <div className="flex flex-col gap-10">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
        <div className="flex flex-col gap-5">
          <div className="relative h-80 overflow-hidden bg-surface-container sm:h-[420px]">
            {lead?.image ? <Photo src={lead.image} alt={lead.imageAlt ?? lead.name} sizes={IMAGE_SIZES.orderLead} preload /> : null}
          </div>
          <ul className="flex flex-col gap-4">
            {order.items.map((item) => (
              <li key={`${item.name}-${item.unitPriceCents}`} className="grid grid-cols-[72px_1fr] gap-4">
                <div className="relative h-[72px] overflow-hidden bg-surface-container">
                  {item.image ? <Photo src={item.image} alt={item.imageAlt ?? item.name} sizes={IMAGE_SIZES.orderThumb} /> : null}
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-4">
                    {item.slug ? (
                      <Link href={`/products/${item.slug}`} className="font-display text-headline-sm text-primary">
                        {item.name}
                      </Link>
                    ) : (
                      <p className="font-display text-headline-sm text-primary">{item.name}</p>
                    )}
                    <p className="font-body text-body text-on-surface-variant">{formatMoney(item.unitPriceCents * item.quantity)}</p>
                  </div>
                  <p className="font-body text-body text-on-surface-variant">
                    {formatMoney(item.unitPriceCents)} × {item.quantity}
                  </p>
                  {item.summary ? <p className="font-body text-body text-on-surface">{item.summary}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <aside className="flex flex-col gap-5">
          <section className="border border-outline-variant/80 bg-surface-low p-5">
            <p className="font-body text-label uppercase text-secondary">
              {orderStatusLabel(order.status)} · {paymentLabel(order)}
            </p>
            <h2 className="mt-2 font-display text-headline-sm text-primary">{formatOrderDate(order.createdAt)}</h2>
            <p className="mt-2 font-body text-label-sm uppercase text-on-surface-variant">{order.id.slice(0, 8)}</p>
          </section>
          <section className="border border-outline-variant/80 bg-surface-low p-5">
            <h2 className="font-display text-headline-sm text-primary">Delivery</h2>
            <p className="mt-3 font-body text-body text-on-surface">
              {order.fullName}
              <br />
              {order.line1}
              <br />
              {order.city}, {order.region} {order.postalCode}
              <br />
              {order.country}
              <br />
              {shownPhone(order.phone)}
            </p>
          </section>
          {order.shipment ? (
            <section className="border border-outline-variant/80 bg-surface-low p-5">
              <h2 className="font-display text-headline-sm text-primary">Shipment</h2>
              <dl className="mt-3 grid grid-cols-2 gap-y-2 font-body text-body">
                <dt className="text-on-surface-variant">Status</dt>
                <dd className="text-right capitalize text-on-surface">{order.shipment.status}</dd>
                <dt className="text-on-surface-variant">Courier</dt>
                <dd className="text-right text-on-surface">{order.shipment.courier?.trim() || "—"}</dd>
                <dt className="text-on-surface-variant">Airway bill</dt>
                <dd className="text-right text-on-surface">{order.shipment.awb?.trim() || "—"}</dd>
              </dl>
            </section>
          ) : null}
          <section className="border border-outline-variant/80 bg-surface-low p-5">
            <h2 className="font-display text-headline-sm text-primary">Amount</h2>
            <dl className="mt-3 grid grid-cols-2 gap-y-2 font-body text-body">
              <dt className="text-on-surface-variant">Subtotal</dt>
              <dd className="text-right">{formatMoney(order.subtotalCents)}</dd>
              <dt className="text-on-surface-variant">Delivery</dt>
              <dd className="text-right">{formatMoney(order.shippingCents)}</dd>
              <dt className="text-on-surface-variant">Tax</dt>
              <dd className="text-right">{formatMoney(order.taxCents)}</dd>
              <dt className="text-primary">Total</dt>
              <dd className="text-right font-body text-title text-primary">{formatMoney(order.totalCents)}</dd>
            </dl>
            {showPayAgain ? (
              <PayAgainButton
                orderId={order.id}
                orderRef={order.id.slice(0, 8)}
                initialRemainingMinutes={payAgainMinutesLeft}
              />
            ) : null}
            {showCancel ? (
              <div className="mt-5">
                <CancelOrderButton orderId={order.id} orderRef={order.id.slice(0, 8)} />
              </div>
            ) : null}
          </section>
          <ReturnRequestPanel
            orderId={order.id}
            paymentStatus={order.paymentStatus}
            returnedAt={order.returnedAt}
            shipmentStatus={returnWindow.shipmentStatus ?? order.shipment?.status}
            deliveredAt={returnWindow.deliveredAt}
            requests={returnRequests}
            notice={notice}
          />
        </aside>
      </div>

      {others.length > 0 ? (
        <section className="flex flex-col gap-4">
          <h2 className="font-display text-headline-sm text-primary">Other orders</h2>
          {others.map((row) => (
            <OrderCard key={row.id} order={row} />
          ))}
        </section>
      ) : (
        <p className="font-body text-body text-on-surface-variant">
          <Link href="/shop" className="text-primary underline-offset-4 hover:underline">
            Shop formulations
          </Link>
        </p>
      )}
    </div>
  );
}
