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

export function shownPhone(phone: string | null | undefined): string {
  if (!phone?.trim()) {
    return "No phone";
  }
  return phone;
}

export function orderIsPlaced(status: string): boolean {
  return status === "placed";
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
