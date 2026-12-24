import type { Ritual } from "@/lib/types";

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

/** Current PDP product context for ritual-pairing companions. */
export type CompanionCurrent = {
  id: string;
  ritual: Ritual;
  collectionId?: string;
  collectionSlug?: string;
};

/** Candidate row shape for {@link rankCompanionProducts}. */
export type CompanionCandidate = {
  id: string;
  ritual: Ritual;
  collectionId?: string;
  collectionSlug?: string;
  /** When present, `false` excludes the row. Missing or `true` keeps it. */
  published?: boolean;
};

function sameCompanionCollection(current: CompanionCurrent, candidate: CompanionCandidate): boolean {
  if (current.collectionId && candidate.collectionId) {
    return current.collectionId === candidate.collectionId;
  }
  if (current.collectionSlug && candidate.collectionSlug) {
    return current.collectionSlug === candidate.collectionSlug;
  }
  return false;
}

/**
 * Rank ritual-pairing companions for the PDP.
 * Excludes self and unpublished (`published === false`), ranks same-`ritual`
 * ahead of same-collection fallback, dedupes with the ritual tier winning,
 * preserves input order within each tier, and caps at `limit` (default 3).
 */
export function rankCompanionProducts<T extends CompanionCandidate>(
  current: CompanionCurrent,
  candidates: readonly T[],
  limit = 3,
): T[] {
  const capped = Math.max(0, Math.floor(limit));
  if (capped === 0) {
    return [];
  }

  const eligible = candidates.filter((candidate) => candidate.id !== current.id && candidate.published !== false);

  const seen = new Set<string>();
  const ritualTier: T[] = [];
  for (const candidate of eligible) {
    if (seen.has(candidate.id)) {
      continue;
    }
    if (candidate.ritual === current.ritual) {
      seen.add(candidate.id);
      ritualTier.push(candidate);
    }
  }

  const collectionTier: T[] = [];
  for (const candidate of eligible) {
    if (seen.has(candidate.id)) {
      continue;
    }
    if (sameCompanionCollection(current, candidate)) {
      seen.add(candidate.id);
      collectionTier.push(candidate);
    }
  }

  return [...ritualTier, ...collectionTier].slice(0, capped);
}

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
