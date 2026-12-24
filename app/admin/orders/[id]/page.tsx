import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  adminOrderPaymentLabel,
  adminOrderPhoneLabel,
  adminOrderStatusLabel,
  adminShipmentStatusLabel,
  getAdminOrderDetail,
  parseAdminOrderId,
} from "@/app/admin/orders/detail";
import { getAdminOrderRefundNotes } from "@/app/admin/orders/refund-notes";
import { OrderRefundNotesLedger } from "@/components/admin/order-refund-notes";
import { OrderReturnConfirm } from "@/components/admin/order-return-confirm";
import { PrintPackSlipButton } from "@/components/admin/print-pack-slip";
import { formatOrderDate } from "@/components/account/order-card";
import { Photo } from "@/components/storefront/photo";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import { RouteLoading } from "@/components/storefront/route-loading";
import { quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import { formatMoney } from "@/lib/money";

export default function AdminOrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading label="Order" />}>
      <AdminOrderDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminOrderDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  await connection();
  await requireAdmin();
  const { id: rawId } = await params;
  if (!parseAdminOrderId(rawId)) {
    notFound();
  }
  const [{ notice }, order, refundNotes] = await Promise.all([
    searchParams,
    getAdminOrderDetail(rawId),
    getAdminOrderRefundNotes(rawId),
  ]);
  if (!order) {
    notFound();
  }

  const lead = order.items[0];
  const shipment = order.shipment;
  const isReturnNotice = Boolean(
    notice &&
      /return confirmed|restore stock|already marked returned|marked returned|shipped order|paid order can be marked/i.test(
        notice,
      ),
  );
  const returnNotice = isReturnNotice ? notice : undefined;
  const refundNotice = isReturnNotice ? undefined : notice;

  return (
    <div className="admin-pack-slip flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/admin/orders" className={`${quietButton}`}>
          Back to orders
        </Link>
        <PrintPackSlipButton />
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
        <div className="flex flex-col gap-5">
          <div className="relative h-80 overflow-hidden bg-surface-container print:hidden sm:h-[420px]">
            {lead?.image ? (
              <Photo src={lead.image} alt={lead.imageAlt ?? lead.name} sizes={IMAGE_SIZES.orderLead} preload />
            ) : null}
          </div>
          <ul className="flex flex-col gap-4">
            {order.items.map((item) => (
              <li key={item.id} className="grid grid-cols-[72px_1fr] gap-4 print:grid-cols-1">
                <div className="relative h-[72px] overflow-hidden bg-surface-container print:hidden">
                  {item.image ? <Photo src={item.image} alt={item.imageAlt ?? item.name} sizes={IMAGE_SIZES.orderThumb} /> : null}
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-4">
                    {item.slug ? (
                      <Link href={`/products/${item.slug}`} className="font-display text-headline-sm text-primary print:no-underline">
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
                  {item.summary ? <p className="font-body text-body text-on-surface print:hidden">{item.summary}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <aside className="flex flex-col gap-5">
          <section className="border border-outline-variant/80 bg-surface-low p-5">
            <p className="font-body text-label uppercase text-secondary">
              {adminOrderStatusLabel(order.status)} · {adminOrderPaymentLabel(order)}
              {order.returnedAt ? " · Returned" : ""}
            </p>
            <h2 className="mt-2 font-display text-headline-sm text-primary">{formatOrderDate(order.createdAt)}</h2>
            <p className="mt-2 font-body text-label-sm uppercase text-on-surface-variant">{order.id}</p>
            <p className="mt-2 font-body text-body text-on-surface">{order.email}</p>
            {order.returnedAt ? (
              <p className="mt-3 font-body text-label-sm uppercase tracking-wider text-secondary">
                Returned · {formatOrderDate(order.returnedAt)}
              </p>
            ) : null}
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
              {adminOrderPhoneLabel(order.phone)}
            </p>
          </section>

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
          </section>

          <section className="border border-outline-variant/80 bg-surface-low p-5">
            <h2 className="font-display text-headline-sm text-primary">Payment</h2>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 font-body text-body">
              <dt className="text-on-surface-variant">Status</dt>
              <dd>{adminOrderPaymentLabel(order)}</dd>
              <dt className="text-on-surface-variant">Razorpay order</dt>
              <dd className="break-all">{order.razorpayOrderId ?? "None"}</dd>
              <dt className="text-on-surface-variant">Razorpay payment</dt>
              <dd className="break-all">{order.razorpayPaymentId ?? "None"}</dd>
            </dl>
          </section>

          <section className="border border-outline-variant/80 bg-surface-low p-5">
            <h2 className="font-display text-headline-sm text-primary">Shipment</h2>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 font-body text-body">
              <dt className="text-on-surface-variant">Status</dt>
              <dd>{shipment ? adminShipmentStatusLabel(shipment.status) : "None"}</dd>
              <dt className="text-on-surface-variant">Courier</dt>
              <dd>{shipment?.courier?.trim() || "None"}</dd>
              <dt className="text-on-surface-variant">Airway bill</dt>
              <dd>{shipment?.awb?.trim() || "None"}</dd>
            </dl>
          </section>

          <OrderReturnConfirm
            orderId={order.id}
            paymentStatus={order.paymentStatus}
            returnedAt={order.returnedAt}
            shipmentStatus={shipment?.status}
            notice={returnNotice}
          />

          <OrderRefundNotesLedger orderId={order.id} notes={refundNotes} notice={refundNotice} />
        </aside>
      </div>
    </div>
  );
}
