import {
  applyOrdersDateWindow,
  chunkIds,
  fetchAllCsvRows,
  matchesQuery,
  orderQueryFields,
  ordersCsv,
  ordersDateWindow,
  parseOrdersDeskQuery,
  type OrdersCsvRow,
} from "@/app/admin/desk";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

interface ExportOrder {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  line1: string;
  city: string;
  region: string;
  postal_code: string;
  status: string;
  payment_status: string;
  total_cents: number;
  created_at: string;
}

interface ItemRow {
  order_id: string;
  name: string;
  quantity: number;
}

interface ShipmentRow {
  order_id: string;
  awb: string | null;
}

export async function GET(request: Request) {
  await requireAdmin();
  const url = new URL(request.url);
  const { q, status, from, to } = parseOrdersDeskQuery({
    q: url.searchParams.get("q"),
    status: url.searchParams.get("status"),
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
  });
  const dateWindow = ordersDateWindow({ from, to });
  const supabase = await createClient();

  const ordersResult = await fetchAllCsvRows<ExportOrder>((rangeFrom, rangeTo) => {
    let requestBuilder = supabase
      .from("orders")
      .select(
        "id, email, full_name, phone, line1, city, region, postal_code, status, payment_status, total_cents, created_at",
      )
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(rangeFrom, rangeTo);
    if (status) {
      requestBuilder = requestBuilder.eq("status", status);
    }
    return applyOrdersDateWindow(requestBuilder, dateWindow);
  });
  if (ordersResult.error) {
    return new Response("The orders export could not be built.", { status: 500 });
  }

  // First pass: q may match name/email/id/city/phone without items; then load items for those rows.
  const candidateOrders = ordersResult.data;
  const candidateIds = candidateOrders.map((order) => order.id);
  const itemsByOrder = new Map<string, ItemRow[]>();
  const awbByOrder = new Map<string, string | null>();

  for (const ids of chunkIds(candidateIds)) {
    const [itemsResult, shipmentsResult] = await Promise.all([
      fetchAllCsvRows<ItemRow>((rangeFrom, rangeTo) =>
        supabase
          .from("order_items")
          .select("order_id, name, quantity")
          .in("order_id", ids)
          .order("order_id", { ascending: true })
          .order("id", { ascending: true })
          .range(rangeFrom, rangeTo),
      ),
      supabase.from("shipments").select("order_id, awb").in("order_id", ids),
    ]);
    if (itemsResult.error || shipmentsResult.error) {
      return new Response("The orders export could not be built.", { status: 500 });
    }
    for (const item of itemsResult.data) {
      const list = itemsByOrder.get(item.order_id) ?? [];
      list.push(item);
      itemsByOrder.set(item.order_id, list);
    }
    for (const shipment of (shipmentsResult.data ?? []) as ShipmentRow[]) {
      awbByOrder.set(shipment.order_id, shipment.awb);
    }
  }

  const rows: OrdersCsvRow[] = candidateOrders
    .filter((order) =>
      matchesQuery(
        q,
        orderQueryFields(
          order,
          (itemsByOrder.get(order.id) ?? []).map((item) => item.name),
        ),
      ),
    )
    .map((order) => {
      const items = itemsByOrder.get(order.id) ?? [];
      return {
        created_at: order.created_at,
        full_name: order.full_name,
        email: order.email,
        phone: order.phone,
        line1: order.line1,
        city: order.city,
        region: order.region,
        postal_code: order.postal_code,
        items: items.length === 0 ? "No items" : items.map((item) => `${item.name} × ${item.quantity}`).join(", "),
        total_cents: order.total_cents,
        payment_status: order.payment_status,
        status: order.status,
        awb: awbByOrder.get(order.id) ?? null,
      };
    });

  return new Response(ordersCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="orders.csv"',
      "Cache-Control": "no-store",
    },
  });
}
