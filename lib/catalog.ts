export type ShopRitual = "" | "skincare" | "teas";

export type ShopSort = "featured" | "price-asc" | "price-desc" | "name";

export type ShopQuery = {
  q: string;
  ritual: ShopRitual;
  sort: ShopSort;
  page: number;
  collection: string;
  inStock: boolean;
};

export function averageRating(ratings: { rating: number }[]): number | null {
  if (ratings.length === 0) {
    return null;
  }
  return ratings.reduce((sum, review) => sum + review.rating, 0) / ratings.length;
}

export function formulationsForRitual<T extends { ritual: "skincare" | "teas" }>(
  products: T[],
  filter: "all" | "skincare" | "teas",
): T[] {
  if (filter === "all") {
    return products;
  }
  return products.filter((product) => product.ritual === filter);
}

export function collectionCountLabel(count: number): string {
  return count === 1 ? "View 1 formulation" : `View ${count} formulations`;
}

export function catalogSearchTerm(value: string): string {
  return value.replace(/[%_,]/g, "").trim();
}

/** Sanitize a collection slug; strip search wildcards and unsafe characters. */
export function shopCollectionParam(
  value: string | undefined,
  knownCollections?: readonly string[],
): string {
  const cleaned = catalogSearchTerm(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");
  if (!cleaned) {
    return "";
  }
  if (knownCollections && !knownCollections.includes(cleaned)) {
    return "";
  }
  return cleaned;
}

/** `in_stock=1` / `in_stock=true` → true; anything else → false. */
export function shopInStockParam(value: string | undefined): boolean {
  if (value == null) {
    return false;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true";
}

export function catalogPage(page: number | undefined): number {
  return Math.max(1, page ?? 1);
}

export function catalogPageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/**
 * Core `/shop` query parse (q, ritual, sort, page).
 * Unknown ritual/sort fall back cleanly. Facet fields live on {@link shopFacetsQuery}.
 */
export function shopQuery(params: {
  q?: string;
  ritual?: string;
  sort?: string;
  page?: string;
  collection?: string;
  in_stock?: string;
}): {
  q: string;
  ritual: ShopRitual;
  sort: ShopSort;
  page: number;
} {
  const ritual: ShopRitual = params.ritual === "skincare" || params.ritual === "teas" ? params.ritual : "";
  const sort: ShopSort =
    params.sort === "price-asc" || params.sort === "price-desc" || params.sort === "name" ? params.sort : "featured";
  return {
    q: params.q ?? "",
    ritual,
    sort,
    page: Number(params.page) || 1,
  };
}

/**
 * Full `/shop` facet parse: q, ritual, sort, page, collection, in_stock.
 * Extends {@link shopQuery}; unknown collection (when known slugs are provided) falls back to "".
 */
export function shopFacetsQuery(
  params: {
    q?: string;
    ritual?: string;
    sort?: string;
    page?: string;
    collection?: string;
    in_stock?: string;
  },
  options?: { knownCollections?: readonly string[] },
): ShopQuery {
  return {
    ...shopQuery(params),
    collection: shopCollectionParam(params.collection, options?.knownCollections),
    inStock: shopInStockParam(params.in_stock),
  };
}

export function shopPageHref(input: {
  q?: string;
  ritual: string;
  sort: string;
  page: number;
  collection?: string;
  inStock?: boolean;
}): string {
  const search = new URLSearchParams();
  if (input.q) {
    search.set("q", input.q);
  }
  if (input.ritual) {
    search.set("ritual", input.ritual);
  }
  if (input.collection) {
    search.set("collection", input.collection);
  }
  if (input.inStock) {
    search.set("in_stock", "1");
  }
  if (input.sort !== "featured") {
    search.set("sort", input.sort);
  }
  search.set("page", String(input.page));
  return `/shop?${search}`;
}

/** Clear all shop facets — clean `/shop` URL. */
export function shopClearHref(): string {
  return "/shop";
}
