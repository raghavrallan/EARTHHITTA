// feature: seo-foundations
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, test } from "node:test";
import { policyLinks } from "../../lib/navigation.ts";
import {
  PRODUCTION_SITE_ORIGIN,
  allowsSearchIndexing,
  buildRobots,
  buildSitemapEntries,
  noindexRobots,
  offerPriceFromCents,
  privatePageMetadata,
  privatePath,
  productJsonLd,
  publicPageMetadata,
  robotsDisallowPaths,
  serializeJsonLd,
  siteOrigin,
} from "../../lib/seo.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const ANON_KEY = "test-anon-public-key-for-seo";
const SERVICE_SENTINEL = "test-service-role-sentinel-seo";

const envKeys = [
  "NEXT_PUBLIC_SITE_URL",
  "VERCEL_ENV",
  "VERCEL_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

const savedEnv = new Map<string, string | undefined>();
const servers: Server[] = [];

function snapshotEnv() {
  for (const key of envKeys) {
    savedEnv.set(key, process.env[key]);
  }
}

function restoreEnv() {
  for (const key of envKeys) {
    const value = savedEnv.get(key);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  while (servers.length > 0) {
    const server = servers.pop();
    server?.close();
  }
}

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

type MockTables = {
  products: Array<Record<string, unknown>>;
  collections: Array<Record<string, unknown>>;
  journal_posts: Array<Record<string, unknown>>;
};

type MockRequestLog = {
  path: string;
  authorization: string | undefined;
  apikey: string | undefined;
};

function filterRows(rows: Array<Record<string, unknown>>, searchParams: URLSearchParams) {
  let filtered = rows;
  for (const [key, raw] of searchParams.entries()) {
    if (key === "select") continue;
    const eq = /^eq\.(.*)$/.exec(raw);
    if (!eq) continue;
    const expected = eq[1] === "true" ? true : eq[1] === "false" ? false : eq[1];
    filtered = filtered.filter((row) => row[key] === expected);
  }
  const select = searchParams.get("select");
  if (!select) {
    return filtered;
  }
  const columns = select.split(",").map((part) => part.trim());
  return filtered.map((row) => {
    const next: Record<string, unknown> = {};
    for (const column of columns) {
      if (column in row) {
        next[column] = row[column];
      }
    }
    return next;
  });
}

async function startMockSupabase(tables: MockTables): Promise<{
  origin: string;
  requests: MockRequestLog[];
}> {
  const requests: MockRequestLog[] = [];
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const host = req.headers.host ?? "127.0.0.1";
    const url = new URL(req.url ?? "/", `http://${host}`);
    requests.push({
      path: `${url.pathname}${url.search}`,
      authorization: typeof req.headers.authorization === "string" ? req.headers.authorization : undefined,
      apikey: typeof req.headers.apikey === "string" ? req.headers.apikey : undefined,
    });

    const table = url.pathname.replace(/^\/rest\/v1\//, "");
    const rows =
      table === "products"
        ? tables.products
        : table === "collections"
          ? tables.collections
          : table === "journal_posts"
            ? tables.journal_posts
            : null;

    if (!rows) {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ message: `unknown table ${table}` }));
      return;
    }

    const payload = filterRows(rows, url.searchParams);
    res.writeHead(200, {
      "content-type": "application/json",
      "content-range": `0-${Math.max(payload.length - 1, 0)}/${payload.length}`,
    });
    res.end(JSON.stringify(payload));
  });

  servers.push(server);

  await new Promise<void>((resolveListen) => {
    server.listen(0, "127.0.0.1", () => resolveListen());
  });

  const address = server.address();
  assert.ok(address && typeof address === "object");
  return { origin: `http://127.0.0.1:${address.port}`, requests };
}

snapshotEnv();
afterEach(restoreEnv);

// --- 1. Origin helper -------------------------------------------------------

test("siteOrigin: NEXT_PUBLIC_SITE_URL wins and strips a trailing slash", () => {
  process.env.NEXT_PUBLIC_SITE_URL = "https://custom.example/";
  process.env.VERCEL_ENV = "production";
  process.env.VERCEL_URL = "ignored.vercel.app";
  assert.equal(siteOrigin(), "https://custom.example");
});

test("siteOrigin: production without NEXT_PUBLIC_SITE_URL uses earthhitta default, not VERCEL_URL", () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;
  process.env.VERCEL_ENV = "production";
  process.env.VERCEL_URL = "earthhitta-git-preview.vercel.app";
  assert.equal(siteOrigin(), PRODUCTION_SITE_ORIGIN);
  assert.equal(siteOrigin(), "https://earthhitta.vercel.app");
  assert.notEqual(siteOrigin(), "https://earthhitta-git-preview.vercel.app");
});

test("siteOrigin: preview with VERCEL_URL uses that host (adds https when bare)", () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;
  process.env.VERCEL_ENV = "preview";
  process.env.VERCEL_URL = "my-branch-abc.vercel.app";
  assert.equal(siteOrigin(), "https://my-branch-abc.vercel.app");
});

test("siteOrigin: otherwise falls back to earthhitta.vercel.app", () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;
  delete process.env.VERCEL_ENV;
  delete process.env.VERCEL_URL;
  assert.equal(siteOrigin(), "https://earthhitta.vercel.app");
});

test("allowsSearchIndexing: true only when VERCEL_ENV is production", () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;
  delete process.env.VERCEL_URL;

  process.env.VERCEL_ENV = "production";
  assert.equal(allowsSearchIndexing(), true);

  process.env.VERCEL_ENV = "preview";
  assert.equal(allowsSearchIndexing(), false);

  process.env.VERCEL_ENV = "development";
  assert.equal(allowsSearchIndexing(), false);

  delete process.env.VERCEL_ENV;
  assert.equal(allowsSearchIndexing(), false);
});

test("privatePath: marks admin, account, cart, checkout, and api prefixes private", () => {
  for (const path of ["/admin", "/admin/orders", "/account", "/account/orders", "/cart", "/checkout", "/api", "/api/ops/jobs"]) {
    assert.equal(privatePath(path), true, path);
  }
  for (const path of ["/", "/shop", "/products/oil", "/login", "/journal"]) {
    assert.equal(privatePath(path), false, path);
  }
});

// --- 2. Robots --------------------------------------------------------------

test("buildRobots: production allows / and disallows private prefixes with sitemap on origin", () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;
  process.env.VERCEL_ENV = "production";
  delete process.env.VERCEL_URL;

  const robots = buildRobots();
  assert.equal(robots.sitemap, "https://earthhitta.vercel.app/sitemap.xml");
  assert.ok(robots.rules && !Array.isArray(robots.rules));
  const rules = robots.rules as {
    userAgent?: string | string[];
    allow?: string | string[];
    disallow?: string | string[];
  };
  assert.equal(rules.userAgent, "*");
  assert.equal(rules.allow, "/");
  assert.deepEqual(rules.disallow, ["/admin", "/account", "/cart", "/checkout", "/api", "/oauth"]);
  assert.deepEqual(robotsDisallowPaths(), ["/admin", "/account", "/cart", "/checkout", "/api", "/oauth"]);
});

test("buildRobots: non-production disallows / (preview/dev not indexed)", () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;
  process.env.VERCEL_ENV = "preview";
  process.env.VERCEL_URL = "preview-host.vercel.app";

  const robots = buildRobots();
  assert.equal(robots.sitemap, "https://preview-host.vercel.app/sitemap.xml");
  assert.ok(robots.rules && !Array.isArray(robots.rules));
  const rules = robots.rules as { disallow?: string | string[]; allow?: string | string[] };
  assert.equal(rules.disallow, "/");
  assert.equal(rules.allow, undefined);
});

// --- 3. Sitemap -------------------------------------------------------------

test("buildSitemapEntries: published products in, unpublished out; collections, journal, static pages; anon client only", async () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;
  process.env.VERCEL_ENV = "production";
  delete process.env.VERCEL_URL;
  process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_SENTINEL;

  const seoSource = readRepo("lib/seo.ts");
  assert.match(seoSource, /createPublicClient/);
  assert.doesNotMatch(seoSource, /createServiceClient|supabase\/service/);

  const { origin: apiOrigin, requests } = await startMockSupabase({
    products: [
      { slug: "published-oil", created_at: "2026-01-01T00:00:00Z", published: true },
      { slug: "draft-oil", created_at: "2026-01-02T00:00:00Z", published: false },
    ],
    collections: [{ slug: "teas" }, { slug: "face-oils-ubtans" }],
    journal_posts: [
      { slug: "published-post", published_at: "2026-02-01T00:00:00Z", published: true },
      { slug: "draft-post", published_at: "2026-02-02T00:00:00Z", published: false },
    ],
  });

  process.env.NEXT_PUBLIC_SUPABASE_URL = apiOrigin;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = ANON_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  const entries = await buildSitemapEntries();
  const urls = entries.map((entry) => entry.url);
  const origin = "https://earthhitta.vercel.app";

  assert.ok(urls.includes(`${origin}/products/published-oil`));
  assert.equal(urls.includes(`${origin}/products/draft-oil`), false);

  assert.ok(urls.includes(`${origin}/shop/teas`));
  assert.ok(urls.includes(`${origin}/shop/face-oils-ubtans`));

  assert.ok(urls.includes(`${origin}/journal/published-post`));
  assert.equal(urls.includes(`${origin}/journal/draft-post`), false);

  for (const path of ["/", "/shop", "/story", "/ingredients", "/journal"] as const) {
    assert.ok(urls.includes(path === "/" ? origin : `${origin}${path}`), `missing static ${path}`);
  }
  for (const link of policyLinks) {
    assert.ok(urls.includes(`${origin}${link.href}`), `missing policy ${link.href}`);
  }

  assert.ok(requests.length >= 3, "sitemap must query products, collections, and journal_posts");
  for (const req of requests) {
    assert.equal(req.authorization, `Bearer ${ANON_KEY}`, "sitemap must use the anon/public key");
    assert.equal(req.apikey, ANON_KEY);
    assert.equal(req.authorization?.includes(SERVICE_SENTINEL), false);
    assert.equal(req.apikey?.includes(SERVICE_SENTINEL), false);
  }
  assert.ok(requests.some((req) => req.path.startsWith("/rest/v1/products") && req.path.includes("published=eq.true")));
  assert.ok(requests.some((req) => req.path.startsWith("/rest/v1/collections")));
  assert.ok(
    requests.some((req) => req.path.startsWith("/rest/v1/journal_posts") && req.path.includes("published=eq.true")),
  );
});

// --- 4. Product JSON-LD -----------------------------------------------------

test("productJsonLd: offer price is paise/100 toFixed(2) INR; availability matches stock", () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;
  process.env.VERCEL_ENV = "production";

  const inStock = productJsonLd({
    name: "Kumkumadi Face Oil",
    summary: "Classical golden nectar",
    description: "Long form",
    image: "https://example.com/oil.jpg",
    slug: "kumkumadi-face-oil",
    priceCents: 6800,
    stock: 3,
  });
  assert.equal(offerPriceFromCents(6800), "68.00");
  assert.equal(inStock.offers.price, "68.00");
  assert.equal(inStock.offers.priceCurrency, "INR");
  assert.equal(inStock.offers.availability, "https://schema.org/InStock");

  const out = productJsonLd({
    name: "Empty Jar",
    summary: "Gone",
    description: "Gone",
    image: "https://example.com/empty.jpg",
    slug: "empty-jar",
    priceCents: 19900,
    stock: 0,
  });
  assert.equal(out.offers.price, "199.00");
  assert.equal(out.offers.availability, "https://schema.org/OutOfStock");
});

test("serializeJsonLd escapes < to \\u003c so script breakout text is safe", () => {
  const xssName = "</script><script>alert(1)</script>";
  const data = productJsonLd({
    name: xssName,
    summary: xssName,
    description: xssName,
    image: "https://example.com/x.jpg",
    slug: "xss-product",
    priceCents: 100,
    stock: 1,
  });
  const serialized = serializeJsonLd(data);
  assert.equal(serialized.includes("<"), false, "serialized JSON-LD must not contain raw <");
  assert.match(serialized, /\\u003c/);
  // Only `<` is escaped (Next.js JSON-LD pattern); `>` remains literal.
  assert.match(serialized, /\\u003c\/script>/);
  assert.match(serialized, /\\u003cscript>/);
  assert.equal(JSON.parse(serialized).name, xssName);
});

// --- 5. Private / auth page metadata ----------------------------------------

test("privatePageMetadata and noindexRobots set robots noindex, nofollow", () => {
  assert.deepEqual(noindexRobots, { index: false, follow: false });
  for (const path of ["/account", "/cart", "/checkout", "/admin", "/login", "/register", "/forgot-password", "/reset-password"]) {
    const meta = privatePageMetadata({ path, title: `Private ${path}` });
    assert.deepEqual(meta.robots, { index: false, follow: false }, path);
  }
});

test("account, cart, checkout, admin, and auth routes wire noindex helpers", () => {
  const expected = { index: false, follow: false };
  assert.deepEqual(noindexRobots, expected);
  assert.deepEqual(privatePageMetadata({ path: "/cart", title: "Your bag" }).robots, expected);

  const wiring: Array<{ file: string; helper: RegExp }> = [
    { file: "app/account/layout.tsx", helper: /noindexRobots/ },
    { file: "app/admin/layout.tsx", helper: /noindexRobots/ },
    { file: "app/cart/page.tsx", helper: /privatePageMetadata/ },
    { file: "app/checkout/page.tsx", helper: /privatePageMetadata/ },
    { file: "app/login/page.tsx", helper: /privatePageMetadata/ },
    { file: "app/register/page.tsx", helper: /privatePageMetadata/ },
    { file: "app/forgot-password/page.tsx", helper: /privatePageMetadata/ },
    { file: "app/reset-password/page.tsx", helper: /privatePageMetadata/ },
  ];

  for (const { file, helper } of wiring) {
    const source = readRepo(file);
    assert.match(source, /from ["']@\/lib\/seo["']/);
    assert.match(source, helper, `${file} must use the noindex helper`);
    assert.match(source, /robots:\s*noindexRobots|privatePageMetadata\(/, `${file} must set noindex robots`);
  }
});

// --- 6. Product & collection seo_entries override ---------------------------

test("product page: seo_entries title/description override wins; absent falls back to row", () => {
  // Selection contract must stay aligned with app/products/[slug]/page.tsx generateMetadata.
  const productSource = readRepo("app/products/[slug]/page.tsx");
  assert.match(productSource, /getSeo\(path\)/);
  assert.match(productSource, /path\s*=\s*`\/products\/\$\{slug\}`/);
  assert.match(productSource, /seo\?\.title\s*\?\?/);
  assert.match(productSource, /seo\?\.description\s*\?\?/);
  assert.match(productSource, /\$\{product\.name\} — EARTHHITTA/);

  const product = { name: "Kumkumadi Face Oil", summary: "Classical golden nectar" };

  const seo = { title: "Custom product SEO", description: "Custom product description" };
  const overrideTitle = seo?.title ?? `${product.name} — EARTHHITTA`;
  const overrideDescription = seo?.description ?? product.summary;
  assert.equal(overrideTitle, "Custom product SEO");
  assert.equal(overrideDescription, "Custom product description");
  const withSeo = publicPageMetadata({
    path: "/products/kumkumadi-face-oil",
    title: overrideTitle,
    description: overrideDescription,
  });
  assert.equal(withSeo.title, "Custom product SEO");
  assert.equal(withSeo.description, "Custom product description");

  const absent = null as { title: string; description: string } | null;
  const fallbackTitle = absent?.title ?? `${product.name} — EARTHHITTA`;
  const fallbackDescription = absent?.description ?? product.summary;
  assert.equal(fallbackTitle, "Kumkumadi Face Oil — EARTHHITTA");
  assert.equal(fallbackDescription, "Classical golden nectar");
  const withoutSeo = publicPageMetadata({
    path: "/products/kumkumadi-face-oil",
    title: fallbackTitle,
    description: fallbackDescription,
  });
  assert.equal(withoutSeo.title, "Kumkumadi Face Oil — EARTHHITTA");
  assert.equal(withoutSeo.description, "Classical golden nectar");
});

test("collection page: seo_entries title/description override wins; absent falls back to row", () => {
  // Selection contract must stay aligned with app/shop/[slug]/page.tsx generateMetadata.
  const collectionSource = readRepo("app/shop/[slug]/page.tsx");
  assert.match(collectionSource, /getSeo\(path\)/);
  assert.match(collectionSource, /path\s*=\s*`\/shop\/\$\{slug\}`/);
  assert.match(collectionSource, /seo\?\.title\s*\?\?/);
  assert.match(collectionSource, /seo\?\.description\s*\?\?/);
  assert.match(collectionSource, /\$\{catalog\.collection\.name\} — EARTHHITTA/);

  const collection = { name: "Herbal Teas", description: "Leaves and roots for daily rituals." };

  const seo = { title: "Custom collection SEO", description: "Custom collection description" };
  const overrideTitle = seo?.title ?? `${collection.name} — EARTHHITTA`;
  const overrideDescription = seo?.description ?? collection.description;
  assert.equal(overrideTitle, "Custom collection SEO");
  assert.equal(overrideDescription, "Custom collection description");
  const withSeo = publicPageMetadata({
    path: "/shop/teas",
    title: overrideTitle,
    description: overrideDescription,
  });
  assert.equal(withSeo.title, "Custom collection SEO");
  assert.equal(withSeo.description, "Custom collection description");

  const absent = null as { title: string; description: string } | null;
  const fallbackTitle = absent?.title ?? `${collection.name} — EARTHHITTA`;
  const fallbackDescription = absent?.description ?? collection.description;
  assert.equal(fallbackTitle, "Herbal Teas — EARTHHITTA");
  assert.equal(fallbackDescription, "Leaves and roots for daily rituals.");
  const withoutSeo = publicPageMetadata({
    path: "/shop/teas",
    title: fallbackTitle,
    description: fallbackDescription,
  });
  assert.equal(withoutSeo.title, "Herbal Teas — EARTHHITTA");
  assert.equal(withoutSeo.description, "Leaves and roots for daily rituals.");
});
