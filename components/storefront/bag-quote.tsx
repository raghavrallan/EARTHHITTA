import { formatMoney } from "@/lib/money";
import type { Quote, ShippingRule } from "@/lib/queries/commerce";

interface DeliveryMeterProps {
  quote: Quote;
  rule: ShippingRule;
}

export function minimumOrderNote(subtotalCents: number, minimumCents: number): string | null {
  if (subtotalCents >= minimumCents) {
    return null;
  }
  const remaining = minimumCents - subtotalCents;
  // Match place_order SQL: "Minimum order is ₹%. Add ₹% more to continue."
  return `Minimum order is ${formatMoney(minimumCents)}. Add ${formatMoney(remaining)} more to continue.`;
}

export function deliveryNote(quote: Quote, rule: ShippingRule): string {
  if (quote.subtotalCents <= 0) {
    if (rule.thresholdCents <= 0) {
      return "Delivery is free.";
    }
    return `Delivery is ${formatMoney(rule.flatCents)} until the bag reaches ${formatMoney(rule.thresholdCents)}.`;
  }
  if (quote.shippingCents === 0) {
    return "Delivery is free on this bag.";
  }
  const remaining = Math.max(0, rule.thresholdCents - quote.subtotalCents);
  if (remaining > 0) {
    return `Add ${formatMoney(remaining)} for free delivery. Until then, delivery is ${formatMoney(quote.shippingCents)}.`;
  }
  return `Delivery is ${formatMoney(quote.shippingCents)}.`;
}

export function DeliveryMeter({ quote, rule }: DeliveryMeterProps) {
  const capped =
    rule.thresholdCents <= 0
      ? quote.subtotalCents
      : Math.min(Math.max(quote.subtotalCents, 0), rule.thresholdCents);
  const progress =
    quote.subtotalCents > 0 && quote.shippingCents === 0
      ? 100
      : rule.thresholdCents <= 0
        ? 0
        : Math.round((capped / rule.thresholdCents) * 100);
  const note = deliveryNote(quote, rule);

  return (
    <div className="rounded-lg bg-surface-container p-4">
      <p className="font-body text-xs text-primary">{note}</p>
      <div
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-high"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={Math.max(rule.thresholdCents, 0)}
        aria-valuenow={capped}
        aria-label="Progress toward free delivery"
      >
        <div className="h-full rounded-full bg-primary-container" style={{ width: `${progress}%` }} />
      </div>
      <div className="mt-2 flex items-center justify-between font-body text-xs tabular-nums text-on-surface-variant">
        <span>{formatMoney(quote.subtotalCents)}</span>
        <span>Free delivery at {formatMoney(rule.thresholdCents)}</span>
      </div>
    </div>
  );
}

export function BagTotals({
  quote,
  minimumCents,
  discountCents = 0,
  discountCode,
  gateMessage,
}: {
  quote: Quote;
  minimumCents?: number;
  discountCents?: number;
  discountCode?: string | null;
  /** Optional checkout/cart gate blocker (stock, promo floor, etc.). */
  gateMessage?: string | null;
}) {
  const count = quote.itemCount === 1 ? "1 item" : `${quote.itemCount} items`;
  const minimum = minimumCents ?? 19900;
  const belowMinimum = quote.subtotalCents < minimum;
  const minNote = belowMinimum ? minimumOrderNote(quote.subtotalCents, minimum) : null;
  const showDiscount = discountCents > 0;
  const rows: Array<[string, number, "plain" | "discount"]> = [
    ["Subtotal", quote.subtotalCents, "plain"],
  ];
  if (showDiscount) {
    rows.push([
      discountCode ? `Discount (${discountCode})` : "Discount",
      discountCents,
      "discount",
    ]);
  }
  rows.push(["Delivery", quote.shippingCents, "plain"], ["Tax", quote.taxCents, "plain"]);

  return (
    <div className="flex flex-col gap-3">
      {minNote ? (
        <div className="rounded-lg bg-tertiary-container p-3">
          <p className="font-body text-xs text-on-tertiary-container">{minNote}</p>
        </div>
      ) : null}
      {gateMessage && gateMessage !== minNote ? (
        <div className="rounded-lg bg-tertiary-container p-3">
          <p className="font-body text-xs text-on-tertiary-container">{gateMessage}</p>
        </div>
      ) : null}
      <div className="rounded-lg bg-surface p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-primary/10 pb-3">
          <h2 className="font-body text-label uppercase text-primary">Quote</h2>
          <span className="font-body text-label-sm text-secondary">{count}</span>
        </div>
        <dl className="mt-3 flex flex-col gap-2 font-body text-body">
          {rows.map(([label, cents, tone]) => (
            <div key={label} className="flex items-baseline justify-between gap-4">
              <dt className="text-on-surface-variant">{label}</dt>
              <dd
                className={`tabular-nums ${tone === "discount" ? "text-secondary" : "text-primary"}`}
              >
                {tone === "discount" ? `−${formatMoney(cents)}` : formatMoney(cents)}
              </dd>
            </div>
          ))}
          <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-primary/10 pt-3">
            <dt className="font-display text-headline-sm text-primary">Total</dt>
            <dd className="font-display text-headline-md tabular-nums text-primary">
              {formatMoney(quote.totalCents)}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
