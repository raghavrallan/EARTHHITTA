import Link from "next/link";
import { Suspense } from "react";
import { matchesQuery } from "@/app/admin/desk";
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
}

export default function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string }>;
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
  searchParams: Promise<{ notice?: string; q?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const supabase = await createClient();
  const [productsResult, collectionsResult, itemsResult, ordersResult, settingsResult] = await Promise.all([
    supabase.from("products").select("*").order("sort_order"),
    supabase.from("collections").select("id, name").order("sort_order"),
    supabase.from("order_items").select("product_id, quantity, order_id"),
    supabase.from("orders").select("id, status"),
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
  const activeOrders = new Set(
    ((ordersResult.data ?? []) as SoldOrder[]).filter((order) => order.status !== "cancelled").map((order) => order.id),
  );
  const sold = new Map<string, number>();
  for (const item of (itemsResult.data ?? []) as SoldItem[]) {
    if (!item.product_id || !activeOrders.has(item.order_id)) {
      continue;
    }
    sold.set(item.product_id, (sold.get(item.product_id) ?? 0) + item.quantity);
  }
  const threshold = settingsResult.data?.low_stock_threshold ?? 0;
  const visible = products.filter((product) => matchesQuery(query, [product.name, product.slug, collectionName.get(product.collection_id)]));

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
      <div className="flex flex-wrap items-center gap-4">
        <FormulationDialog collections={collections} returnTo="/admin/products" trigger="New formulation" />
        {query ? (
          <p className="font-body text-body text-on-surface-variant">
            Matching “{query}”.{" "}
            <Link href="/admin/products" className="text-primary underline-offset-2 hover:underline">
              Clear
            </Link>
          </p>
        ) : null}
      </div>
      {visible.length === 0 ? (
        <EmptyNote>{query ? "No formulations match that search." : "No formulations yet."}</EmptyNote>
      ) : (
        <DeskTable className="min-w-[52rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>Name</th>
              <th scope="col" className={deskHead}>Collection</th>
              <th scope="col" className={deskHead}>Price</th>
              <th scope="col" className={deskHead}>Stock</th>
              <th scope="col" className={deskHead}>Published</th>
              <th scope="col" className={deskHead}>Units sold</th>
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
