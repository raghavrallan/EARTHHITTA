import Link from "next/link";
import { Suspense } from "react";
import { cancelOrderAction, fulfillOrderAction } from "@/app/admin/actions";
import { matchesQuery, orderStatusParam, withQuery } from "@/app/admin/desk";
import { orderIsPlaced, shownPhone } from "@/lib/account";
import { DeskNotice, DeskTable, deskCell, deskHead, EmptyNote, IncompleteNote } from "@/app/admin/desk-ui";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { quietButton } from "@/components/ui/forms";
import { RouteLoading } from "@/components/storefront/route-loading";
import { requireAdmin } from "@/lib/auth";
import { DESK_PAGE_SIZE, deskPage, listIsIncomplete, orderSearchFields, orIlike, pageRange } from "@/lib/desk-helpers";
import { formatMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

interface DeskOrder {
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

export default function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; status?: string; q?: string; page?: string }>;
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
  searchParams: Promise<{ notice?: string; status?: string; q?: string; page?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const status = orderStatusParam(params.status);
  const query = params.q?.trim() ?? "";
  const page = deskPage(params.page);
  const { from, to } = pageRange(page);
  const supabase = await createClient();
  let request = supabase
    .from("orders")
    .select("id, email, full_name, phone, city, status, payment_status, total_cents, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (status) {
    request = request.eq("status", status);
  }
  if (query) {
    request = request.or(
      [
        orIlike("id::text", query),
        orIlike("full_name", query),
        orIlike("email", query),
        orIlike("city", query),
        orIlike("phone", query),
      ].join(","),
    );
  }
  const [ordersResult, itemsResult, shipmentsResult] = await Promise.all([
    request,
    supabase.from("order_items").select("order_id, name, quantity", { count: "exact" }).range(0, DESK_PAGE_SIZE - 1),
    supabase.from("shipments").select("order_id, awb", { count: "exact" }).range(0, DESK_PAGE_SIZE - 1),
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
  const awbByOrder = new Map<string, string | null>();
  for (const shipment of (shipmentsResult.data ?? []) as ShipmentRow[]) {
    awbByOrder.set(shipment.order_id, shipment.awb);
  }

  const pageOrders = (ordersResult.data ?? []) as DeskOrder[];
  // Keep in-memory item-name match for the loaded page after server-side id/name/email filters.
  const orders = pageOrders.filter((order) => matchesQuery(query, orderSearchFields(order, itemsByOrder.get(order.id) ?? [])));
  const incomplete = listIsIncomplete(ordersResult.count, pageOrders.length, page);
  const hasMore = (ordersResult.count ?? 0) > page * DESK_PAGE_SIZE;
  const filterActive = Boolean(query || status);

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
      {incomplete ? (
        <IncompleteNote
          loaded={pageOrders.length}
          total={ordersResult.count}
          page={page}
          prevHref={page > 1 ? withQuery("/admin/orders", { status, q: query, page: String(page - 1) }) : undefined}
          nextHref={hasMore ? withQuery("/admin/orders", { status, q: query, page: String(page + 1) }) : undefined}
        />
      ) : null}
      {listIsIncomplete(itemsResult.count, (itemsResult.data ?? []).length, 1) ? (
        <IncompleteNote loaded={(itemsResult.data ?? []).length} total={itemsResult.count} page={1} />
      ) : null}
      {orders.length === 0 ? (
        <EmptyNote>
          {filterActive ? "No orders match that search or status filter. A filter or search is active." : "No orders."}
        </EmptyNote>
      ) : (
        <DeskTable className="min-w-[64rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>Date</th>
              <th scope="col" className={deskHead}>Name</th>
              <th scope="col" className={deskHead}>City</th>
              <th scope="col" className={deskHead}>Phone</th>
              <th scope="col" className={deskHead}>Items</th>
              <th scope="col" className={deskHead}>Total</th>
              <th scope="col" className={deskHead}>Payment</th>
              <th scope="col" className={deskHead}>Status</th>
              <th scope="col" className={deskHead}>Airway bill</th>
              <th scope="col" className={deskHead}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => {
              const items = itemsByOrder.get(order.id) ?? [];
              const awb = awbByOrder.get(order.id)?.trim();
              return (
                <tr key={order.id}>
                  <td className={`${deskCell} whitespace-nowrap`}>{order.created_at.slice(0, 10)}</td>
                  <td className={deskCell}>{order.full_name}</td>
                  <td className={deskCell}>{order.city}</td>
                  <td className={deskCell}>{shownPhone(order.phone)}</td>
                  <td className={`${deskCell} max-w-64`}>{itemLabel(items)}</td>
                  <td className={`${deskCell} whitespace-nowrap tabular-nums`}>{formatMoney(order.total_cents)}</td>
                  <td className={deskCell}>{labelStatus(order.payment_status)}</td>
                  <td className={deskCell}>{labelStatus(order.status)}</td>
                  <td className={deskCell}>{awb ? awb : "None"}</td>
                  <td className={deskCell}>
                    {orderIsPlaced(order.status) ? (
                      <div className="flex flex-wrap gap-2">
                        <form action={fulfillOrderAction}>
                          <input type="hidden" name="orderId" value={order.id} />
                          <ConfirmSubmit label="Fulfill" message="Mark this order fulfilled?" className={quietButton} />
                        </form>
                        <form action={cancelOrderAction}>
                          <input type="hidden" name="orderId" value={order.id} />
                          <ConfirmSubmit label="Cancel" message="Cancel this order and return the stock?" className={quietButton} />
                        </form>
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
