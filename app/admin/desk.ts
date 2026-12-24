import { z } from "zod";

const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const formulaRiskPattern = /^[=+\-@\t\r]/;

/** Desk search `q`: trim, cap length; odd/oversized input becomes empty (no throw). */
export const deskSearchQSchema = z
  .string()
  .max(200)
  .transform((value) => value.trim())
  .catch("");

export function parseDeskSearchQ(raw: string | null | undefined): string {
  return deskSearchQSchema.parse(raw ?? "");
}

const NON_BLOCKING_SHIPMENT_STATUSES = new Set(["queued", "failed"]);

/**
 * Fixed India Standard Time offset (Asia/Kolkata has no DST).
 * Civil reporting days on the desk use this zone (Phase 3 PR 3F.4 / ADMIN_ROADMAP 1.14).
 */
export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** IANA zone for desk date filters and daily revenue bars. */
export const DESK_REPORTING_TIME_ZONE = "Asia/Kolkata";

/**
 * True only for a real Gregorian calendar day `YYYY-MM-DD` (rejects `2026-13-40`, `2026-02-30`).
 * Shared with orders desk date filters (PR #23 / `ordersDateWindow`); keep name and signature identical.
 * The string is a civil date (interpreted in Asia/Kolkata by the bounds helpers), not a UTC instant.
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

/**
 * Civil `YYYY-MM-DD` in Asia/Kolkata for an instant (ISO string or Date).
 * An order at 01:00 IST (`19:30Z` on the prior UTC day) returns the IST calendar day.
 */
export function istCalendarDay(instant: Date | string): string {
  const date = typeof instant === "string" ? new Date(instant) : instant;
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  // Fixed +05:30: shift then read the UTC Y-M-D (avoids host-local Date getters).
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Inclusive start of an IST civil day as a UTC ISO string (`…T18:30:00.000Z` prior UTC day). */
export function istDayStartIso(day: string): string {
  return new Date(`${day}T00:00:00.000+05:30`).toISOString();
}

/** Inclusive end of an IST civil day as a UTC ISO string (`…T18:29:59.999Z` same UTC day). */
export function istDayEndIso(day: string): string {
  return new Date(`${day}T23:59:59.999+05:30`).toISOString();
}

export function matchesQuery(q: string | undefined, fields: Array<string | null | undefined>): boolean {
  const needle = parseDeskSearchQ(q).toLowerCase();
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
  const toDefault = istCalendarDay(today);
  const startDefault = shiftDay(toDefault, -29);
  const to = dayParam(params.to) ?? toDefault;
  const from = dayParam(params.from) ?? startDefault;
  return { from, to };
}

const orderStatusSchema = z.enum(["placed", "fulfilled", "cancelled", "expired"]);

export type OrdersDeskStatus = "" | z.infer<typeof orderStatusSchema>;

/** Parse orders desk query params with zod; odd values become clean unset defaults (never throws). */
export function parseOrdersDeskQuery(input: {
  q?: string | null;
  status?: string | null;
  from?: string | null;
  to?: string | null;
}): {
  q: string;
  status: OrdersDeskStatus;
  from: string | undefined;
  to: string | undefined;
} {
  const q = parseDeskSearchQ(input.q);
  return {
    q,
    status: orderStatusParam(input.status ?? undefined),
    from: dayParam(input.from ?? undefined),
    to: dayParam(input.to ?? undefined),
  };
}

/** Orders desk date window: each end is optional (blank = open on that side). */
export type OrdersDateWindow = { from?: string; to?: string };

/**
 * Orders desk date window. An invalid or unparseable day counts as blank for that end only;
 * the other end still applies. Returns null only when both ends are blank/invalid (no date limit).
 * When both ends are valid and from > to, the ends are swapped.
 */
export function ordersDateWindow(params: { from: string; to: string }): { from: string; to: string } | null;
export function ordersDateWindow(params: { from?: string; to?: string }): OrdersDateWindow | null;
export function ordersDateWindow(params: { from?: string; to?: string }): OrdersDateWindow | null {
  const from = dayParam(params.from);
  const to = dayParam(params.to);
  if (!from && !to) {
    return null;
  }
  if (from && to) {
    return from <= to ? { from, to } : { from: to, to: from };
  }
  return { ...(from ? { from } : {}), ...(to ? { to } : {}) };
}

/**
 * Inclusive Asia/Kolkata (IST) day bounds for whichever ends the window has.
 * `from` → start of that IST civil day; `to` → end of that IST civil day (same as `windowBounds`).
 */
export function ordersDateIsoBounds(window: OrdersDateWindow): { start?: string; end?: string } {
  return {
    ...(window.from ? { start: istDayStartIso(window.from) } : {}),
    ...(window.to ? { end: istDayEndIso(window.to) } : {}),
  };
}

type CreatedAtFilterQuery<T> = {
  gte: (column: "created_at", value: string) => T;
  lte: (column: "created_at", value: string) => T;
};

/**
 * Apply the orders date window to a PostgREST query. Shared by the orders page and CSV export
 * so the list and download cannot drift. Null / empty window leaves the query unchanged.
 */
export function applyOrdersDateWindow<T extends CreatedAtFilterQuery<T>>(
  request: T,
  window: OrdersDateWindow | null,
): T {
  if (!window) {
    return request;
  }
  const { start, end } = ordersDateIsoBounds(window);
  let next = request;
  if (start) {
    next = next.gte("created_at", start);
  }
  if (end) {
    next = next.lte("created_at", end);
  }
  return next;
}

/** PostgREST page size for CSV export readers that must page past api.max_rows. */
export const CSV_EXPORT_PAGE_SIZE = 1000;

/** Chunk size for `.in("order_id", ids)` filters on the CSV export path. */
export const DESK_ID_CHUNK = 100;

export function chunkIds(ids: string[], size = DESK_ID_CHUNK): string[][] {
  if (ids.length === 0) {
    return [];
  }
  const chunks: string[][] = [];
  for (let index = 0; index < ids.length; index += size) {
    chunks.push(ids.slice(index, index + size));
  }
  return chunks;
}

/**
 * Page a PostgREST query past max_rows for the orders CSV export only.
 * Desk list paging uses `lib/desk-helpers` (`DESK_PAGE_SIZE` = 100).
 */
export async function fetchAllCsvRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<{ data: T[]; error: { message: string } | null }> {
  const rows: T[] = [];
  let from = 0;
  for (;;) {
    const to = from + CSV_EXPORT_PAGE_SIZE - 1;
    const page = await fetchPage(from, to);
    if (page.error) {
      return { data: rows, error: page.error };
    }
    const batch = page.data ?? [];
    rows.push(...batch);
    if (batch.length < CSV_EXPORT_PAGE_SIZE) {
      return { data: rows, error: null };
    }
    from += CSV_EXPORT_PAGE_SIZE;
  }
}

export function stockFilterParam(stock: string | undefined): "" | "low" {
  return z.literal("low").safeParse(stock).success ? "low" : "";
}

/** True when stock is at or under the threshold (includes 0 and exact threshold). */
export function isAtOrUnderStock(stock: number, threshold: number): boolean {
  return stock <= threshold;
}

export function filterByStock<T extends { stock: number }>(
  products: T[],
  stock: "" | "low",
  threshold: number,
): T[] {
  if (stock === "low") {
    return atOrUnderStock(products, threshold);
  }
  return products;
}

export function orderQueryFields(
  order: {
    id: string;
    full_name: string;
    email: string;
    line1?: string;
    city: string;
    region?: string;
    postal_code?: string;
    phone: string | null;
  },
  itemNames: string[],
): Array<string | null> {
  return [
    order.id,
    order.full_name,
    order.email,
    order.line1 ?? null,
    order.city,
    order.region ?? null,
    order.postal_code ?? null,
    order.phone,
    ...itemNames,
  ];
}

/** Pack-relevant CSV columns (phase-1 PR3): date, name, email, phone, address, items, total, payment, status, airway bill. */
export interface OrdersCsvRow {
  created_at: string;
  full_name: string;
  email: string;
  phone: string | null;
  line1: string;
  city: string;
  region: string;
  postal_code: string;
  items: string;
  total_cents: number;
  payment_status: string;
  status: string;
  awb: string | null;
}

const ordersCsvHeader = [
  "Date",
  "Name",
  "Email",
  "Phone",
  "Street",
  "City",
  "Region",
  "Postal code",
  "Items",
  "Total",
  "Payment",
  "Status",
  "Airway bill",
] as const;

/** True when a CSV cell needs formula-injection guarding. */
export function csvNeedsFormulaGuard(value: string): boolean {
  return formulaRiskPattern.test(value);
}

/**
 * Escape a CSV cell: prefix formula-risk values (`= + - @` tab CR) with `'`,
 * then quote when required so spreadsheets treat the cell as text.
 */
export function csvEscape(value: string): string {
  let cell = value;
  const formulaRisk = csvNeedsFormulaGuard(cell);
  if (formulaRisk) {
    cell = `'${cell}`;
  }
  if (formulaRisk || /[",\n\r]/.test(cell)) {
    return `"${cell.replaceAll('"', '""')}"`;
  }
  return cell;
}

/** CSV of the filtered desk order set (pack columns). Unpaid rows appear only when present in `rows`. */
export function ordersCsv(rows: OrdersCsvRow[]): string {
  const lines = [ordersCsvHeader.join(",")];
  for (const row of rows) {
    const totalRupees = (row.total_cents / 100).toFixed(2);
    lines.push(
      [
        istCalendarDay(row.created_at) || row.created_at.slice(0, 10),
        row.full_name,
        row.email,
        row.phone?.trim() ?? "",
        row.line1,
        row.city,
        row.region,
        row.postal_code,
        row.items,
        totalRupees,
        row.payment_status,
        row.status,
        row.awb?.trim() ?? "",
      ]
        .map((field) => csvEscape(field))
        .join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

/** Inclusive IST civil-day window as UTC ISO bounds (dashboard range query). */
export function windowBounds(from: string, to: string): { start: string; end: string } {
  return {
    start: istDayStartIso(from),
    end: istDayEndIso(to),
  };
}

export function previousWindow(from: string, to: string): { from: string; to: string } | null {
  if (!isCalendarDate(from) || !isCalendarDate(to) || from > to) {
    return null;
  }
  // Civil-day arithmetic on YYYY-MM-DD strings (same Gregorian length in IST or UTC).
  const fromMs = new Date(`${from}T00:00:00.000Z`).getTime();
  const toMs = new Date(`${to}T00:00:00.000Z`).getTime();
  const length = Math.round((toMs - fromMs) / 86_400_000) + 1;
  const prevTo = shiftDay(from, -1);
  const prevFrom = shiftDay(prevTo, -(length - 1));
  return { from: prevFrom, to: prevTo };
}

/**
 * Paid revenue / spend / unitsSold predicate used by the desk.
 * Requires payment_status = paid (same paid flag as fulfill_order / bookShipment / webhook),
 * status <> cancelled (phase-1 B4), and returned_at null (phase-3 3A.4).
 * `returned_at` is optional so older callers without the column still work.
 */
export function isPaidRevenueOrder(order: {
  status?: string;
  payment_status?: string | null;
  returned_at?: string | null;
}): boolean {
  return (
    order.status !== "cancelled" &&
    order.payment_status === "paid" &&
    order.returned_at == null
  );
}

export function dashboardFigures(
  orders: {
    status: string;
    total_cents: number;
    payment_status?: string | null;
    returned_at?: string | null;
  }[],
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
  return products.filter((product) => isAtOrUnderStock(product.stock, threshold));
}

export function orderStatusParam(status: string | undefined): OrdersDeskStatus {
  const parsed = orderStatusSchema.safeParse(status);
  return parsed.success ? parsed.data : "";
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
    returned_at?: string | null;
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
      current.lastOrder = istCalendarDay(order.created_at) || order.created_at.slice(0, 10);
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
  orders: { id: string; status: string; payment_status?: string | null; returned_at?: string | null }[],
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

/** Shipment statuses that allow admin return confirmation (post-ship / RTO). */
const RETURNABLE_SHIPMENT_STATUSES = new Set(["booked", "in_transit", "delivered", "returned"]);

/**
 * True when the desk may offer Confirm return & restore stock.
 * Paid + eligible shipment + not yet confirmed (returned_at null).
 */
export function canMarkOrderReturned(
  order: { payment_status: string; returned_at?: string | null },
  shipment: DeskShipment | null | undefined,
): boolean {
  if (order.returned_at != null) {
    return false;
  }
  if (order.payment_status !== "paid") {
    return false;
  }
  const status = (shipment?.status ?? "").trim();
  return RETURNABLE_SHIPMENT_STATUSES.has(status);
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

/** Build `/admin/orders` redirect with notice plus optional active list filters. */
export function orderActionNotice(
  path: "/admin/orders",
  message: string,
  query: Record<string, string | undefined> = {},
): string {
  const base = withQuery(path, query);
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}notice=${encodeURIComponent(message)}`;
}

/**
 * Read list filters from a fulfill/cancel form so the post-action redirect
 * keeps `status`, `q`, `from`, `to`, and `page` (page 1 omitted).
 */
export function ordersActionReturnQuery(formData: FormData): Record<string, string | undefined> {
  const { q, status, from, to } = parseOrdersDeskQuery({
    q: String(formData.get("q") ?? ""),
    status: String(formData.get("status") ?? ""),
    from: String(formData.get("from") ?? ""),
    to: String(formData.get("to") ?? ""),
  });
  const pageRaw = String(formData.get("page") ?? "").trim();
  const page = Number(pageRaw);
  return {
    status: status || undefined,
    q: q || undefined,
    from,
    to,
    page: Number.isInteger(page) && page > 1 ? String(page) : undefined,
  };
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
  if (/only an administrator can mark an order returned/i.test(text)) {
    return "Only an administrator can mark an order returned.";
  }
  if (/only a paid order can be marked returned/i.test(text)) {
    return "Only a paid order can be marked returned.";
  }
  if (/only a shipped order can be marked returned/i.test(text)) {
    return "Only a shipped order can be marked returned.";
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

export function reviewExcerpt(body: string, max = 120): string {
  const text = body.trim();
  if (text.length <= max) {
    return text;
  }
  return `${text.slice(0, max).trimEnd()}…`;
}

export function reviewDeleteConfirm(productName: string, reviewer: string): string {
  const product = productName.trim() || "this formulation";
  const who = reviewer.trim() || "this reviewer";
  return `Remove the review of ${product} by ${who}?`;
}

export function reviewsDeskPath(): "/admin/reviews" {
  return "/admin/reviews";
}

/** Shift a civil `YYYY-MM-DD` by whole Gregorian days (timezone-independent for date strings). */
export function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
