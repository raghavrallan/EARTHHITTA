import type { Metadata, MetadataRoute } from "next";
import { cacheLife, cacheTag } from "next/cache";
import {
  CACHE_TAG_CATEGORIES,
  CACHE_TAG_JOURNAL,
  CACHE_TAG_PRODUCTS,
} from "@/lib/cache/public-catalog-tags";
import { policyLinks } from "@/lib/navigation";
import { createPublicClient } from "@/lib/supabase/public";

/** Production storefront origin while no custom domain is configured. */
export const PRODUCTION_SITE_ORIGIN = "https://earthhitta.vercel.app";

const privatePrefixes = ["/admin", "/account", "/cart", "/checkout", "/api", "/oauth"] as const;

export function siteOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (configured) {
    return configured;
  }
  // Production default is the storefront hostname, not the ephemeral VERCEL_URL.
  if (process.env.VERCEL_ENV === "production") {
    return PRODUCTION_SITE_ORIGIN;
  }
  const vercelHost = process.env.VERCEL_URL?.trim().replace(/\/$/, "");
  if (vercelHost) {
    return vercelHost.startsWith("http://") || vercelHost.startsWith("https://")
      ? vercelHost
      : `https://${vercelHost}`;
  }
  return PRODUCTION_SITE_ORIGIN;
}

/** Absolute canonical URL for a path that starts with `/`. */
export function absoluteUrl(path: string): string {
  const origin = siteOrigin();
  if (path === "/" || path === "") {
    return origin;
  }
  return `${origin}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * Indexing is on only for production deployments whose resolved origin matches
 * the configured production site (NEXT_PUBLIC_SITE_URL when set, else the
 * earthhitta.vercel.app default). Preview hosts stay fully noindex even when
 * VERCEL_URL differs from branch aliases.
 */
export function allowsSearchIndexing(): boolean {
  if (process.env.VERCEL_ENV !== "production") {
    return false;
  }
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  const productionOrigin = configured || PRODUCTION_SITE_ORIGIN;
  return siteOrigin() === productionOrigin;
}

export function privatePath(pathname: string): boolean {
  return privatePrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function robotsForPath(pathname: string): NonNullable<Metadata["robots"]> {
  if (!allowsSearchIndexing() || privatePath(pathname)) {
    return { index: false, follow: false };
  }
  return { index: true, follow: true };
}

export const noindexRobots: NonNullable<Metadata["robots"]> = { index: false, follow: false };

export function publicPageMetadata(input: {
  path: string;
  title: string;
  description?: string | null;
  image?: string | null;
  type?: "website" | "article";
}): Metadata {
  const url = absoluteUrl(input.path);
  const description = input.description?.trim() || undefined;
  return {
    title: input.title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: input.title,
      description,
      url,
      siteName: "EARTHHITTA",
      type: input.type ?? "website",
      ...(input.image ? { images: [{ url: input.image }] } : {}),
    },
    robots: robotsForPath(input.path),
  };
}

export function privatePageMetadata(input: {
  path: string;
  title: string;
  description?: string | null;
}): Metadata {
  return {
    title: input.title,
    description: input.description?.trim() || undefined,
    robots: noindexRobots,
  };
}

/** Schema.org Offer price mirrors the storefront display (paise → rupees). */
export function offerPriceFromCents(priceCents: number): string {
  return (priceCents / 100).toFixed(2);
}

export function productJsonLd(product: {
  name: string;
  summary: string;
  description: string;
  image: string;
  slug: string;
  priceCents: number;
  stock: number;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.summary || product.description,
    image: product.image,
    url: absoluteUrl(`/products/${product.slug}`),
    offers: {
      "@type": "Offer",
      url: absoluteUrl(`/products/${product.slug}`),
      priceCurrency: "INR",
      price: offerPriceFromCents(product.priceCents),
      availability:
        product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };
}

/** Escape `<` so DB text cannot break out of a JSON-LD script tag. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function robotsDisallowPaths(): string[] {
  return [...privatePrefixes];
}

export function buildRobots(): MetadataRoute.Robots {
  const sitemap = absoluteUrl("/sitemap.xml");
  if (!allowsSearchIndexing()) {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
      sitemap,
    };
  }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: robotsDisallowPaths(),
    },
    sitemap,
  };
}

const staticPublicPaths = [
  "/",
  "/shop",
  "/story",
  "/ingredients",
  "/journal",
  "/contact",
  ...policyLinks.map((link) => link.href),
] as const;

/**
 * Public sitemap rows (published products / collections / journal only).
 * Cache wrapper: {@link getCachedSitemapEntries} — keep this free of `"use cache"`
 * so Node feature tests can exercise the query without Next cacheComponents.
 */
export async function buildSitemapEntries(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  const staticEntries: MetadataRoute.Sitemap = staticPublicPaths.map((path) => ({
    url: path === "/" ? origin : `${origin}${path}`,
  }));

  const supabase = createPublicClient();
  const [productsResult, collectionsResult, postsResult] = await Promise.all([
    supabase.from("products").select("slug, created_at").eq("published", true),
    supabase.from("collections").select("slug"),
    supabase.from("journal_posts").select("slug, published_at").eq("published", true),
  ]);

  if (productsResult.error) {
    throw new Error(productsResult.error.message);
  }
  if (collectionsResult.error) {
    throw new Error(collectionsResult.error.message);
  }
  if (postsResult.error) {
    throw new Error(postsResult.error.message);
  }

  const productEntries: MetadataRoute.Sitemap = (productsResult.data ?? []).map((row) => ({
    url: `${origin}/products/${row.slug}`,
    lastModified: row.created_at ? new Date(row.created_at) : undefined,
  }));

  const collectionEntries: MetadataRoute.Sitemap = (collectionsResult.data ?? []).map((row) => ({
    url: `${origin}/shop/${row.slug}`,
  }));

  const postEntries: MetadataRoute.Sitemap = (postsResult.data ?? []).map((row) => ({
    url: `${origin}/journal/${row.slug}`,
    lastModified: row.published_at ? new Date(row.published_at) : undefined,
  }));

  return [...staticEntries, ...collectionEntries, ...productEntries, ...postEntries];
}

/** Cached public sitemap — anon client only; tags match catalog/journal publishes. */
export async function getCachedSitemapEntries(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("days");
  cacheTag(CACHE_TAG_PRODUCTS, CACHE_TAG_CATEGORIES, CACHE_TAG_JOURNAL);
  return buildSitemapEntries();
}
