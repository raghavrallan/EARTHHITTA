import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { cancelOrderAction, fulfillOrderAction } from "@/app/admin/actions";
import {
  canCancelOrder,
  canFulfillOrder,
  matchesQuery,
  orderStatusParam,
  shipmentDeskLabel,
  withQuery,
} from "@/app/admin/desk";
import { shownPhone } from "@/lib/account";
import { DeskNotice, DeskTable, deskCell, deskHead, EmptyNote } from "@/app/admin/desk-ui";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { quietButton } from "@/components/ui/forms";
import { RouteLoading } from "@/components/storefront/route-loading";
import { requireAdmin } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

interface DeskOrder {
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
  status: string;
}

export default function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; status?: string; q?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <AdminOrders searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminOrders({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; status?: string; q?: string }>;
}) {
  await connection();
  await requireAdmin();
  const params = await searchParams;
  const status = orderStatusParam(params.status);
  const query = params.q?.trim() ?? "";
  const supabase = await createClient();
  let request = supabase
    .from("orders")
    .select(
      "id, email, full_name, phone, line1, city, region, postal_code, status, payment_status, total_cents, created_at",
    )
    .order("created_at", { ascending: false });
  if (status) {
    request = request.eq("status", status);
  }
  const [ordersResult, itemsResult, shipmentsResult] = await Promise.all([
    request,
    supabase.from("order_items").select("order_id, name, quantity"),
    supabase.from("shipments").select("order_id, awb, status"),
  ]);
  const failure = ordersResult.error ?? itemsResult.error ?? shipmentsResult.error;
  if (failure) {
    throw new Error(failure.message);
  }

  const itemsByOrder = new Map<string, ItemRow[]>();
  for (const item of (itemsResult.data ?? []) as ItemRow[]) {
    const list = itemsByOrder.get(item.order_id) ?? [];
    list.push(item);
    itemsByOrder.set(item.order_id, list);
  }
  const shipmentByOrder = new Map<string, ShipmentRow>();
  for (const shipment of (shipmentsResult.data ?? []) as ShipmentRow[]) {
    shipmentByOrder.set(shipment.order_id, shipment);
  }

  const orders = ((ordersResult.data ?? []) as DeskOrder[]).filter((order) =>
    matchesQuery(query, qFields(order, itemsByOrder.get(order.id) ?? [])),
  );

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
      <form method="get" className="flex flex-wrap items-center gap-3">
        {query ? <input type="hidden" name="q" value={query} /> : null}
        <label className="font-body text-label-sm uppercase tracking-wider text-primary">
          Status
          <select name="status" defaultValue={status} className="ml-2 rounded-[0.125rem] border border-outline-variant bg-surface px-3 py-2 font-body text-body">
            <option value="">All</option>
            <option value="placed">Placed</option>
            <option value="fulfilled">Fulfilled</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
        <button className={quietButton}>Filter</button>
      </form>
      {query ? (
        <p className="font-body text-body text-on-surface-variant">
          Matching “{query}”.{" "}
          <Link href={withQuery("/admin/orders", { status })} className="text-primary underline-offset-2 hover:underline">
            Clear
          </Link>
        </p>
      ) : null}
      {orders.length === 0 ? (
        <EmptyNote>{query ? "No orders match that search." : "No orders."}</EmptyNote>
      ) : (
        <DeskTable className="min-w-[80rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>Date</th>
              <th scope="col" className={deskHead}>Name</th>
              <th scope="col" className={deskHead}>Email</th>
              <th scope="col" className={deskHead}>Address</th>
              <th scope="col" className={deskHead}>Phone</th>
              <th scope="col" className={deskHead}>Items</th>
              <th scope="col" className={deskHead}>Total</th>
              <th scope="col" className={deskHead}>Payment</th>
              <th scope="col" className={deskHead}>Status</th>
              <th scope="col" className={deskHead}>Shipment</th>
              <th scope="col" className={deskHead}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => {
              const items = itemsByOrder.get(order.id) ?? [];
              const shipment = shipmentByOrder.get(order.id);
              const showFulfill = canFulfillOrder(order);
              const showCancel = canCancelOrder(order, shipment);
              const shortId = order.id.slice(0, 8);
              return (
                <tr key={order.id}>
                  <td className={`${deskCell} whitespace-nowrap`}>{order.created_at.slice(0, 10)}</td>
                  <td className={deskCell}>{order.full_name}</td>
                  <td className={deskCell}>{order.email}</td>
                  <td className={`${deskCell} max-w-56`}>
                    <span className="block">{order.line1}</span>
                    <span className="block text-on-surface-variant">
                      {order.city}, {order.region} {order.postal_code}
                    </span>
                  </td>
                  <td className={deskCell}>{shownPhone(order.phone)}</td>
                  <td className={`${deskCell} max-w-64`}>{itemLabel(items)}</td>
                  <td className={`${deskCell} whitespace-nowrap tabular-nums`}>{formatMoney(order.total_cents)}</td>
                  <td className={deskCell}>{labelStatus(order.payment_status)}</td>
                  <td className={deskCell}>{labelStatus(order.status)}</td>
                  <td className={deskCell}>{shipmentDeskLabel(shipment)}</td>
                  <td className={deskCell}>
                    {showFulfill || showCancel ? (
                      <div className="flex flex-wrap gap-2">
                        {showFulfill ? (
                          <form action={fulfillOrderAction}>
                            <input type="hidden" name="orderId" value={order.id} />
                            <ConfirmSubmit
                              label="Fulfill"
                              message={`Mark ${order.full_name}'s order ${shortId} fulfilled?`}
                              className={quietButton}
                            />
                          </form>
                        ) : null}
                        {showCancel ? (
                          <form action={cancelOrderAction}>
                            <input type="hidden" name="orderId" value={order.id} />
                            <ConfirmSubmit
                              label="Cancel"
                              message={`Cancel ${order.full_name}'s order ${shortId} and return the stock?`}
                              className={quietButton}
                            />
                          </form>
                        ) : null}
                      </div>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DeskTable>
      )}
    </div>
  );
}

function qFields(order: DeskOrder, items: ItemRow[]): Array<string | null> {
  return [
    order.full_name,
    order.email,
    order.line1,
    order.city,
    order.region,
    order.postal_code,
    order.phone,
    ...items.map((item) => item.name),
  ];
}

function itemLabel(items: ItemRow[]): string {
  if (items.length === 0) {
    return "No items";
  }
  return items.map((item) => `${item.name} × ${item.quantity}`).join(", ");
}

function labelStatus(value: string): string {
  if (!value) {
    return "";
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}
