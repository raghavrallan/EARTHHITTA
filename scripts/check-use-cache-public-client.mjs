#!/usr/bin/env node
/**
 * Guard: every file that contains `"use cache"` / `'use cache'` must not import
 * the cookie session client, and must import createPublicClient when it talks
 * to Supabase. Stock-only / pure helpers may use cache without Supabase.
 *
 * Limit: this check is file-level and heuristic. It only inspects imports in
 * files that contain the `"use cache"` string. A cached function that calls a
 * helper in another module which uses the session `createClient()` will pass.
 * Next.js `cookies()`-inside-`"use cache"` errors cover most of that gap.
 *
 * Does not edit tests/. Exit 1 on violation.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const skipDirs = new Set([
  "node_modules",
  ".git",
  ".next",
  "tests",
  "docs",
  "supabase",
  "scripts",
]);

const useCacheRe = /["']use cache["']/;
const serverClientImportRe =
  /from\s+["']@\/lib\/supabase\/server["']|from\s+["']\.\.\/supabase\/server["']|from\s+["']\.\/server["']/;
const createClientCallRe = /\bcreateClient\s*\(/;
const publicClientImportRe = /createPublicClient/;
const supabaseFromRe = /\.from\s*\(|\.rpc\s*\(/;

/** @type {string[]} */
const violations = [];

/**
 * @param {string} dir
 * @returns {string[]}
 */
function walk(dir) {
  /** @type {string[]} */
  const out = [];
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue;
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) {
      out.push(...walk(path));
      continue;
    }
    if (!/\.(ts|tsx|js|jsx|mjs)$/.test(name)) continue;
    out.push(path);
  }
  return out;
}

for (const file of walk(root)) {
  const source = readFileSync(file, "utf8");
  if (!useCacheRe.test(source)) continue;
  const rel = relative(root, file);

  if (serverClientImportRe.test(source)) {
    violations.push(`${rel}: "use cache" file imports cookie createClient (lib/supabase/server)`);
  }

  // Same-file createClient from @supabase/ssr / server is also banned when
  // the file has use cache (public client must be createPublicClient).
  if (
    createClientCallRe.test(source) &&
    /@supabase\/ssr|lib\/supabase\/server/.test(source) &&
    !/createPublicClient/.test(source.split("createClient")[0] ?? "")
  ) {
    // Narrow: only flag if createClient appears as the session helper pattern.
    if (/from\s+["']@\/lib\/supabase\/server["']/.test(source)) {
      violations.push(`${rel}: "use cache" must not call session createClient()`);
    }
  }

  if (supabaseFromRe.test(source) && !publicClientImportRe.test(source)) {
    violations.push(`${rel}: "use cache" file queries Supabase without createPublicClient`);
  }
}

if (violations.length > 0) {
  console.error("check-use-cache-public-client failed:\n" + violations.map((v) => `  - ${v}`).join("\n"));
  process.exit(1);
}

console.log("check-use-cache-public-client: ok");
