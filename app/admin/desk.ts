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
  const to = params.to && dayPattern.test(params.to) ? params.to : today.toISOString().slice(0, 10);
  const startDefault = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const from = params.from && dayPattern.test(params.from) ? params.from : startDefault;
  return { from, to };
}

const daySchema = z.string().regex(dayPattern);

/** Valid YYYY-MM-DD day, or undefined when blank/invalid (treated as unset). */
export function dayParam(value: string | undefined): string | undefined {
  const parsed = daySchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

const orderStatusSchema = z.enum(["placed", "fulfilled", "cancelled"]);

/** Parse orders desk query params with zod; odd values become clean unset defaults (never throws). */
export function parseOrdersDeskQuery(input: {
  q?: string | null;
  status?: string | null;
  from?: string | null;
  to?: string | null;
}): {
  q: string;
  status: "" | "placed" | "fulfilled" | "cancelled";
  from: string | undefined;
  to: string | undefined;
} {
  const q = parseDeskSearchQ(input.q);
  const statusParsed = orderStatusSchema.safeParse(input.status ?? "");
  return {
    q,
    status: statusParsed.success ? statusParsed.data : "",
    from: dayParam(input.from ?? undefined),
    to: dayParam(input.to ?? undefined),
  };
}

/**
 * Orders desk date window. Blank or invalid ends are unset.
 * When both ends are valid and from ≤ to, returns that window; otherwise no date limit
 * (full packing list — Phase 1 open question 9 / owner decision).
 */
export function ordersDateWindow(params: { from?: string; to?: string }): { from: string; to: string } | null {
  const from = dayParam(params.from);
  const to = dayParam(params.to);
  if (!from || !to || from > to) {
    return null;
  }
  return { from, to };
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
  order: { id: string; full_name: string; email: string; city: string; phone: string | null },
  itemNames: string[],
): Array<string | null> {
  return [order.id, order.full_name, order.email, order.city, order.phone, ...itemNames];
}

/** Same columns as the on-screen orders desk list (no extra PII). */
export interface OrdersCsvRow {
  created_at: string;
  full_name: string;
  phone: string | null;
  city: string;
  items: string;
  total_cents: number;
  payment_status: string;
  status: string;
  awb: string | null;
}

const ordersCsvHeader = [
  "Date",
  "Name",
  "City",
  "Phone",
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

/** CSV of the filtered desk order set (list columns only). Unpaid rows appear only when present in `rows`. */
export function ordersCsv(rows: OrdersCsvRow[]): string {
  const lines = [ordersCsvHeader.join(",")];
  for (const row of rows) {
    const totalRupees = (row.total_cents / 100).toFixed(2);
    lines.push(
      [
        row.created_at.slice(0, 10),
        row.full_name,
        row.city,
        row.phone?.trim() ?? "",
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

export function windowBounds(from: string, to: string): { start: string; end: string } {
  return {
    start: new Date(`${from}T00:00:00.000Z`).toISOString(),
    end: new Date(`${to}T23:59:59.999Z`).toISOString(),
  };
}

export function previousWindow(from: string, to: string): { from: string; to: string } | null {
  if (!dayPattern.test(from) || !dayPattern.test(to) || from > to) {
    return null;
  }
  const fromMs = new Date(`${from}T00:00:00.000Z`).getTime();
  const toMs = new Date(`${to}T00:00:00.000Z`).getTime();
  const length = Math.round((toMs - fromMs) / 86_400_000) + 1;
  const prevTo = shiftDay(from, -1);
  const prevFrom = shiftDay(prevTo, -(length - 1));
  return { from: prevFrom, to: prevTo };
}

export function dashboardFigures(orders: { status: string; total_cents: number }[]) {
  const active = orders.filter((order) => order.status !== "cancelled");
  const revenue = active.reduce((sum, order) => sum + order.total_cents, 0);
  const average = active.length === 0 ? 0 : Math.round(revenue / active.length);
  const placed = orders.filter((order) => order.status === "placed").length;
  return { activeCount: active.length, revenue, average, placed };
}

export function atOrUnderStock<T extends { stock: number }>(products: T[], threshold: number): T[] {
  return products.filter((product) => isAtOrUnderStock(product.stock, threshold));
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
  orders: { user_id: string | null; phone: string | null; created_at: string; status: string; total_cents: number }[],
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
  orders: { id: string; status: string }[],
  items: { product_id: string | null; quantity: number; order_id: string }[],
): Map<string, number> {
  const activeOrders = new Set(orders.filter((order) => order.status !== "cancelled").map((order) => order.id));
  const sold = new Map<string, number>();
  for (const item of items) {
    if (!item.product_id || !activeOrders.has(item.order_id)) {
      continue;
    }
    sold.set(item.product_id, (sold.get(item.product_id) ?? 0) + item.quantity);
  }
  return sold;
}

export function roleChangeAllowed(actorId: string, targetId: string): boolean {
  return actorId !== targetId;
}

function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
