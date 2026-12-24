const ORDER_STATUS_LABELS = {
  placed: "Placed",
  fulfilled: "Fulfilled",
  cancelled: "Cancelled",
  expired: "Expired",
} as const;

/** Matches cancel_order: pre-booking queued/failed with null awb is non-blocking. */
const NON_BLOCKING_SHIPMENT_STATUSES = new Set(["queued", "failed"]);

export type AccountShipmentTracking = {
  status: string;
  courier: string | null;
  awb: string | null;
};

/** Owner-only return window from get_own_order_return_window (never last_error / label_url). */
export type AccountOrderReturnWindow = {
  shipmentStatus: string | null;
  deliveredAt: string | null;
};

export function orderFigures(orders: { status: string; totalCents: number }[]) {
  const active = orders.filter((order) => order.status !== "cancelled");
  return {
    count: orders.length,
    open: orders.filter((order) => order.status === "placed").length,
    spentCents: active.reduce((sum, order) => sum + order.totalCents, 0),
  };
}

export function awaitingPayment(paymentStatus: string, razorpayOrderId: string | null): boolean {
  return paymentStatus === "unpaid" && Boolean(razorpayOrderId);
}

export function paymentLabel(order: { paymentStatus: string; awaitingRazorpay: boolean }): string {
  if (order.paymentStatus === "paid") {
    return "Paid";
  }
  if (order.paymentStatus === "failed") {
    return "Failed";
  }
  if (order.awaitingRazorpay) {
    return "Unpaid, waiting for Razorpay";
  }
  return "Unpaid";
}

export function orderStatusLabel(status: string): string {
  if (status in ORDER_STATUS_LABELS) {
    return ORDER_STATUS_LABELS[status as keyof typeof ORDER_STATUS_LABELS];
  }
  return status;
}

export function shownPhone(phone: string | null | undefined): string {
  if (!phone?.trim()) {
    return "No phone";
  }
  return phone;
}

export function orderIsPlaced(status: string): boolean {
  return status === "placed";
}

/** True when cancel_order would refuse because of a blocking shipment. */
export function shipmentBlocksCancel(shipment: AccountShipmentTracking | null | undefined): boolean {
  if (!shipment) {
    return false;
  }
  if (shipment.awb?.trim()) {
    return true;
  }
  return !NON_BLOCKING_SHIPMENT_STATUSES.has(shipment.status);
}

/**
 * Account Cancel visibility — same rules as live cancel_order:
 * placed, not paid, and no blocking shipment (queued/failed + null awb is allowed).
 */
export function canCancelAccountOrder(
  order: { status: string; paymentStatus: string },
  shipment: AccountShipmentTracking | null | undefined,
): boolean {
  if (order.status !== "placed") {
    return false;
  }
  if (order.paymentStatus === "paid") {
    return false;
  }
  return !shipmentBlocksCancel(shipment);
}

export function latestDeliveryOrder<T extends { status: string }>(orders: T[]): T | undefined {
  return orders.find((order) => order.status !== "cancelled") ?? orders[0];
}

export function keptFormulations<T extends { slug: string | null; name: string }>(
  orders: { status: string; items: T[] }[],
): T[] {
  const kept = new Map<string, T>();
  for (const order of orders) {
    if (order.status === "cancelled") {
      continue;
    }
    for (const item of order.items) {
      const key = item.slug ?? item.name;
      if (!kept.has(key)) {
        kept.set(key, item);
      }
    }
  }
  return [...kept.values()];
}
