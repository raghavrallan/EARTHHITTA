import Link from "next/link";
import { Photo } from "@/components/storefront/photo";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import { orderStatusLabel, paymentLabel } from "@/lib/account";
import { formatMoney } from "@/lib/money";
import type { AccountOrder } from "@/lib/queries/account";
import { orderDetailLinkLabel, productCardLinkLabel } from "@/lib/storefront-a11y";

export function formatOrderDate(value: string) {
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function OrderCard({ order }: { order: AccountOrder }) {
  const lead = order.items[0];
  const shipmentLine = order.shipment
    ? [order.shipment.status, order.shipment.courier?.trim() || null, order.shipment.awb?.trim() || null]
        .filter(Boolean)
        .join(" · ")
    : null;

  return (
    <article className="grid gap-4 border border-outline-variant/80 bg-surface-low p-4 sm:grid-cols-[112px_1fr] sm:p-5">
      <div className="relative h-28 overflow-hidden bg-surface-container sm:h-full sm:min-h-28">
        {lead?.image ? (
          <Photo src={lead.image} alt={lead.imageAlt ?? lead.name} sizes={IMAGE_SIZES.cartThumb} />
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <Link
            href={`/account/orders/${order.id}`}
            aria-label={orderDetailLinkLabel(order.id.slice(0, 8))}
            className="font-display text-headline-sm text-primary"
          >
            {formatOrderDate(order.createdAt)}
          </Link>
          <p className="font-body text-title text-primary">{formatMoney(order.totalCents)}</p>
        </div>
        <p className="font-body text-label uppercase text-secondary">
          {orderStatusLabel(order.status)} · {paymentLabel(order)}
        </p>
        {shipmentLine ? (
          <p className="font-body text-label-sm uppercase text-on-surface-variant">{shipmentLine}</p>
        ) : null}
        <ul className="flex flex-col gap-1">
          {order.items.map((item) => (
            <li key={`${item.name}-${item.unitPriceCents}`} className="flex justify-between gap-4 font-body text-body">
              {item.slug ? (
                <Link
                  href={`/products/${item.slug}`}
                  aria-label={productCardLinkLabel(item.name)}
                  className="text-on-surface"
                >
                  {item.name} × {item.quantity}
                </Link>
              ) : (
                <span>
                  {item.name} × {item.quantity}
                </span>
              )}
              <span className="text-on-surface-variant">{formatMoney(item.unitPriceCents * item.quantity)}</span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}
