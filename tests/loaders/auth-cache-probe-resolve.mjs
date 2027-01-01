/**
 * Resolve hook for the auth-request-dedupe cache probe subprocess.
 * Uses the react-server condition (set by the parent spawn) so React.cache()
 * is real. Stubs supabase + next/navigation/headers/cache, but NOT @/lib/auth
 * or commerce — those stay the real cached helpers under test.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const stubsDir = path.join(root, "tests", "stubs");

const stubSpecifiers = new Map([
  ["@/lib/supabase/server", path.join(stubsDir, "lib-supabase-server.mjs")],
  ["@/lib/supabase/service", path.join(stubsDir, "lib-supabase-service.mjs")],
  ["@/lib/supabase/public", path.join(stubsDir, "lib-supabase-public.mjs")],
  ["next/headers", path.join(stubsDir, "next-headers.mjs")],
  ["next/cache", path.join(stubsDir, "next-cache.mjs")],
  ["next/navigation", path.join(stubsDir, "next-navigation.mjs")],
]);

function resolveAtPath(relPath) {
  const base = path.join(root, relPath);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.mjs`,
    path.join(base, "index.ts"),
    path.join(base, "index.js"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return pathToFileURL(candidate).href;
    }
  }
  return pathToFileURL(base).href;
}

export async function resolve(specifier, context, nextResolve) {
  const stub = stubSpecifiers.get(specifier);
  if (stub) {
    return { shortCircuit: true, url: pathToFileURL(stub).href };
  }
  if (specifier.startsWith("@/")) {
    return {
      shortCircuit: true,
      url: resolveAtPath(specifier.slice(2)),
    };
  }
  return nextResolve(specifier, context);
}
