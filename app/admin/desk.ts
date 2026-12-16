const dayPattern = /^\d{4}-\d{2}-\d{2}$/;

const NON_BLOCKING_SHIPMENT_STATUSES = new Set(["queued", "failed"]);

/**
 * True only for a real UTC calendar day `YYYY-MM-DD` (rejects `2026-13-40`, `2026-02-30`).
 * Shared with orders desk date filters (PR #23 / `ordersDateWindow`); keep name and signature identical.
 */
export function isCalendarDate(s: string): boolean {
  if (!dayPattern.test(s)) {
    return false;
  }
  const [yearText, monthText, dayText] = s.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Valid calendar day, or undefined when blank/invalid (treated as unset). */
export function dayParam(value: string | undefined): string | undefined {
  return value && isCalendarDate(value) ? value : undefined;
}

export function matchesQuery(q: string | undefined, fields: Array<string | null | undefined>): boolean {
  const needle = (q ?? "").trim().toLowerCase();
  if (!needle) {
    return true;
  }
  return fields.some((field) => (field ?? "").toLowerCase().includes(needle));
}

export function withQuery(path: string, query: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value) {
      params.set(key, value);
    }
  }
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

export function dashboardRange(params: { from?: string; to?: string }, today: Date): { from: string; to: string } {
  const toDefault = today.toISOString().slice(0, 10);
  const startDefault = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const to = dayParam(params.to) ?? toDefault;
  const from = dayParam(params.from) ?? startDefault;
  return { from, to };
}

export function windowBounds(from: string, to: string): { start: string; end: string } {
  return {
    start: new Date(`${from}T00:00:00.000Z`).toISOString(),
    end: new Date(`${to}T23:59:59.999Z`).toISOString(),
  };
}

export function previousWindow(from: string, to: string): { from: string; to: string } | null {
  if (!isCalendarDate(from) || !isCalendarDate(to) || from > to) {
    return null;
  }
  const fromMs = new Date(`${from}T00:00:00.000Z`).getTime();
  const toMs = new Date(`${to}T00:00:00.000Z`).getTime();
  const length = Math.round((toMs - fromMs) / 86_400_000) + 1;
  const prevTo = shiftDay(from, -1);
  const prevFrom = shiftDay(prevTo, -(length - 1));
  return { from: prevFrom, to: prevTo };
}

/**
 * Paid revenue / spend / unitsSold predicate used by the desk.
 * Requires payment_status = paid (same paid flag as fulfill_order / bookShipment / webhook)
 * and status <> cancelled (phase-1 B4; matches the desk feature fixtures).
 */
export function isPaidRevenueOrder(order: {
  status?: string;
  payment_status?: string | null;
}): boolean {
  return order.status !== "cancelled" && order.payment_status === "paid";
}

export function dashboardFigures(
  orders: { status: string; total_cents: number; payment_status?: string | null }[],
) {
  const active = orders.filter((order) => order.status !== "cancelled");
  const paid = orders.filter(isPaidRevenueOrder);
  const revenue = paid.reduce((sum, order) => sum + order.total_cents, 0);
  const average = paid.length === 0 ? 0 : Math.round(revenue / paid.length);
  const placed = orders.filter((order) => order.status === "placed").length;
  const awaitingPayment = orders.filter(
    (order) => order.status === "placed" && order.payment_status !== "paid",
  ).length;
  return {
    activeCount: active.length,
    paidCount: paid.length,
    revenue,
    average,
    placed,
    awaitingPayment,
  };
}

export function atOrUnderStock<T extends { stock: number }>(products: T[], threshold: number): T[] {
  return products.filter((product) => product.stock <= threshold);
}

export function orderStatusParam(status: string | undefined): "" | "placed" | "fulfilled" | "cancelled" {
  if (status === "placed" || status === "fulfilled" || status === "cancelled") {
    return status;
  }
  return "";
}

export interface CustomerOrderStats {
  hasOrder: boolean;
  phone: string | null;
  lastOrder: string | null;
  orderCount: number;
  spentCents: number;
}

export function customerOrderStats(
  orders: {
    user_id: string | null;
    phone: string | null;
    created_at: string;
    status: string;
    total_cents: number;
    payment_status?: string | null;
  }[],
): Map<string, CustomerOrderStats> {
  const map = new Map<string, CustomerOrderStats>();
  const sorted = [...orders].sort((left, right) => right.created_at.localeCompare(left.created_at));
  for (const order of sorted) {
    // Skip orders with NULL user_id (deleted users) - admin-only, not aggregated
    if (!order.user_id) continue;

    const current = map.get(order.user_id) ?? {
      hasOrder: false,
      phone: null,
      lastOrder: null,
      orderCount: 0,
      spentCents: 0,
    };
    if (!current.hasOrder) {
      current.hasOrder = true;
      current.phone = order.phone;
      current.lastOrder = order.created_at.slice(0, 10);
    }
    if (order.status !== "cancelled") {
      current.orderCount += 1;
    }
    if (isPaidRevenueOrder(order)) {
      current.spentCents += order.total_cents;
    }
    map.set(order.user_id, current);
  }
  return map;
}

export function customerPhoneLabel(row: CustomerOrderStats | undefined): string {
  if (!row?.hasOrder) {
    return "No order";
  }
  const phone = row.phone?.trim();
  return phone ? phone : "No phone";
}

export function unitsSold(
  orders: { id: string; status: string; payment_status?: string | null }[],
  items: { product_id: string | null; quantity: number; order_id: string }[],
): Map<string, number> {
  const paidOrders = new Set(orders.filter(isPaidRevenueOrder).map((order) => order.id));
  const sold = new Map<string, number>();
  for (const item of items) {
    if (!item.product_id || !paidOrders.has(item.order_id)) {
      continue;
    }
    sold.set(item.product_id, (sold.get(item.product_id) ?? 0) + item.quantity);
  }
  return sold;
}

export function roleChangeAllowed(actorId: string, targetId: string): boolean {
  return actorId !== targetId;
}

export interface DeskShipment {
  status: string | null | undefined;
  awb: string | null | undefined;
}

/** Option (b): non-blocking only when awb is null and status is queued or failed. */
export function shipmentIsBlocking(shipment: DeskShipment | null | undefined): boolean {
  if (!shipment) {
    return false;
  }
  const awb = shipment.awb?.trim();
  if (awb) {
    return true;
  }
  return !NON_BLOCKING_SHIPMENT_STATUSES.has(shipment.status ?? "");
}

export function canFulfillOrder(order: { status: string; payment_status: string }): boolean {
  return order.status === "placed" && order.payment_status === "paid";
}

export function canCancelOrder(
  order: { status: string; payment_status: string },
  shipment: DeskShipment | null | undefined,
): boolean {
  if (order.status !== "placed") {
    return false;
  }
  if (order.payment_status === "paid") {
    return false;
  }
  return !shipmentIsBlocking(shipment);
}

export function canQueueShipment(order: { status: string; payment_status: string }): boolean {
  return order.status === "placed" && order.payment_status === "paid";
}

export function shipmentDeskLabel(shipment: DeskShipment | null | undefined): string {
  if (!shipment) {
    return "None";
  }
  const awb = shipment.awb?.trim();
  if (awb) {
    return awb;
  }
  const status = (shipment.status ?? "").trim();
  if (!status) {
    return "None";
  }
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function orderActionNotice(path: "/admin/orders", message: string): string {
  return `${path}?notice=${encodeURIComponent(message)}`;
}

export function mapOrderActionError(message: string): string {
  const text = message.trim();
  if (/only a paid order can be fulfilled/i.test(text)) {
    return "Only a paid placed order can be fulfilled.";
  }
  if (/only a placed order can be fulfilled/i.test(text)) {
    return "Only a placed order can be fulfilled.";
  }
  if (/paid and cannot be cancelled/i.test(text)) {
    return "Paid orders cannot be cancelled from the desk.";
  }
  if (/has a shipment and cannot be cancelled/i.test(text)) {
    return "This order has a courier shipment and cannot be cancelled.";
  }
  if (/only a placed order can be cancelled/i.test(text)) {
    return "Only a placed order can be cancelled.";
  }
  if (/sign in to cancel/i.test(text)) {
    return "Sign in to cancel an order.";
  }
  if (/order not found/i.test(text)) {
    return "That order was not found.";
  }
  if (/only an administrator can fulfill/i.test(text)) {
    return "Only an administrator can fulfill an order.";
  }
  return "The order could not be updated.";
}

export function mapQueueShipmentError(message: string): string {
  const text = message.trim();
  if (/phone/i.test(text) && /digit|invalid|length|long/i.test(text)) {
    return "Enter a phone number with at least 10 digits.";
  }
  if (/not found|no rows|pgrst116/i.test(text)) {
    return "That order was not found.";
  }
  if (/permission|rls|policy|jwt|unauthorized/i.test(text)) {
    return "The shipment could not be queued.";
  }
  if (/already|duplicate|unique/i.test(text)) {
    return "A shipment is already queued for this order.";
  }
  return "The shipment could not be queued.";
}

export function journalPublishedAt(input: {
  published: boolean;
  wasPublished: boolean;
  previousPublishedAt: string | null;
  nowIso: string;
}): string | null {
  if (!input.published) {
    return null;
  }
  if (input.wasPublished && input.previousPublishedAt) {
    return input.previousPublishedAt;
  }
  return input.nowIso;
}

function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
