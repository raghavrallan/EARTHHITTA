import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { cancelOrderAction, fulfillOrderAction } from "@/app/admin/actions";
import {
  applyOrdersDateWindow,
  canCancelOrder,
  canFulfillOrder,
  istCalendarDay,
  ordersDateWindow,
  parseOrdersDeskQuery,
  shipmentDeskLabel,
  withQuery,
} from "@/app/admin/desk";
import { shownPhone } from "@/lib/account";
import { DeskNotice, DeskTable, deskCell, deskHead, EmptyNote, IncompleteNote } from "@/app/admin/desk-ui";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { quietButton } from "@/components/ui/forms";
import { RouteLoading } from "@/components/storefront/route-loading";
import { requireAdmin } from "@/lib/auth";
import {
  DESK_PAGE_SIZE,
  deskPage,
  ilikeContains,
  listIsIncomplete,
  orderDeskSearchOr,
  pageRange,
} from "@/lib/desk-helpers";
import { formatMoney } from "@/lib/money";
import { orderRowActionLabel } from "@/lib/orphan-media";
import { createClient } from "@/lib/supabase/server";

const ITEM_NAME_SEARCH_LIMIT = 200;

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
  searchParams: Promise<{ notice?: string; status?: string; q?: string; from?: string; to?: string; page?: string }>;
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
  searchParams: Promise<{ notice?: string; status?: string; q?: string; from?: string; to?: string; page?: string }>;
}) {
  await connection();
  await requireAdmin();
  const params = await searchParams;
  const { q: query, status, from, to } = parseOrdersDeskQuery(params);
  const dateWindow = ordersDateWindow({ from, to });
  const fromInput = dateWindow?.from ?? from ?? "";
  const toInput = dateWindow?.to ?? to ?? "";
  const page = deskPage(params.page);
  const { from: rangeFrom, to: rangeTo } = pageRange(page);
  const supabase = await createClient();

  let itemOrderIds: string[] = [];
  let itemNameSearchCapped = false;
  if (query) {
    const itemHits = await supabase
      .from("order_items")
      .select("order_id")
      .ilike("name", ilikeContains(query))
      .limit(ITEM_NAME_SEARCH_LIMIT);
    if (itemHits.error) {
      console.error(itemHits.error);
      throw new Error("The orders list could not be loaded.");
    }
    const rows = itemHits.data ?? [];
    itemNameSearchCapped = rows.length >= ITEM_NAME_SEARCH_LIMIT;
    itemOrderIds = [...new Set(rows.map((row) => row.order_id as string))];
  }

  let request = supabase
    .from("orders")
    .select(
      "id, email, full_name, phone, line1, city, region, postal_code, status, payment_status, total_cents, created_at",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(rangeFrom, rangeTo);
  if (status) {
    request = request.eq("status", status);
  }
  if (query) {
    request = request.or(orderDeskSearchOr(query, itemOrderIds));
  }
  request = applyOrdersDateWindow(request, dateWindow);

  const ordersResult = await request;
  if (ordersResult.error) {
    console.error(ordersResult.error);
    throw new Error("The orders list could not be loaded.");
  }

  const pageOrders = (ordersResult.data ?? []) as DeskOrder[];
  const pageIds = pageOrders.map((order) => order.id);

  const [itemsResult, shipmentsResult] =
    pageIds.length === 0
      ? [
          { data: [] as ItemRow[], error: null },
          { data: [] as ShipmentRow[], error: null },
        ]
      : await Promise.all([
          supabase.from("order_items").select("order_id, name, quantity").in("order_id", pageIds),
          supabase.from("shipments").select("order_id, awb, status").in("order_id", pageIds),
        ]);
  const relatedFailure = itemsResult.error ?? shipmentsResult.error;
  if (relatedFailure) {
    console.error(relatedFailure);
    throw new Error("The orders list could not be loaded.");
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

  const orders = pageOrders;
  const incomplete = listIsIncomplete(ordersResult.count, pageOrders.length, page);
  const hasMore = (ordersResult.count ?? 0) > page * DESK_PAGE_SIZE;
  const filterActive = Boolean(query) || Boolean(status) || Boolean(dateWindow);
  const pageQuery = {
    status: status || undefined,
    q: query || undefined,
    from: dateWindow?.from,
    to: dateWindow?.to,
  };
  const exportHref = withQuery("/admin/orders/export", pageQuery);

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
      <form method="get" className="flex flex-wrap items-end gap-3">
        {query ? <input type="hidden" name="q" value={query} /> : null}
        <label className="font-body text-label-sm uppercase tracking-wider text-primary">
          Status
          <select name="status" defaultValue={status} className="ml-2 block rounded-[0.125rem] border border-outline-variant bg-surface px-3 py-2 font-body text-body">
            <option value="">All</option>
            <option value="placed">Placed</option>
            <option value="fulfilled">Fulfilled</option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
          </select>
        </label>
        <label className="font-body text-label-sm uppercase tracking-wider text-primary">
          From (IST)
          <input
            type="date"
            name="from"
            defaultValue={fromInput}
            className="mt-1 block rounded-[0.125rem] border border-outline-variant bg-surface px-3 py-2 font-body text-body"
          />
        </label>
        <label className="font-body text-label-sm uppercase tracking-wider text-primary">
          To (IST)
          <input
            type="date"
            name="to"
            defaultValue={toInput}
            className="mt-1 block rounded-[0.125rem] border border-outline-variant bg-surface px-3 py-2 font-body text-body"
          />
        </label>
        <button className={quietButton}>Filter</button>
        <Link href={exportHref} className={quietButton}>
          Export CSV
        </Link>
      </form>
      {filterActive ? (
        <p className="font-body text-body text-on-surface-variant">
          {query ? `Matching “${query}”. ` : null}
          {dateWindow?.from && dateWindow.to
            ? `Dates ${dateWindow.from} to ${dateWindow.to} (IST). `
            : dateWindow?.from
              ? `On or after ${dateWindow.from} (IST). `
              : dateWindow?.to
                ? `Up to and including ${dateWindow.to} (IST). `
                : null}
          <Link
            href={withQuery("/admin/orders", { status: status || undefined })}
            className="text-primary underline-offset-2 hover:underline"
          >
            Clear search and dates
          </Link>
        </p>
      ) : null}
      {itemNameSearchCapped ? (
        <p className="font-body text-body text-on-surface-variant">
          Product-name matches are capped at {ITEM_NAME_SEARCH_LIMIT} line items. Narrow the name if a row is missing.
        </p>
      ) : null}
      {incomplete ? (
        <IncompleteNote
          loaded={pageOrders.length}
          total={ordersResult.count}
          page={page}
          prevHref={page > 1 ? withQuery("/admin/orders", { ...pageQuery, page: String(page - 1) }) : undefined}
          nextHref={hasMore ? withQuery("/admin/orders", { ...pageQuery, page: String(page + 1) }) : undefined}
        />
      ) : null}
      {orders.length === 0 ? (
        <EmptyNote>{filterActive ? "No orders match that filter." : "No orders."}</EmptyNote>
      ) : (
        <>
          <ul className="flex flex-col gap-4 md:hidden">
            {orders.map((order) => {
              const items = itemsByOrder.get(order.id) ?? [];
              const shipment = shipmentByOrder.get(order.id);
              const showFulfill = canFulfillOrder(order);
              const showCancel = canCancelOrder(order, shipment);
              const shortId = order.id.slice(0, 8);
              return (
                <li
                  key={order.id}
                  className="rounded-2xl border border-outline-variant/70 bg-surface-low p-4"
                >
                  <div className="flex flex-col gap-2">
                    <p className="font-body text-label-sm uppercase tracking-wider text-secondary">
                      {istCalendarDay(order.created_at) || order.created_at.slice(0, 10)} · {shortId}
                    </p>
                    <p className="font-display text-title text-primary">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="underline-offset-2 hover:underline"
                      >
                        {order.full_name}
                      </Link>
                    </p>
                    <p className="font-body text-body text-on-surface-variant">{order.email}</p>
                    <p className="font-body text-body text-on-surface">
                      {order.line1}
                      <span className="mt-1 block text-on-surface-variant">
                        {order.city}, {order.region} {order.postal_code}
                      </span>
                    </p>
                    <p className="font-body text-body text-on-surface">{shownPhone(order.phone)}</p>
                    <p className="font-body text-body text-on-surface">{itemLabel(items)}</p>
                    <p className="font-body text-body tabular-nums text-on-surface">
                      {formatMoney(order.total_cents)} · {labelStatus(order.payment_status)} ·{" "}
                      {labelStatus(order.status)}
                    </p>
                    <p className="font-body text-body text-on-surface-variant">
                      Shipment: {shipmentDeskLabel(shipment)}
                    </p>
                    {showFulfill || showCancel ? (
                      <div className="mt-2 flex flex-col gap-2">
                        <OrderActionButtons
                          orderId={order.id}
                          fullName={order.full_name}
                          shortId={shortId}
                          showFulfill={showFulfill}
                          showCancel={showCancel}
                          status={status}
                          query={query}
                          from={dateWindow?.from}
                          to={dateWindow?.to}
                          page={page}
                        />
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="hidden md:block">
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
                      <td className={`${deskCell} whitespace-nowrap`}>
                        {istCalendarDay(order.created_at) || order.created_at.slice(0, 10)}
                      </td>
                      <td className={deskCell}>
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="text-primary underline-offset-2 hover:underline"
                        >
                          {order.full_name}
                        </Link>
                      </td>
                      <td className={deskCell}>{order.email}</td>
                      <td className={`${deskCell} max-w-56`}>
                        <span className="block">{order.line1}</span>
                        <span className="block text-on-surface-variant">
                          {order.city}, {order.region} {order.postal_code}
                        </span>
                      </td>
                      <td className={deskCell}>{shownPhone(order.phone)}</td>
                      <td className={`${deskCell} max-w-64`}>{itemLabel(items)}</td>
                      <td className={`${deskCell} whitespace-nowrap tabular-nums`}>
                        {formatMoney(order.total_cents)}
                      </td>
                      <td className={deskCell}>{labelStatus(order.payment_status)}</td>
                      <td className={deskCell}>{labelStatus(order.status)}</td>
                      <td className={deskCell}>{shipmentDeskLabel(shipment)}</td>
                      <td className={deskCell}>
                        {showFulfill || showCancel ? (
                          <div className="flex flex-wrap gap-2">
                            <OrderActionButtons
                              orderId={order.id}
                              fullName={order.full_name}
                              shortId={shortId}
                              showFulfill={showFulfill}
                              showCancel={showCancel}
                              status={status}
                              query={query}
                              from={dateWindow?.from}
                              to={dateWindow?.to}
                              page={page}
                            />
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </DeskTable>
          </div>
        </>
      )}
    </div>
  );
}

function OrderActionButtons({
  orderId,
  fullName,
  shortId,
  showFulfill,
  showCancel,
  status,
  query,
  from,
  to,
  page,
}: {
  orderId: string;
  fullName: string;
  shortId: string;
  showFulfill: boolean;
  showCancel: boolean;
  status: string;
  query: string;
  from?: string;
  to?: string;
  page: number;
}) {
  return (
    <>
      {showFulfill ? (
        <form action={fulfillOrderAction}>
          <input type="hidden" name="orderId" value={orderId} />
          <OrdersActionReturnFields status={status} query={query} from={from} to={to} page={page} />
          <ConfirmSubmit
            label="Fulfill"
            ariaLabel={orderRowActionLabel("Fulfill", shortId)}
            message={`Mark ${fullName}'s order ${shortId} fulfilled?`}
            className={quietButton}
          />
        </form>
      ) : null}
      {showCancel ? (
        <form action={cancelOrderAction}>
          <input type="hidden" name="orderId" value={orderId} />
          <OrdersActionReturnFields status={status} query={query} from={from} to={to} page={page} />
          <ConfirmSubmit
            label="Cancel"
            ariaLabel={orderRowActionLabel("Cancel", shortId)}
            message={`Cancel ${fullName}'s order ${shortId} and return the stock?`}
            className={quietButton}
          />
        </form>
      ) : null}
    </>
  );
}

function OrdersActionReturnFields({
  status,
  query,
  from,
  to,
  page,
}: {
  status: string;
  query: string;
  from?: string;
  to?: string;
  page: number;
}) {
  return (
    <>
      {status ? <input type="hidden" name="status" value={status} /> : null}
      {query ? <input type="hidden" name="q" value={query} /> : null}
      {from ? <input type="hidden" name="from" value={from} /> : null}
      {to ? <input type="hidden" name="to" value={to} /> : null}
      {page > 1 ? <input type="hidden" name="page" value={String(page)} /> : null}
    </>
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
