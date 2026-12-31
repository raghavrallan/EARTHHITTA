/**
 * Live product stock — never `"use cache"`.
 *
 * Catalog content (name, price, images, …) may be cached; shelf units change
 * inside SQL on checkout / reservation / stale-order expiry without `updateTag`.
 * UI badges and add-to-bag enabled state must call this (or cart/checkout RPCs).
 */
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/public";
import type { Product } from "@/lib/types";

/** Placeholder stock on cached catalog rows — fail closed (sold out) if overlay is skipped. */
export const CACHED_STOCK_PLACEHOLDER = 0;

const fetchLiveProductStocks = cache(async (idKey: string): Promise<Map<string, number>> => {
  const stocks = new Map<string, number>();
  const ids = idKey ? idKey.split(",") : [];
  if (ids.length === 0) {
    return stocks;
  }

  const supabase = createPublicClient();
  const { data, error } = await supabase.from("products").select("id, stock").in("id", ids);
  if (error) {
    throw new Error(error.message);
  }
  for (const row of data ?? []) {
    stocks.set(row.id, row.stock);
  }
  return stocks;
});

export async function getLiveProductStocks(
  productIds: string[],
): Promise<Map<string, number>> {
  const ids = [...new Set(productIds.filter(Boolean))].sort();
  return fetchLiveProductStocks(ids.join(","));
}

export async function withLiveStock<T extends { id: string; stock: number }>(
  products: T[],
): Promise<T[]> {
  if (products.length === 0) {
    return products;
  }
  const stocks = await getLiveProductStocks(products.map((product) => product.id));
  return products.map((product) => ({
    ...product,
    stock: stocks.get(product.id) ?? CACHED_STOCK_PLACEHOLDER,
  }));
}

export async function withLiveProductStock<T extends Product>(product: T): Promise<T> {
  const stocks = await getLiveProductStocks([product.id]);
  return {
    ...product,
    stock: stocks.get(product.id) ?? CACHED_STOCK_PLACEHOLDER,
  };
}
