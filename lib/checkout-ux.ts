/**
 * Pure cart/checkout stock & promo UX guardrails (Phase 3 Wave 3E PR 3E.5).
 * Shared by Cart and Checkout so both pages use one source of truth.
 * Clean exports for the earthhitta test monitor (no DB / React).
 */

import { formatMoney } from "@/lib/money";

/** Default `store_settings.minimum_order_cents` (₹199). Qty 1–10 stays elsewhere. */
export const DEFAULT_MINIMUM_ORDER_CENTS = 19_900;

/** Cart line quantity bounds (matches `quantitySchema` / place_order). */
export const CART_QTY_MIN = 1;
export const CART_QTY_MAX = 10;

/**
 * SQL `place_order` / mapped `quote_amounts` post-discount floor copy
 * (see `mapDiscountError` in lib/discounts.ts).
 */
export const POST_DISCOUNT_MINIMUM_MESSAGE =
  "The order total after discount is below the minimum.";

export type CartLineIssueKind =
  | "unpublished"
  | "out_of_stock"
  | "insufficient_stock"
  | "invalid_quantity";

/** Minimal line shape for availability / stock evaluation. */
export interface CartLineForGate {
  id: string;
  name: string;
  quantity: number;
  stock: number;
  published: boolean;
}

export interface CartLineIssue {
  lineId: string;
  productName: string;
  kind: CartLineIssueKind;
  message: string;
  /** Present for out-of-stock / insufficient-stock (exact available count). */
  availableStock?: number;
}

export interface CheckoutGateInput {
  lines: CartLineForGate[];
  /** Merchandise subtotal in paise (pre-discount), matching place_order's floor check. */
  subtotalCents: number;
  /** Order total in paise after shipping, tax, and any discount. */
  totalCents: number;
  /** When a promo is applied, the post-discount total floor uses SQL-matching copy. */
  hasDiscount?: boolean;
  minimumOrderCents?: number;
}

export interface CheckoutGateResult {
  canSubmit: boolean;
  blockingReason: string | null;
  lineIssues: CartLineIssue[];
}

/**
 * SQL-matching merchandise minimum message from place_order:
 * `Minimum order is ₹%. Add ₹% more to continue.`
 */
export function minimumOrderBlockingMessage(
  subtotalCents: number,
  minimumCents: number = DEFAULT_MINIMUM_ORDER_CENTS,
): string {
  const remaining = Math.max(0, minimumCents - subtotalCents);
  return `Minimum order is ${formatMoney(minimumCents)}. Add ${formatMoney(remaining)} more to continue.`;
}

/**
 * Inspect each cart line for unpublished / OOS / low stock / invalid qty.
 * Never truncates quantity — insufficient stock surfaces the exact available count.
 */
export function evaluateCartLineIssues(lines: CartLineForGate[]): CartLineIssue[] {
  const issues: CartLineIssue[] = [];
  for (const line of lines) {
    const name = line.name?.trim() || "This formulation";
    if (!line.published) {
      issues.push({
        lineId: line.id,
        productName: name,
        kind: "unpublished",
        message: `${name} is no longer available`,
      });
      continue;
    }
    const stock = Number.isFinite(line.stock) ? Math.trunc(line.stock) : 0;
    if (stock <= 0) {
      issues.push({
        lineId: line.id,
        productName: name,
        kind: "out_of_stock",
        message: `${name} is out of stock`,
        availableStock: 0,
      });
      continue;
    }
    const quantity = Number.isFinite(line.quantity) ? Math.trunc(line.quantity) : 0;
    if (quantity < CART_QTY_MIN || quantity > CART_QTY_MAX) {
      issues.push({
        lineId: line.id,
        productName: name,
        kind: "invalid_quantity",
        message: `Quantity must be between ${CART_QTY_MIN} and ${CART_QTY_MAX}.`,
      });
      continue;
    }
    if (quantity > stock) {
      issues.push({
        lineId: line.id,
        productName: name,
        kind: "insufficient_stock",
        message: `${name} has only ${stock} left`,
        availableStock: stock,
      });
    }
  }
  return issues;
}

/**
 * Whether checkout / Razorpay init is allowed.
 * Blocks on empty bag, any line availability/stock issue, or below-minimum total.
 */
export function evaluateCheckoutGate(input: CheckoutGateInput): CheckoutGateResult {
  const minimum = input.minimumOrderCents ?? DEFAULT_MINIMUM_ORDER_CENTS;
  const lines = input.lines ?? [];
  if (lines.length === 0) {
    return {
      canSubmit: false,
      blockingReason: "Your bag is empty.",
      lineIssues: [],
    };
  }

  const lineIssues = evaluateCartLineIssues(lines);
  if (lineIssues.length > 0) {
    return {
      canSubmit: false,
      blockingReason: lineIssues[0]?.message ?? "Adjust or remove unavailable items to continue.",
      lineIssues,
    };
  }

  const subtotal = Number.isFinite(input.subtotalCents) ? Math.trunc(input.subtotalCents) : 0;
  const total = Number.isFinite(input.totalCents) ? Math.trunc(input.totalCents) : 0;
  const hasDiscount = Boolean(input.hasDiscount);

  // place_order enforces minimum_order_cents on merchandise subtotal first,
  // then again on the post-discount total when a code is applied.
  if (subtotal < minimum) {
    return {
      canSubmit: false,
      blockingReason: minimumOrderBlockingMessage(subtotal, minimum),
      lineIssues,
    };
  }
  if (hasDiscount && total < minimum) {
    return {
      canSubmit: false,
      blockingReason: POST_DISCOUNT_MINIMUM_MESSAGE,
      lineIssues,
    };
  }

  return {
    canSubmit: true,
    blockingReason: null,
    lineIssues,
  };
}
