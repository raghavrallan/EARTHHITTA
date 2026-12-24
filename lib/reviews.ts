/** Pure helpers for verified-buyer reviews (storefront + admin desk). */

export type ReviewOrderSnapshot = {
  id: string;
  status: string;
  payment_status: string;
  product_ids: string[];
};

export type ReviewOrderContext = {
  orderId: string;
  orderStatus: string;
  paymentStatus: string;
  verifiedBuyer: boolean;
};

export function isVerifiedBuyerOrder(order: {
  status: string;
  payment_status: string;
}): boolean {
  return order.payment_status === "paid" && order.status !== "cancelled";
}

/** Prefer a paid non-cancelled order that contains the product; else the newest matching order. */
export function pickReviewOrderContext(
  orders: ReviewOrderSnapshot[],
  productId: string,
): ReviewOrderContext | null {
  const matching = orders.filter((order) => order.product_ids.includes(productId));
  if (matching.length === 0) {
    return null;
  }
  const verified = matching.find((order) => isVerifiedBuyerOrder(order));
  const chosen = verified ?? matching[0];
  return {
    orderId: chosen.id,
    orderStatus: chosen.status,
    paymentStatus: chosen.payment_status,
    verifiedBuyer: isVerifiedBuyerOrder(chosen),
  };
}

export function shortOrderId(orderId: string): string {
  const trimmed = orderId.trim();
  if (trimmed.length <= 8) {
    return trimmed;
  }
  return trimmed.slice(0, 8);
}

export function formatReviewPaymentStatus(paymentStatus: string): string {
  if (!paymentStatus) {
    return "";
  }
  return paymentStatus.charAt(0).toUpperCase() + paymentStatus.slice(1);
}

export function formatReviewOrderStatus(status: string): string {
  if (!status) {
    return "";
  }
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function mapListReviewRow(row: {
  id: string;
  reviewer?: string | null;
  rating: number;
  location?: string | null;
  body: string;
  verified_buyer?: boolean | null;
}): {
  id: string;
  reviewer: string;
  rating: number;
  location: string;
  body: string;
  verifiedBuyer: boolean;
} {
  return {
    id: row.id,
    reviewer: row.reviewer ?? "",
    rating: row.rating,
    location: row.location ?? "",
    body: row.body,
    verifiedBuyer: Boolean(row.verified_buyer),
  };
}

