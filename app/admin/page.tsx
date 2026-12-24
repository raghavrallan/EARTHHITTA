import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  atOrUnderStock,
  dashboardFigures,
  dashboardRange,
  isPaidRevenueOrder,
  istCalendarDay,
  previousWindow,
  windowBounds,
} from "@/app/admin/desk";
import { DeskTable, deskCell, deskHead, EmptyNote, IncompleteNote, LowMark, MetricCard } from "@/app/admin/desk-ui";
import { RouteLoading } from "@/components/storefront/route-loading";
import { requireAdmin } from "@/lib/auth";
import { DESK_PAGE_SIZE, listIsIncomplete } from "@/lib/desk-helpers";
import { formatMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

interface RangeOrder {
  id: string;
  status: string;
  total_cents: number;
  created_at: string;
  full_name: string;
  city: string;
  payment_status: string;
  returned_at: string | null;
}

interface EarlierOrder {
  id: string;
  status: string;
  total_cents: number;
  payment_status: string;
  returned_at: string | null;
}

interface StockRow {
  id: string;
  name: string;
  stock: number;
  slug: string;
  published: boolean;
  collection_id: string;
}

interface CollectionRow {
  id: string;
  name: string;
}

interface ItemRow {
  order_id: string;
  quantity: number;
  unit_price_cents: number;
  product_id: string | null;
}

export default function AdminHomePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <AdminHome searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminHome({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  await connection();
  await requireAdmin();
  const params = await searchParams;
  const today = new Date();
  const { from, to } = dashboardRange(params, today);
  const { start, end } = windowBounds(from, to);
  const earlier = previousWindow(from, to);
  const earlierBounds = earlier ? windowBounds(earlier.from, earlier.to) : null;

  const supabase = await createClient();
  const [ordersResult, customersResult, subscribersResult, settingsResult, productsResult, collectionsResult, earlierResult] =
    await Promise.all([
      supabase
        .from("orders")
        .select("id, status, total_cents, created_at, full_name, city, payment_status, returned_at", {
          count: "exact",
        })
        .gte("created_at", start)
        .lte("created_at", end)
        .order("created_at", { ascending: false })
        .range(0, DESK_PAGE_SIZE - 1),
      supabase.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", start).lte("created_at", end),
      supabase
        .from("newsletter_subscribers")
        .select("id", { count: "exact", head: true })
        .gte("created_at", start)
        .lte("created_at", end),
      supabase.from("store_settings").select("low_stock_threshold").eq("id", 1).single(),
      supabase
        .from("products")
        .select("id, name, stock, slug, published, collection_id", { count: "exact" })
        .order("stock")
        .range(0, DESK_PAGE_SIZE - 1),
      supabase.from("collections").select("id, name"),
      earlierBounds
        ? supabase
            .from("orders")
            .select("id, status, total_cents, payment_status, returned_at", { count: "exact" })
            .gte("created_at", earlierBounds.start)
            .lte("created_at", earlierBounds.end)
            .range(0, DESK_PAGE_SIZE - 1)
        : Promise.resolve({ data: [] as EarlierOrder[], error: null, count: 0 }),
    ]);

  const failure =
    ordersResult.error ??
    customersResult.error ??
    subscribersResult.error ??
    settingsResult.error ??
    productsResult.error ??
    collectionsResult.error ??
    earlierResult.error;
  if (failure) {
    throw new Error(failure.message);
  }

  const orders = (ordersResult.data ?? []) as RangeOrder[];
  const ordersIncomplete = listIsIncomplete(ordersResult.count, orders.length, 1);
  const active = orders.filter((order) => order.status !== "cancelled");
  const paid = orders.filter(isPaidRevenueOrder);
  const figures = dashboardFigures(orders);
  const revenue = figures.revenue;
  const average = figures.average;
  const placed = figures.placed;
  const awaitingPayment = figures.awaitingPayment;
  const threshold = settingsResult.data?.low_stock_threshold ?? 0;
  const products = (productsResult.data ?? []) as StockRow[];
  const productsIncomplete = listIsIncomplete(productsResult.count, products.length, 1);
  const low = atOrUnderStock(products, threshold);
  const earlierRows = (earlierResult.data ?? []) as EarlierOrder[];
  const showComparison = earlierRows.length > 0;
  const earlierFigures = dashboardFigures(earlierRows);
  const earlierRevenue = earlierFigures.revenue;
  const earlierCount = earlierFigures.activeCount;
  const earlierAverage = earlierFigures.average;

  const byDay = new Map<string, number>();
  for (const order of paid) {
    const day = istCalendarDay(order.created_at);
    byDay.set(day, (byDay.get(day) ?? 0) + order.total_cents);
  }
  const days = [...byDay.entries()].sort(([left], [right]) => left.localeCompare(right));

  const collectionName = new Map((collectionsResult.data as CollectionRow[] | null)?.map((row) => [row.id, row.name]) ?? []);
  const collectionByProduct = new Map(products.map((product) => [product.id, collectionName.get(product.collection_id) ?? "No collection"]));
  const byCollection = new Map<string, number>();
  if (paid.length > 0) {
    const itemsResult = await supabase
      .from("order_items")
      .select("order_id, quantity, unit_price_cents, product_id")
      .in(
        "order_id",
        paid.map((order) => order.id),
      );
    if (itemsResult.error) {
      throw new Error(itemsResult.error.message);
    }
    for (const item of (itemsResult.data ?? []) as ItemRow[]) {
      const name = item.product_id ? (collectionByProduct.get(item.product_id) ?? "No collection") : "No collection";
      byCollection.set(name, (byCollection.get(name) ?? 0) + item.quantity * item.unit_price_cents);
    }
  }
  const collections = [...byCollection.entries()].sort(([, left], [, right]) => right - left);

  return (
    <div className="flex flex-col gap-8">
      {ordersIncomplete || productsIncomplete ? (
        <div className="flex flex-col gap-2">
          {ordersIncomplete ? <IncompleteNote loaded={orders.length} total={ordersResult.count} page={1} /> : null}
          {productsIncomplete ? <IncompleteNote loaded={products.length} total={productsResult.count} page={1} /> : null}
        </div>
      ) : null}
      <form method="get" className="flex w-fit max-w-full flex-wrap items-end gap-3 rounded-full border border-outline-variant bg-surface-low px-4 py-2">
        <label className="font-body text-label-sm uppercase tracking-wider text-primary">
          From (IST)
          <input type="date" name="from" defaultValue={from} className="mt-1 block rounded-[0.125rem] border border-outline-variant bg-surface px-3 py-2 font-body text-body" />
        </label>
        <label className="font-body text-label-sm uppercase tracking-wider text-primary">
          To (IST)
          <input type="date" name="to" defaultValue={to} className="mt-1 block rounded-[0.125rem] border border-outline-variant bg-surface px-3 py-2 font-body text-body" />
        </label>
        <button className="rounded-full bg-primary-container px-4 py-2 font-body text-label-sm uppercase tracking-wider text-on-primary">Apply</button>
      </form>

      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="Revenue"
          value={formatMoney(revenue)}
          detail="Paid orders only"
          comparison={showComparison ? priorMoney(revenue, earlierRevenue) : undefined}
        />
        <MetricCard
          label="Orders"
          value={String(active.length)}
          detail="Non-cancelled checkouts (includes unpaid; differs from revenue on purpose)"
          comparison={showComparison ? priorCount(active.length, earlierCount) : undefined}
        />
        <MetricCard
          label="Average order"
          value={formatMoney(average)}
          detail="Paid orders only"
          comparison={showComparison ? priorMoney(average, earlierAverage) : undefined}
        />
        <MetricCard label="New accounts" value={String(customersResult.count ?? 0)} detail="Created in this range" />
        <MetricCard label="Still placed" value={String(placed)} detail="Placed in this range" />
        <MetricCard
          label="Awaiting payment"
          value={String(awaitingPayment)}
          detail="Placed and not paid"
        />
        <MetricCard label="Low stock" value={String(low.length)} detail={`At or under ${threshold}`} />
      </dl>
      <p className="font-body text-body text-on-surface-variant">
        New subscribers in this range: {subscribersResult.count ?? 0}.
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-outline-variant/70 bg-surface-low p-5">
          <h2 className="font-display text-headline-sm text-primary">Revenue by day</h2>
          <p className="mt-1 font-body text-body text-on-surface-variant">Paid orders only (IST calendar days).</p>
          {days.length === 0 ? (
            <EmptyNote className="mt-3">No paid orders in this range.</EmptyNote>
          ) : (
            <BarList rows={days.map(([day, cents]) => ({ key: day, label: day, cents }))} />
          )}
        </section>
        <section className="rounded-2xl border border-outline-variant/70 bg-surface-low p-5">
          <h2 className="font-display text-headline-sm text-primary">By collection</h2>
          <p className="mt-1 font-body text-body text-on-surface-variant">Paid line totals, before delivery and tax.</p>
          {collections.length === 0 ? (
            <EmptyNote className="mt-3">No paid line revenue in this range.</EmptyNote>
          ) : (
            <BarList rows={collections.map(([name, cents]) => ({ key: name, label: name, cents }))} />
          )}
        </section>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-headline-sm text-primary">Recent orders</h2>
        {orders.length === 0 ? (
          <EmptyNote>No orders in this range.</EmptyNote>
        ) : (
          <DeskTable className="min-w-[40rem]">
            <thead>
              <tr>
                <th scope="col" className={deskHead}>Name</th>
                <th scope="col" className={deskHead}>City</th>
                <th scope="col" className={deskHead}>Total</th>
                <th scope="col" className={deskHead}>Payment</th>
                <th scope="col" className={deskHead}>Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id}>
                  <td className={deskCell}>
                    <Link href={`/admin/orders/${order.id}`} className="text-primary underline-offset-2 hover:underline">
                      {order.full_name}
                    </Link>
                  </td>
                  <td className={deskCell}>{order.city}</td>
                  <td className={`${deskCell} tabular-nums`}>{formatMoney(order.total_cents)}</td>
                  <td className={deskCell}>{labelStatus(order.payment_status)}</td>
                  <td className={deskCell}>{labelStatus(order.status)}</td>
                </tr>
              ))}
            </tbody>
          </DeskTable>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-headline-sm text-primary">Low stock</h2>
        {low.length === 0 ? (
          <EmptyNote>Nothing is at or under {threshold} units.</EmptyNote>
        ) : (
          <ul className="flex flex-col gap-2 font-body text-body">
            {low.map((product) => (
              <li key={product.id}>
                <Link href="/admin/products?stock=low" className="text-primary underline-offset-2 hover:underline">
                  {product.name}
                </Link>
                <span className="text-on-surface-variant">
                  : {product.stock}
                  {product.published ? "" : " · hidden"}
                </span>
                <LowMark />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function BarList({ rows }: { rows: { key: string; label: string; cents: number }[] }) {
  const peak = Math.max(1, ...rows.map((row) => row.cents));
  return (
    <ul className="mt-4 flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.key} className="grid grid-cols-[minmax(6rem,1fr)_minmax(4rem,1.4fr)_5.5rem] items-center gap-3 font-body text-body">
          <span className="text-primary">{row.label}</span>
          <span className="h-2 rounded-full bg-surface-container">
            <span className="block h-2 rounded-full bg-primary" style={{ width: `${(row.cents / peak) * 100}%` }} />
          </span>
          <span className="text-right tabular-nums text-on-surface-variant">{formatMoney(row.cents)}</span>
        </li>
      ))}
    </ul>
  );
}

function priorMoney(current: number, previous: number): string {
  return `Previous period ${formatMoney(previous)} · ${signedMoney(current - previous)}`;
}

function priorCount(current: number, previous: number): string {
  return `Previous period ${previous} · ${signedCount(current - previous)}`;
}

function signedMoney(cents: number): string {
  if (cents > 0) {
    return `+${formatMoney(cents)}`;
  }
  return formatMoney(cents);
}

function signedCount(value: number): string {
  if (value > 0) {
    return `+${value}`;
  }
  return String(value);
}

function labelStatus(value: string): string {
  if (!value) {
    return "";
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}
