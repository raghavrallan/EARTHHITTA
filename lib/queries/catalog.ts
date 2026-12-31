import { cacheLife, cacheTag } from "next/cache";
import { averageRating, catalogPage, catalogSearchTerm, rankCompanionProducts } from "@/lib/catalog";
import {
  CACHE_TAG_CATEGORIES,
  CACHE_TAG_JOURNAL,
  CACHE_TAG_PRODUCTS,
  productCacheTag,
  reviewsCacheTag,
} from "@/lib/cache/public-catalog-tags";
import { CACHED_STOCK_PLACEHOLDER } from "@/lib/queries/live-stock";
import { createPublicClient } from "@/lib/supabase/public";
import type {
  BadgeTone,
  Product,
  ProductImage,
  ProductVariant,
  Ritual,
} from "@/lib/types";
import { parseResultsPanel, parseRitualSteps } from "@/lib/validation";

export interface CatalogQuery {
  collectionSlug?: string;
  ritual?: Ritual | "";
  q?: string;
  sort?: "featured" | "price-asc" | "price-desc" | "name";
  page?: number;
  /** When true, only products with `products.stock > 0` (variants do not carry stock). Live path — not cached. */
  inStock?: boolean;
}

export interface ShopCollectionOption {
  slug: string;
  name: string;
}

export interface CatalogPage {
  products: Product[];
  total: number;
  page: number;
  pageSize: number;
  collection: {
    slug: string;
    name: string;
    eyebrow: string;
    headline: string | null;
    description: string;
    image: string;
    imageAlt: string;
  } | null;
}

const pageSize = 12;

interface ProductRow {
  id: string;
  slug: string;
  name: string;
  ritual: Ritual;
  latin: string;
  badge: string;
  badge_tone: BadgeTone;
  price_cents: number;
  stock: number;
  summary: string;
  description: string;
  image_url: string;
  image_alt: string;
}

export function mapProduct(row: ProductRow, ratings: { rating: number }[] = []): Product & { description: string } {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    priceCents: row.price_cents,
    ritual: row.ritual,
    latin: row.latin,
    badge: row.badge,
    badgeTone: row.badge_tone,
    rating: averageRating(ratings),
    reviewCount: ratings.length,
    summary: row.summary,
    description: row.description,
    image: row.image_url,
    imageAlt: row.image_alt,
    stock: row.stock,
  };
}

/** Strip shelf units from a cached catalog row (overlay via live-stock on the page). */
function withoutCachedStock<T extends { stock: number }>(product: T): T {
  return { ...product, stock: CACHED_STOCK_PLACEHOLDER };
}


async function fetchCatalogPage(query: CatalogQuery): Promise<CatalogPage> {
  const supabase = createPublicClient();
  const page = catalogPage(query.page);
  let collection: CatalogPage["collection"] = null;
  let collectionId: string | null = null;

  if (query.collectionSlug) {
    const { data, error } = await supabase
      .from("collections")
      .select("id, slug, name, eyebrow, headline, description, image_url, image_alt")
      .eq("slug", query.collectionSlug)
      .maybeSingle();
    if (error) {
      throw new Error(error.message);
    }
    if (!data) {
      return { products: [], total: 0, page, pageSize, collection: null };
    }
    collection = {
      slug: data.slug,
      name: data.name,
      eyebrow: data.eyebrow,
      headline: data.headline ?? null,
      description: data.description,
      image: data.image_url,
      imageAlt: data.image_alt,
    };
    collectionId = data.id;
  }

  let request = supabase
    .from("products")
    .select(
      "id, slug, name, ritual, latin, badge, badge_tone, price_cents, stock, summary, description, image_url, image_alt",
      { count: "exact" },
    )
    .eq("published", true);

  if (collectionId) {
    request = request.eq("collection_id", collectionId);
  }
  if (query.ritual === "skincare" || query.ritual === "teas") {
    request = request.eq("ritual", query.ritual);
  }
  if (query.inStock) {
    request = request.gt("stock", 0);
  }
  if (query.q) {
    const term = catalogSearchTerm(query.q);
    if (term) {
      request = request.or(`name.ilike.%${term}%,summary.ilike.%${term}%,latin.ilike.%${term}%`);
    }
  }

  if (query.sort === "price-asc") {
    request = request.order("price_cents", { ascending: true });
  } else if (query.sort === "price-desc") {
    request = request.order("price_cents", { ascending: false });
  } else if (query.sort === "name") {
    request = request.order("name", { ascending: true });
  } else {
    request = request.order("sort_order", { ascending: true });
  }

  const from = (page - 1) * pageSize;
  // Products page and the global ratings RPC are independent — run together.
  const [pageResult, ratings] = await Promise.all([
    request.range(from, from + pageSize - 1),
    ratingsForAll(),
  ]);
  if (pageResult.error) {
    throw new Error(pageResult.error.message);
  }

  const rows = (pageResult.data ?? []) as ProductRow[];
  return {
    products: rows.map((row) => mapProduct(row, ratings.get(row.id) ?? [])),
    total: pageResult.count ?? 0,
    page,
    pageSize,
    collection,
  };
}

/**
 * Public shop/catalog list. Cached when not filtering by live stock.
 * `inStock` stays uncached so membership tracks the shelf.
 */
export async function listCatalog(query: CatalogQuery): Promise<CatalogPage> {
  if (query.inStock) {
    return fetchCatalogPage(query);
  }
  return listCatalogCached(query);
}

async function listCatalogCached(query: CatalogQuery): Promise<CatalogPage> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG_PRODUCTS, CACHE_TAG_CATEGORIES);
  const page = await fetchCatalogPage({ ...query, inStock: false });
  return {
    ...page,
    products: page.products.map(withoutCachedStock),
  };
}

const productPageColumns =
  "id, slug, name, ritual, latin, badge, badge_tone, price_cents, stock, summary, description, image_url, image_alt, collection_id";

function missingPdpColumns(message: string): boolean {
  return message.includes("ritual_steps") || message.includes("results_panel");
}

export async function getProductBySlug(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG_PRODUCTS, productCacheTag(slug));

  const supabase = createPublicClient();
  const first = await supabase
    .from("products")
    .select(`${productPageColumns}, ritual_steps, results_panel`)
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();

  let data: (ProductRow & {
    collection_id: string;
    ritual_steps?: unknown;
    results_panel?: unknown;
  }) | null = first.data;
  let error = first.error;
  if (error && missingPdpColumns(error.message)) {
    console.error("products ritual/results columns missing", error.message);
    const fallback = await supabase
      .from("products")
      .select(productPageColumns)
      .eq("slug", slug)
      .eq("published", true)
      .maybeSingle();
    data = fallback.data;
    error = fallback.error;
  }

  if (error) {
    throw new Error(error.message);
  }
  if (!data) {
    return null;
  }

  const [collectionResult, imagesResult, variantsResult, ratings] = await Promise.all([
    supabase.from("collections").select("slug, name").eq("id", data.collection_id).maybeSingle(),
    supabase
      .from("product_images")
      .select("id, url, alt, sort_order")
      .eq("product_id", data.id)
      .order("sort_order"),
    supabase
      .from("product_variants")
      .select("id, label, price_cents, sku, sort_order, active")
      .eq("product_id", data.id)
      .eq("active", true)
      .order("sort_order"),
    ratingsFor([data.id]),
  ]);

  // Missing tables or query failures must not leak Postgres/PostgREST text to the page.
  // Empty galleries match "render fine when the new fields are empty" until migrations land.
  if (imagesResult.error) {
    console.error("product_images read failed", imagesResult.error.message);
  }
  if (variantsResult.error) {
    console.error("product_variants read failed", variantsResult.error.message);
  }

  const images: ProductImage[] = (imagesResult.error ? [] : (imagesResult.data ?? [])).map((row) => ({
    id: row.id,
    url: row.url,
    alt: row.alt,
    sortOrder: row.sort_order,
  }));
  const variants: ProductVariant[] = (variantsResult.error ? [] : (variantsResult.data ?? [])).map((row) => ({
    id: row.id,
    label: row.label,
    priceCents: row.price_cents,
    sku: row.sku,
    sortOrder: row.sort_order,
    active: row.active,
  }));

  return withoutCachedStock({
    ...mapProduct(data as ProductRow, ratings.get(data.id) ?? []),
    collectionId: String(data.collection_id),
    collectionSlug: collectionResult.data?.slug ?? "shop",
    collectionName: collectionResult.data?.name ?? "Shop",
    images,
    variants,
    ritualSteps: parseRitualSteps(data.ritual_steps ?? null),
    resultsPanel: parseResultsPanel(data.results_panel ?? null),
  });
}

/** Published formulations for editorial asides, ordered by shop sort. */
/** Nav collections for `/shop` facet pills (same public read as the storefront frame). */
export async function listShopCollections(): Promise<ShopCollectionOption[]> {
  "use cache";
  cacheLife("days");
  cacheTag(CACHE_TAG_CATEGORIES);

  const supabase = createPublicClient();
  const { data, error } = await supabase.from("collections").select("slug, name").order("sort_order");
  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []).map((row) => ({ slug: row.slug, name: row.name }));
}

export async function listPublishedProducts(limit = 3): Promise<Product[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG_PRODUCTS);

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("products")
    .select(
      "id, slug, name, ritual, latin, badge, badge_tone, price_cents, stock, summary, description, image_url, image_alt",
    )
    .eq("published", true)
    .order("sort_order")
    .limit(limit);
  if (error) {
    throw new Error(error.message);
  }
  const rows = (data ?? []) as ProductRow[];
  const ratings = await ratingsFor(rows.map((row) => row.id));
  return rows.map((row) => withoutCachedStock(mapProduct(row, ratings.get(row.id) ?? [])));
}

/**
 * Published companions for the PDP: same-ritual first, then same-collection
 * fallback, capped at 3, excluding the current product. Ranking is pure via
 * {@link rankCompanionProducts}; the query keeps `.eq("published", true)` + RLS.
 */
export async function listCompanionProducts(current: {
  id: string;
  ritual: Ritual;
  collectionId: string;
}): Promise<Product[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG_PRODUCTS);

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("products")
    .select(
      "id, slug, name, ritual, latin, badge, badge_tone, price_cents, stock, summary, description, image_url, image_alt, collection_id",
    )
    .eq("published", true)
    .neq("id", current.id)
    .or(`ritual.eq.${current.ritual},collection_id.eq.${current.collectionId}`)
    .order("sort_order");
  if (error) {
    throw new Error(error.message);
  }

  const rows = (data ?? []) as (ProductRow & { collection_id: string })[];
  const candidates = rows.map((row) => ({
    ...row,
    collectionId: row.collection_id,
    published: true as const,
  }));
  const picked = rankCompanionProducts(
    {
      id: current.id,
      ritual: current.ritual,
      collectionId: current.collectionId,
    },
    candidates,
    3,
  );
  const ratings = await ratingsFor(picked.map((row) => row.id));
  return picked.map((row) =>
    withoutCachedStock({
      ...mapProduct(row, ratings.get(row.id) ?? []),
      collectionId: row.collection_id,
    }),
  );
}

/** Approved public reviews for a product (PDP). */
export async function listProductReviews(productId: string, limit = 20) {
  "use cache";
  cacheLife("hours");
  cacheTag(reviewsCacheTag(productId), CACHE_TAG_PRODUCTS);

  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("list_reviews", {
    p_product: productId,
    p_limit: limit,
  });
  if (error) {
    throw new Error(error.message);
  }
  return data ?? [];
}

/** Full ratings map from the public RPC (not filtered by product ids). */
async function ratingsForAll() {
  const grouped = new Map<string, { rating: number }[]>();
  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("review_rating_rows");
  if (error) {
    throw new Error(error.message);
  }
  for (const row of data ?? []) {
    const list = grouped.get(row.product_id) ?? [];
    list.push({ rating: row.rating });
    grouped.set(row.product_id, list);
  }
  return grouped;
}

async function ratingsFor(ids: string[]) {
  if (ids.length === 0) {
    return new Map<string, { rating: number }[]>();
  }
  return ratingsForAll();
}

export async function searchJournal(term: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG_JOURNAL);

  const supabase = createPublicClient();
  const clean = catalogSearchTerm(term);
  if (!clean) {
    return [];
  }
  const { data, error } = await supabase
    .from("journal_posts")
    .select("slug, title, excerpt, category")
    .eq("published", true)
    .or(`title.ilike.%${clean}%,excerpt.ilike.%${clean}%`)
    .limit(12);
  if (error) {
    throw new Error(error.message);
  }
  return data ?? [];
}
