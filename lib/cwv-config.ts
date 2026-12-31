/**
 * Pure Core Web Vitals / image / route-caching helpers (PR 3G.4).
 * Deterministic constants for next.config.ts, Photo, and feature tests.
 * No I/O. No secrets.
 */

/** next/image output formats — AVIF first, WebP fallback (Hobby bandwidth). */
export const IMAGE_FORMATS = ["image/avif", "image/webp"] as const;

/**
 * Minimum TTL (seconds) for optimized `/_next/image` responses.
 * 31 days reduces re-optimization on Vercel Hobby; catalog URLs are stable.
 */
export const IMAGE_MINIMUM_CACHE_TTL_SECONDS = 2_678_400;

/** Brand icon file paths served via App Router metadata conventions. */
export const BRAND_ICON_PATHS = {
  favicon: "/favicon.ico",
  iconSvg: "/icon.svg",
  appleIcon: "/apple-icon.png",
} as const;

/** Exact brand mark colors (app/globals.css --color-primary / --color-surface). */
export const BRAND_ICON_COLORS = {
  primary: "#1e3423",
  surface: "#fdf9ef",
} as const;

/**
 * Responsive `sizes` presets matching storefront layout widths.
 * Avoid defaulting fill images to implicit 100vw on multi-column grids.
 */
export const IMAGE_SIZES = {
  /** Home / full-bleed LCP hero. */
  heroFullBleed: "100vw",
  /** Collection / philosophy side media (~40% desktop). */
  mediaForty: "(min-width: 1024px) 40vw, 100vw",
  /** Product grid / journal / collection tiles (3 / 2 / 1 cols). */
  productGrid: "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw",
  /** Collection strip (~3 cols from md). */
  collectionStrip: "(min-width: 768px) 33vw, 100vw",
  /** PDP primary photograph. */
  pdpPrimary: "(min-width: 1024px) 58vw, 100vw",
  /** Ritual companions / related tiles. */
  companionTile: "(min-width: 1024px) 30vw, 100vw",
  /** Story hero column. */
  storyHero: "(min-width: 1024px) 28rem, 100vw",
  /** Story / editorial secondary media. */
  storySecondary: "(min-width: 1024px) 40vw, 100vw",
  /** Story terroir / notebook tiles. */
  storyTile: "(min-width: 1024px) 25vw, 50vw",
  /** Journal article hero. */
  journalHero: "(min-width: 1024px) 1152px, 100vw",
  /** Journal inline figure. */
  journalFigure: "768px",
  /** Related product thumb in article. */
  journalThumb: "64px",
  /** Cart / bag line thumb. */
  cartThumb: "112px",
  /** Order line / pack-slip thumb. */
  orderThumb: "72px",
  /** Account profile recent-line thumb. */
  profileThumb: "56px",
  /** Account profile multi-formulation card thumb. */
  profileFormulationThumb: "160px",
  /** Account / admin order lead photograph. */
  orderLead: "(min-width: 1024px) 50vw, 100vw",
  /** Journal index featured hero. */
  journalFeatured: "(min-width: 1024px) 55vw, 100vw",
  /** Ingredients hero. */
  ingredientsHero: "(min-width: 1280px) 1200px, 100vw",
  /** Default Photo fill fallback when caller omits sizes. */
  photoDefault: "(min-width: 1024px) 40vw, 100vw",
} as const;

export type ImageSizesKey = keyof typeof IMAGE_SIZES;

/**
 * Path prefixes that must stay dynamic / uncached (session, cart, desk, APIs).
 * Public catalog/home/editorial routes are cacheable under cacheComponents.
 */
export const PERSONALIZED_ROUTE_PREFIXES = [
  "/cart",
  "/bag",
  "/checkout",
  "/account",
  "/admin",
  "/api",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
] as const;

/**
 * Exact public API paths whose *data* is served from `"use cache"` helpers.
 * Checked before the `/api` personalized prefix so routeCachePolicy can classify them.
 * Other `/api/*` routes stay dynamic.
 */
export const CACHEABLE_PUBLIC_API_PATHS = ["/api/home"] as const;

/** Public storefront prefixes that may use cached RSC / static shells. */
export const CACHEABLE_PUBLIC_ROUTE_PREFIXES = [
  "/",
  "/shop",
  "/products",
  "/journal",
  "/story",
  "/ingredients",
  "/pages",
  "/contact",
  "/search",
] as const;

export type RouteCachePolicy = "dynamic" | "cacheable";

/**
 * Classify a pathname for route-caching policy.
 * Personalized prefixes win; unknown paths default to dynamic (fail closed).
 */
export function routeCachePolicy(pathname: string): RouteCachePolicy {
  const path = normalizePathname(pathname);
  for (const exact of CACHEABLE_PUBLIC_API_PATHS) {
    if (path === exact) {
      return "cacheable";
    }
  }
  for (const prefix of PERSONALIZED_ROUTE_PREFIXES) {
    if (pathMatchesPrefix(path, prefix)) {
      return "dynamic";
    }
  }
  for (const prefix of CACHEABLE_PUBLIC_ROUTE_PREFIXES) {
    if (pathMatchesPrefix(path, prefix)) {
      return "cacheable";
    }
  }
  return "dynamic";
}

/** True when the path must never be treated as a static/cached segment. */
export function isPersonalizedRoute(pathname: string): boolean {
  return routeCachePolicy(pathname) === "dynamic";
}

function normalizePathname(pathname: string): string {
  if (!pathname) return "/";
  const withoutQuery = pathname.split("?")[0]?.split("#")[0] ?? "/";
  if (withoutQuery === "") return "/";
  const withSlash = withoutQuery.startsWith("/") ? withoutQuery : `/${withoutQuery}`;
  const lowered = withSlash.toLowerCase();
  return lowered.replace(/\/+$/, "") || "/";
}

function pathMatchesPrefix(path: string, prefix: string): boolean {
  if (prefix === "/") {
    return path === "/";
  }
  return path === prefix || path.startsWith(`${prefix}/`);
}

/** next.config.ts `images` fields (formats + TTL). remotePatterns stay host-derived. */
export function nextImageOptimizationConfig(): {
  formats: readonly ["image/avif", "image/webp"];
  minimumCacheTTL: number;
} {
  return {
    formats: IMAGE_FORMATS,
    minimumCacheTTL: IMAGE_MINIMUM_CACHE_TTL_SECONDS,
  };
}
