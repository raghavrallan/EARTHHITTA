import Link from "next/link";
import { Suspense } from "react";
import { filterByStock, matchesQuery, parseDeskSearchQ, stockFilterParam, unitsSold } from "@/app/admin/desk";
import { DeskNotice, DeskTable, deskCell, deskHead, EmptyNote, LowMark } from "@/app/admin/desk-ui";
import { FormulationDialog, type FormulationDraft } from "@/components/admin/formulation-dialog";
import { RouteLoading } from "@/components/storefront/route-loading";
import { requireAdmin } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

interface CollectionOption {
  id: string;
  name: string;
}

type ProductRow = FormulationDraft;

interface SoldItem {
  product_id: string | null;
  quantity: number;
  order_id: string;
}

interface SoldOrder {
  id: string;
  status: string;
  payment_status: string;
}

export default function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string; stock?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <AdminProducts searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminProducts({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string; stock?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const query = parseDeskSearchQ(params.q);
  const stock = stockFilterParam(params.stock);
  const supabase = await createClient();
  const [productsResult, collectionsResult, itemsResult, ordersResult, settingsResult] = await Promise.all([
    supabase.from("products").select("*").order("sort_order"),
    supabase.from("collections").select("id, name").order("sort_order"),
    supabase.from("order_items").select("product_id, quantity, order_id"),
    supabase.from("orders").select("id, status, payment_status"),
    supabase.from("store_settings").select("low_stock_threshold").eq("id", 1).single(),
  ]);
  const failure =
    productsResult.error ?? collectionsResult.error ?? itemsResult.error ?? ordersResult.error ?? settingsResult.error;
  if (failure) {
    throw new Error(failure.message);
  }

  const collections = (collectionsResult.data ?? []) as CollectionOption[];
  const collectionName = new Map(collections.map((collection) => [collection.id, collection.name]));
  const products = (productsResult.data ?? []) as ProductRow[];
  const sold = unitsSold((ordersResult.data ?? []) as SoldOrder[], (itemsResult.data ?? []) as SoldItem[]);
  const threshold = settingsResult.data?.low_stock_threshold ?? 0;
  const stockFiltered = filterByStock(products, stock, threshold);
  const visible = stockFiltered.filter((product) =>
    matchesQuery(query, [product.name, product.slug, collectionName.get(product.collection_id)]),
  );
  const filterActive = Boolean(query) || stock === "low";

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
      <div className="flex flex-wrap items-center gap-4">
        <FormulationDialog collections={collections} returnTo="/admin/products" trigger="New formulation" />
        {filterActive ? (
          <p className="font-body text-body text-on-surface-variant">
            {stock === "low" ? `Showing stock at or under ${threshold}` : null}
            {stock === "low" && query ? ". " : null}
            {query ? `Matching “${query}”.` : null}{" "}
            <Link href="/admin/products" className="text-primary underline-offset-2 hover:underline">
              Clear
            </Link>
          </p>
        ) : null}
      </div>
      {visible.length === 0 ? (
        <EmptyNote>
          {filterActive
            ? stock === "low" && !query
              ? `No formulations at or under ${threshold} units.`
              : "No formulations match that filter."
            : "No formulations yet."}
        </EmptyNote>
      ) : (
        <DeskTable className="min-w-[52rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>Name</th>
              <th scope="col" className={deskHead}>Collection</th>
              <th scope="col" className={deskHead}>Price</th>
              <th scope="col" className={deskHead}>Stock</th>
              <th scope="col" className={deskHead}>Published</th>
              <th scope="col" className={deskHead}>Units sold (paid)</th>
              <th scope="col" className={deskHead}>
                <span className="sr-only">Edit</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((product) => {
              const low = product.stock <= threshold;
              return (
                <tr key={product.id}>
                  <td className={deskCell}>{product.name}</td>
                  <td className={deskCell}>{collectionName.get(product.collection_id) ?? "—"}</td>
                  <td className={`${deskCell} tabular-nums`}>{formatMoney(product.price_cents)}</td>
                  <td className={`${deskCell} tabular-nums`}>
                    {product.stock}
                    {low ? <LowMark /> : null}
                  </td>
                  <td className={deskCell}>{product.published ? "Published" : "Hidden"}</td>
                  <td className={`${deskCell} tabular-nums`}>{sold.get(product.id) ?? 0}</td>
                  <td className={deskCell}>
                    <FormulationDialog product={product} collections={collections} returnTo="/admin/products" trigger="Edit" />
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
