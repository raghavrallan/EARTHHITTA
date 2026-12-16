import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { stockFilterParam, withQuery } from "@/app/admin/desk";
import { DeskNotice, DeskTable, deskCell, deskHead, EmptyNote, IncompleteNote, LowMark } from "@/app/admin/desk-ui";
import { ClearDeskDraft } from "@/components/admin/clear-desk-draft";
import { FormulationDialog, type FormulationDraft, type FormulationFormDraft } from "@/components/admin/formulation-dialog";
import { RouteLoading } from "@/components/storefront/route-loading";
import { requireAdmin } from "@/lib/auth";
import {
  DESK_PAGE_SIZE,
  deskPage,
  draftMatchesEdit,
  listIsIncomplete,
  orIlike,
  pageRange,
  PRODUCT_DRAFT_COOKIE,
} from "@/lib/desk-helpers";
import { formatMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

interface CollectionOption {
  id: string;
  name: string;
}

type ProductRow = FormulationDraft;

interface UnitsSoldRow {
  product_id: string;
  units: number | string;
}

export default function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string; stock?: string; edit?: string; page?: string }>;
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
  searchParams: Promise<{ notice?: string; q?: string; stock?: string; edit?: string; page?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const stock = stockFilterParam(params.stock);
  const page = deskPage(params.page);
  const { from, to } = pageRange(page);
  const jar = await cookies();
  const draftCookie = params.notice ? jar.get(PRODUCT_DRAFT_COOKIE)?.value : undefined;
  let rawDraft: FormulationFormDraft | null = null;
  if (draftCookie) {
    try {
      rawDraft = JSON.parse(draftCookie) as FormulationFormDraft;
    } catch {
      rawDraft = null;
    }
  }

  const supabase = await createClient();
  const settingsResult = await supabase.from("store_settings").select("low_stock_threshold").eq("id", 1).single();
  if (settingsResult.error) {
    throw new Error(settingsResult.error.message);
  }
  const threshold = settingsResult.data?.low_stock_threshold ?? 0;

  let productsRequest = supabase
    .from("products")
    .select("*", { count: "exact" })
    .order("sort_order")
    .range(from, to);
  if (query) {
    productsRequest = productsRequest.or([orIlike("name", query), orIlike("slug", query)].join(","));
  }
  if (stock === "low") {
    productsRequest = productsRequest.lte("stock", threshold);
  }
  const [productsResult, collectionsResult, unitsResult] = await Promise.all([
    productsRequest,
    supabase.from("collections").select("id, name").order("sort_order"),
    supabase.rpc("product_units_sold"),
  ]);
  const failure = productsResult.error ?? collectionsResult.error ?? unitsResult.error;
  if (failure) {
    throw new Error(failure.message);
  }

  const collections = (collectionsResult.data ?? []) as CollectionOption[];
  const collectionName = new Map(collections.map((collection) => [collection.id, collection.name]));
  const products = (productsResult.data ?? []) as ProductRow[];
  const sold = new Map<string, number>();
  for (const row of (unitsResult.data ?? []) as UnitsSoldRow[]) {
    sold.set(row.product_id, Number(row.units));
  }
  const incomplete = listIsIncomplete(productsResult.count, products.length, page);
  const editKey = params.edit?.trim() ?? "";
  const openNew = editKey === "new";
  let editingProduct = editKey && editKey !== "new" ? products.find((product) => product.id === editKey) : undefined;
  if (editKey && editKey !== "new" && !editingProduct) {
    const { data: edited } = await supabase.from("products").select("*").eq("id", editKey).maybeSingle();
    editingProduct = (edited as ProductRow | null) ?? undefined;
  }
  const draft =
    rawDraft && editKey && draftMatchesEdit(rawDraft.id, editKey) ? rawDraft : null;
  const hasMore = (productsResult.count ?? 0) > page * DESK_PAGE_SIZE;
  const filterActive = Boolean(query) || stock === "low";
  const listQuery = { q: query || undefined, stock: stock || undefined };

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
      {draft ? <ClearDeskDraft kind="product" /> : null}
      <div className="flex flex-wrap items-center gap-4">
        <FormulationDialog
          collections={collections}
          returnTo="/admin/products"
          trigger="New formulation"
          draft={openNew ? draft : null}
          autoOpen={openNew}
        />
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
      {incomplete ? (
        <IncompleteNote
          loaded={products.length}
          total={productsResult.count}
          page={page}
          prevHref={page > 1 ? withQuery("/admin/products", { ...listQuery, page: String(page - 1) }) : undefined}
          nextHref={hasMore ? withQuery("/admin/products", { ...listQuery, page: String(page + 1) }) : undefined}
        />
      ) : null}
      {products.length === 0 ? (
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
            {editingProduct && !products.some((product) => product.id === editingProduct.id) ? (
              <tr className="bg-surface-container">
                <td className={deskCell}>{editingProduct.name}</td>
                <td className={deskCell}>{collectionName.get(editingProduct.collection_id) ?? "—"}</td>
                <td className={`${deskCell} tabular-nums`}>{formatMoney(editingProduct.price_cents)}</td>
                <td className={`${deskCell} tabular-nums`}>{editingProduct.stock}</td>
                <td className={deskCell}>{editingProduct.published ? "Published" : "Hidden"}</td>
                <td className={`${deskCell} tabular-nums`}>{sold.get(editingProduct.id) ?? 0}</td>
                <td className={deskCell}>
                  <FormulationDialog
                    product={editingProduct}
                    collections={collections}
                    returnTo="/admin/products"
                    trigger="Editing"
                    draft={draft}
                    autoOpen
                  />
                </td>
              </tr>
            ) : null}
            {products.map((product) => {
              const low = product.stock <= threshold;
              const openThis = editingProduct?.id === product.id;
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
                    <FormulationDialog
                      product={product}
                      collections={collections}
                      returnTo="/admin/products"
                      trigger={openThis ? "Editing" : "Edit"}
                      draft={openThis ? draft : null}
                      autoOpen={openThis}
                    />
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
