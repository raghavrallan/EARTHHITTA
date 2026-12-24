// feature: admin-error-boundary
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

/** Mirrors app/admin/error.tsx deskSection mapping for assertion parity. */
const sectionTitles: { title: string; test: (pathname: string) => boolean }[] = [
  { title: "Customers", test: (pathname) => pathname.startsWith("/admin/customers") },
  { title: "Formulations", test: (pathname) => pathname.startsWith("/admin/products") },
  { title: "Orders", test: (pathname) => pathname.startsWith("/admin/orders") },
  { title: "Delivery", test: (pathname) => pathname.startsWith("/admin/operations") },
  { title: "Reviews", test: (pathname) => pathname.startsWith("/admin/reviews") },
  { title: "Collections", test: (pathname) => pathname.startsWith("/admin/collections") },
  { title: "Journal", test: (pathname) => pathname.startsWith("/admin/journal") },
  { title: "Search", test: (pathname) => pathname.startsWith("/admin/seo") },
  { title: "Settings", test: (pathname) => pathname.startsWith("/admin/settings") },
  { title: "Dashboard", test: (pathname) => pathname === "/admin" || pathname === "/admin/" },
];

function deskSection(pathname: string): string {
  return sectionTitles.find((item) => item.test(pathname))?.title ?? "Desk";
}

const PG_SENTINEL = "permission denied for table profiles";
const PII_SENTINEL = "buyer@example.com";
const STACK_SENTINEL = "    at AdminError (app/admin/error.tsx:1:1)";

test("admin error.tsx is a use-client boundary with Try again, dashboard link, and digest-only logging", () => {
  const source = readRepo("app/admin/error.tsx");

  assert.match(source, /^"use client";/m);
  assert.match(source, /usePathname/);
  assert.match(source, /function deskSection/);
  assert.match(source, /Try again/);
  assert.match(source, /typeof retry === "function" \? retry : reset/);
  assert.match(source, /onClick=\{recover\}/);
  assert.match(source, /href="\/admin"/);
  assert.match(source, /Back to dashboard/);
  assert.match(source, /console\.error\("\[admin]", digest \|\| "desk error"\)/);
  assert.match(source, /\{section\} could not load/);
  assert.match(source, /role="alert"/);

  // Never render internals or PII into the UI.
  assert.equal(/error\.message/.test(source), false);
  assert.equal(/error\.stack/.test(source), false);
  assert.equal(source.includes(PG_SENTINEL), false);
  assert.equal(source.includes("password"), false);
  assert.equal(/SUPABASE_|JOBS_SECRET|CRON_SECRET/.test(source), false);
  assert.equal(/\{error\}/.test(source), false);
  assert.equal(/JSON\.stringify\(error\)/.test(source), false);
});

test("deskSection maps every admin section pathname and falls back to Desk", () => {
  const cases: Array<[string, string]> = [
    ["/admin/customers", "Customers"],
    ["/admin/customers/abc", "Customers"],
    ["/admin/products", "Formulations"],
    ["/admin/products/new", "Formulations"],
    ["/admin/orders", "Orders"],
    ["/admin/orders/11111111-1111-4111-8111-111111111111", "Orders"],
    ["/admin/operations", "Delivery"],
    ["/admin/reviews", "Reviews"],
    ["/admin/collections", "Collections"],
    ["/admin/journal", "Journal"],
    ["/admin/seo", "Search"],
    ["/admin/settings", "Settings"],
    ["/admin", "Dashboard"],
    ["/admin/", "Dashboard"],
    ["/admin/unknown-surface", "Desk"],
    ["/admin/foo/bar", "Desk"],
  ];

  for (const [pathname, expected] of cases) {
    assert.equal(deskSection(pathname), expected, `pathname ${pathname}`);
  }

  const source = readRepo("app/admin/error.tsx");
  for (const title of [
    "Customers",
    "Formulations",
    "Orders",
    "Delivery",
    "Reviews",
    "Collections",
    "Journal",
    "Search",
    "Settings",
    "Dashboard",
  ]) {
    assert.match(source, new RegExp(`title: "${title}"`));
  }
  assert.match(source, /\/admin\/customers/);
  assert.match(source, /\/admin\/products/);
  assert.match(source, /\/admin\/orders/);
  assert.match(source, /\/admin\/operations/);
  assert.match(source, /\/admin\/reviews/);
  assert.match(source, /\/admin\/collections/);
  assert.match(source, /\/admin\/journal/);
  assert.match(source, /\/admin\/seo/);
  assert.match(source, /\/admin\/settings/);
  assert.match(source, /\?\? "Desk"/);
});

test("admin error UI copy never includes error.message, stack, Postgres text, or PII sentinels", () => {
  const source = readRepo("app/admin/error.tsx");
  const uiBlob = source.slice(source.indexOf("return ("));

  assert.equal(uiBlob.includes("error.message"), false);
  assert.equal(uiBlob.includes("error.stack"), false);
  assert.equal(uiBlob.includes(PG_SENTINEL), false);
  assert.equal(uiBlob.includes(PII_SENTINEL), false);
  assert.equal(uiBlob.includes(STACK_SENTINEL), false);
  assert.equal(/digest/.test(uiBlob), false, "digest must stay in the effect, not the rendered tree");
  assert.match(uiBlob, /No internal details are shown/);
});

test("storefront app/error.tsx stays a separate storefront boundary", () => {
  const storefront = readRepo("app/error.tsx");
  const admin = readRepo("app/admin/error.tsx");

  assert.match(storefront, /^"use client";/m);
  assert.match(storefront, /This page needs a quiet moment/);
  assert.match(storefront, /The storefront could not be prepared/);
  assert.match(storefront, /Try again/);
  assert.match(storefront, /onClick=\{reset\}/);

  assert.equal(storefront.includes("deskSection"), false);
  assert.equal(storefront.includes("[admin]"), false);
  assert.equal(storefront.includes("/admin/customers"), false);
  assert.equal(storefront.includes("Apothecary desk"), false);
  assert.equal(storefront.includes("Back to dashboard"), false);
  assert.notEqual(storefront, admin);
});
