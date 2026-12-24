// feature: cwv-caching-favicon
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  BRAND_ICON_COLORS,
  BRAND_ICON_PATHS,
  CACHEABLE_PUBLIC_ROUTE_PREFIXES,
  IMAGE_FORMATS,
  IMAGE_MINIMUM_CACHE_TTL_SECONDS,
  IMAGE_SIZES,
  PERSONALIZED_ROUTE_PREFIXES,
  isPersonalizedRoute,
  nextImageOptimizationConfig,
  routeCachePolicy,
} from "../../lib/cwv-config.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

function readRepoBytes(relPath: string): Buffer {
  return readFileSync(join(repoRoot, relPath));
}

function assertExistsNonEmpty(relPath: string): void {
  const abs = join(repoRoot, relPath);
  assert.equal(existsSync(abs), true, `${relPath} must exist`);
  assert.ok(statSync(abs).size > 0, `${relPath} must be non-empty`);
}

// --- IMAGE_FORMATS / TTL / nextImageOptimizationConfig -----------------------

test("IMAGE_FORMATS is AVIF then WebP", () => {
  assert.deepEqual(IMAGE_FORMATS, ["image/avif", "image/webp"]);
});

test("IMAGE_MINIMUM_CACHE_TTL_SECONDS is 31 days (2_678_400)", () => {
  assert.equal(IMAGE_MINIMUM_CACHE_TTL_SECONDS, 2_678_400);
  assert.equal(IMAGE_MINIMUM_CACHE_TTL_SECONDS, 31 * 24 * 60 * 60);
});

test("nextImageOptimizationConfig returns formats and minimumCacheTTL from constants", () => {
  const config = nextImageOptimizationConfig();
  assert.deepEqual(config.formats, IMAGE_FORMATS);
  assert.equal(config.minimumCacheTTL, IMAGE_MINIMUM_CACHE_TTL_SECONDS);
  assert.deepEqual(config, {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2_678_400,
  });
});

// --- Brand icon paths & colors -----------------------------------------------

test("BRAND_ICON_PATHS point at App Router icon routes", () => {
  assert.deepEqual(BRAND_ICON_PATHS, {
    favicon: "/favicon.ico",
    iconSvg: "/icon.svg",
    appleIcon: "/apple-icon.png",
  });
});

test("BRAND_ICON_COLORS match Earthhitta primary and surface", () => {
  assert.deepEqual(BRAND_ICON_COLORS, {
    primary: "#1e3423",
    surface: "#fdf9ef",
  });
});

// --- IMAGE_SIZES presets -----------------------------------------------------

test("IMAGE_SIZES presets are all non-empty strings", () => {
  const keys = Object.keys(IMAGE_SIZES) as Array<keyof typeof IMAGE_SIZES>;
  assert.ok(keys.length >= 18, "expected the full IMAGE_SIZES preset set");
  for (const key of keys) {
    const value = IMAGE_SIZES[key];
    assert.equal(typeof value, "string", key);
    assert.ok(value.trim().length > 0, `${key} must be non-empty`);
  }
});

test("IMAGE_SIZES.heroFullBleed is 100vw; grid/thumb presets are layout-scoped", () => {
  assert.equal(IMAGE_SIZES.heroFullBleed, "100vw");

  const layoutScoped: Array<keyof typeof IMAGE_SIZES> = [
    "productGrid",
    "collectionStrip",
    "companionTile",
    "mediaForty",
    "pdpPrimary",
    "photoDefault",
    "cartThumb",
    "orderThumb",
    "profileThumb",
    "journalThumb",
    "journalFigure",
  ];
  for (const key of layoutScoped) {
    assert.notEqual(
      IMAGE_SIZES[key],
      "100vw",
      `${key} must not default to bare 100vw`,
    );
  }
});

// --- Route prefix sets -------------------------------------------------------

test("PERSONALIZED_ROUTE_PREFIXES and CACHEABLE_PUBLIC_ROUTE_PREFIXES are disjoint", () => {
  assert.deepEqual([...PERSONALIZED_ROUTE_PREFIXES], [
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
  ]);
  assert.deepEqual([...CACHEABLE_PUBLIC_ROUTE_PREFIXES], [
    "/",
    "/shop",
    "/products",
    "/journal",
    "/story",
    "/ingredients",
    "/pages",
    "/contact",
    "/search",
  ]);

  const personalized = new Set<string>(PERSONALIZED_ROUTE_PREFIXES);
  for (const prefix of CACHEABLE_PUBLIC_ROUTE_PREFIXES) {
    assert.equal(
      personalized.has(prefix),
      false,
      `${prefix} must not appear in both prefix lists`,
    );
  }
});

// --- routeCachePolicy / isPersonalizedRoute ----------------------------------

test("personalized prefixes and nested paths are dynamic", () => {
  const personalizedPaths = [
    "/cart",
    "/cart/items",
    "/bag",
    "/checkout",
    "/account",
    "/account/orders/123",
    "/admin",
    "/admin/orders",
    "/api/health",
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password",
  ];
  for (const path of personalizedPaths) {
    assert.equal(routeCachePolicy(path), "dynamic", path);
    assert.equal(isPersonalizedRoute(path), true, path);
  }
});

test("cacheable public prefixes and nested paths are cacheable", () => {
  const cacheablePaths = [
    "/",
    "/shop",
    "/shop/kumkumadi",
    "/products/oil",
    "/journal",
    "/journal/post-1",
    "/story",
    "/ingredients",
    "/pages/shipping",
    "/contact",
    "/search",
  ];
  for (const path of cacheablePaths) {
    assert.equal(routeCachePolicy(path), "cacheable", path);
    assert.equal(isPersonalizedRoute(path), false, path);
  }
});

test("routeCachePolicy normalizes query, hash, trailing slash, missing slash, and empty", () => {
  assert.equal(routeCachePolicy("/shop?foo=1"), "cacheable");
  assert.equal(isPersonalizedRoute("/shop?foo=1"), false);
  assert.equal(routeCachePolicy("/cart?foo=1"), "dynamic");
  assert.equal(isPersonalizedRoute("/cart?foo=1"), true);

  assert.equal(routeCachePolicy("/shop#top"), "cacheable");
  assert.equal(routeCachePolicy("/cart#top"), "dynamic");

  assert.equal(routeCachePolicy("/shop/"), "cacheable");
  assert.equal(routeCachePolicy("/cart/"), "dynamic");

  assert.equal(routeCachePolicy("shop"), "cacheable");
  assert.equal(routeCachePolicy("cart"), "dynamic");

  assert.equal(routeCachePolicy(""), "cacheable");
  assert.equal(isPersonalizedRoute(""), false);
  assert.equal(routeCachePolicy(""), routeCachePolicy("/"));
});

test("unknown and fail-closed prefix-boundary paths stay dynamic", () => {
  const failClosed = [
    "/unknown",
    "/shopper",
    "/administer",
    "/cartridge",
  ];
  for (const path of failClosed) {
    assert.equal(routeCachePolicy(path), "dynamic", path);
    assert.equal(isPersonalizedRoute(path), true, path);
  }
});

// --- Brand icon binary / SVG contract ----------------------------------------

test("app/favicon.ico exists with a valid multi-size ICO header", () => {
  assertExistsNonEmpty("app/favicon.ico");
  const bytes = readRepoBytes("app/favicon.ico");
  assert.equal(bytes[0], 0x00);
  assert.equal(bytes[1], 0x00);
  assert.equal(bytes[2], 0x01);
  assert.equal(bytes[3], 0x00);
  const imageCount = bytes.readUInt16LE(4);
  assert.ok(imageCount >= 2, `ICO image count must be >= 2, got ${imageCount}`);
});

test("app/apple-icon.png exists as a valid 180×180 PNG", () => {
  assertExistsNonEmpty("app/apple-icon.png");
  const bytes = readRepoBytes("app/apple-icon.png");
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.ok(bytes.subarray(0, 8).equals(signature), "PNG signature mismatch");
  assert.equal(bytes.subarray(12, 16).toString("ascii"), "IHDR");
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  assert.equal(width, 180);
  assert.equal(height, 180);
});

test("app/icon.svg exists with brand colors #1e3423 and #fdf9ef", () => {
  assertExistsNonEmpty("app/icon.svg");
  const svg = readRepo("app/icon.svg");
  assert.match(svg, /<svg\b/i);
  assert.match(svg, /#1e3423/i);
  assert.match(svg, /#fdf9ef/i);
  assert.equal(svg.includes(BRAND_ICON_COLORS.primary), true);
  assert.equal(svg.includes(BRAND_ICON_COLORS.surface), true);
});

// --- Layout / next.config / Photo / vercel wiring ----------------------------

test("app/layout.tsx does not define conflicting manual icons metadata or link rel=icon", () => {
  const layout = readRepo("app/layout.tsx");
  assert.doesNotMatch(layout, /\bicons\s*:/);
  assert.doesNotMatch(layout, /<link[^>]*\brel=["']icon["']/i);
  assert.doesNotMatch(layout, /<link[^>]*\brel=["']apple-touch-icon["']/i);
});

test("next.config.ts wires nextImageOptimizationConfig while preserving cache and host allow-list", () => {
  const source = readRepo("next.config.ts");
  assert.match(source, /from ["']\.\/lib\/cwv-config["']/);
  assert.match(source, /nextImageOptimizationConfig\s*\(/);
  assert.match(source, /formats:\s*\[\s*\.\.\.imageOptimization\.formats\s*\]/);
  assert.match(source, /minimumCacheTTL:\s*imageOptimization\.minimumCacheTTL/);
  assert.match(source, /cacheComponents:\s*true/);
  assert.match(source, /partialPrefetching:\s*true/);
  assert.match(source, /async headers\(\)/);
  assert.match(source, /remotePatterns:\s*getImageRemotePatterns\(\)/);
  assert.doesNotMatch(source, /hostname:\s*["']\*\*["']/);
  assert.doesNotMatch(source, /hostname:\s*["']\*["']/);
});

test("components/storefront/photo.tsx uses Next 16 preload and IMAGE_SIZES.photoDefault", () => {
  const source = readRepo("components/storefront/photo.tsx");
  assert.match(source, /from ["']@\/lib\/cwv-config["']/);
  assert.match(source, /IMAGE_SIZES/);
  assert.match(source, /sizes\s*=\s*IMAGE_SIZES\.photoDefault/);
  assert.match(source, /\bpreload\b/);
  assert.match(source, /preload=\{preload\}/);
  assert.doesNotMatch(source, /\bpriority\s*=/);
  assert.doesNotMatch(source, /\bpriority=\{/);
});

test("vercel.json preserves Hobby deploymentEnabled allowlist and ignore script exists", () => {
  assertExistsNonEmpty("scripts/vercel-ignore.sh");
  const config = JSON.parse(readRepo("vercel.json")) as {
    git?: { deploymentEnabled?: Record<string, boolean> };
    ignoreCommand?: string;
  };
  assert.deepEqual(config.git?.deploymentEnabled, {
    "*": false,
    "**/*": false,
    main: true,
    "shop-on-supabase": true,
    "release/*": true,
  });
  assert.equal(config.ignoreCommand, "bash scripts/vercel-ignore.sh");
});
