// feature: vercel-host-redirect
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  CANONICAL_SITE_ORIGIN,
  VERCEL_APP_HOST_PATTERN,
  VERCEL_APP_REDIRECT_SOURCE,
  vercelAppHostRedirects,
} from "../../lib/vercel-host-redirect.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

test("production builds emit a single *.vercel.app → www 308 redirect", () => {
  const rules = vercelAppHostRedirects("production");
  assert.equal(rules.length, 1);
  const rule = rules[0];
  assert.equal(rule.permanent, true);
  assert.equal(rule.source, VERCEL_APP_REDIRECT_SOURCE);
  assert.equal(rule.destination, `${CANONICAL_SITE_ORIGIN}/:path`);
  assert.deepEqual(rule.has, [{ type: "host", value: VERCEL_APP_HOST_PATTERN }]);
  assert.match(rule.has[0].value, /vercel\\.app/);
  assert.match(rule.source, /api/);
  assert.match(rule.source, /_next/);
  assert.match(rule.source, /\(\?!/);
});

test("preview and unset VERCEL_ENV emit no host redirect", () => {
  assert.deepEqual(vercelAppHostRedirects("preview"), []);
  assert.deepEqual(vercelAppHostRedirects("development"), []);
  assert.deepEqual(vercelAppHostRedirects(undefined), []);
  assert.deepEqual(vercelAppHostRedirects(""), []);
});

test("next.config wires redirects() through vercelAppHostRedirects", () => {
  const config = readRepo("next.config.ts");
  assert.match(config, /vercelAppHostRedirects/);
  assert.match(config, /async redirects\(\)/);
  assert.doesNotMatch(config, /redirects\s*:\s*\[/);
});

test("redirect source negative-lookahead excludes /api and /_next prefixes", () => {
  // Source is /:path((?!api(?:/|$)|_next(?:/|$)).*) — empty path (site root)
  // matches; api/_next prefixes do not.
  const pattern = VERCEL_APP_REDIRECT_SOURCE.match(/\(\?\!(.+)\)\.\*\)/)?.[1];
  assert.ok(pattern, "expected negative lookahead in source");
  const lookahead = new RegExp(`^(?!${pattern}).*$`);
  assert.equal(lookahead.test(""), true);
  assert.equal(lookahead.test("shop"), true);
  assert.equal(lookahead.test("shop/foo"), true);
  assert.equal(lookahead.test("account?x=1".split("?")[0]), true);
  assert.equal(lookahead.test("api"), false);
  assert.equal(lookahead.test("api/ops/jobs"), false);
  assert.equal(lookahead.test("api/"), false);
  assert.equal(lookahead.test("_next"), false);
  assert.equal(lookahead.test("_next/static/chunk.js"), false);
  assert.equal(lookahead.test("apis"), true);
  assert.equal(lookahead.test("_nextgen"), true);
});

test("host pattern matches production vercel.app aliases when Next anchors ^$", () => {
  const matcher = new RegExp(`^${VERCEL_APP_HOST_PATTERN}$`);
  assert.equal(matcher.test("earthhitta.vercel.app"), true);
  assert.equal(
    matcher.test("earthhitta-raghavrallan80-8387s-projects.vercel.app"),
    true,
  );
  assert.equal(matcher.test("earthhitta-git-main-team.vercel.app"), true);
  assert.equal(matcher.test("www.earthhitta.com"), false);
  assert.equal(matcher.test("earthhitta.com"), false);
});
