import {
  matchesQuery,
  orderQueryFields,
  ordersCsv,
  ordersDateWindow,
  parseOrdersDeskQuery,
  windowBounds,
  type OrdersCsvRow,
} from "@/app/admin/desk";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

interface ExportOrder {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  city: string;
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
  let ordersRequest = supabase
    .from("orders")
    .select("id, email, full_name, phone, city, status, payment_status, total_cents, created_at")
    .order("created_at", { ascending: false });
  if (status) {
    ordersRequest = ordersRequest.eq("status", status);
  }
  if (dateWindow) {
    const { start, end } = windowBounds(dateWindow.from, dateWindow.to);
    ordersRequest = ordersRequest.gte("created_at", start).lte("created_at", end);
  }

  const [ordersResult, itemsResult, shipmentsResult] = await Promise.all([
    ordersRequest,
    supabase.from("order_items").select("order_id, name, quantity"),
    supabase.from("shipments").select("order_id, awb"),
  ]);
  const failure = ordersResult.error ?? itemsResult.error ?? shipmentsResult.error;
  if (failure) {
    return new Response("The orders export could not be built.", { status: 500 });
  }

  const itemsByOrder = new Map<string, ItemRow[]>();
  for (const item of (itemsResult.data ?? []) as ItemRow[]) {
    const list = itemsByOrder.get(item.order_id) ?? [];
    list.push(item);
    itemsByOrder.set(item.order_id, list);
  }
  const awbByOrder = new Map<string, string | null>();
  for (const shipment of (shipmentsResult.data ?? []) as ShipmentRow[]) {
    awbByOrder.set(shipment.order_id, shipment.awb);
  }

  const rows: OrdersCsvRow[] = ((ordersResult.data ?? []) as ExportOrder[])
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
        phone: order.phone,
        city: order.city,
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
