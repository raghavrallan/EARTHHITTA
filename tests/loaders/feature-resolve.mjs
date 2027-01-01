// Resolves `@/` to the repo root and Next ESM entrypoints so feature tests can
// import app modules under `--experimental-strip-types`.
// Stubs are per-process: MessageChannel toggle from register.mjs, or
// EARTHHITTA_FEATURE_STUBS=1 set before the process starts (no shared file flag).
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const stubsDir = path.join(root, "tests", "stubs");

let stubsEnabled = process.env.EARTHHITTA_FEATURE_STUBS === "1";

const stubSpecifiers = new Map([
  ["@/lib/auth", path.join(stubsDir, "lib-auth.mjs")],
  ["@/lib/auth-access", path.join(stubsDir, "lib-auth-access.mjs")],
  ["@/lib/supabase/server", path.join(stubsDir, "lib-supabase-server.mjs")],
  ["@/lib/supabase/service", path.join(stubsDir, "lib-supabase-service.mjs")],
  ["@/lib/supabase/public", path.join(stubsDir, "lib-supabase-public.mjs")],
  ["@/lib/ops/jobs", path.join(stubsDir, "lib-ops-jobs.mjs")],
  ["@/lib/email/outbox", path.join(stubsDir, "lib-email-outbox.mjs")],
  ["@/lib/payments/checkout", path.join(stubsDir, "lib-payments-checkout.mjs")],
  ["@/lib/payments/razorpay", path.join(stubsDir, "lib-payments-razorpay.mjs")],
  ["next/cache", path.join(stubsDir, "next-cache.mjs")],
  ["next/headers", path.join(stubsDir, "next-headers.mjs")],
]);

const nextEntrypoints = new Map([
  ["next/server", "next/server.js"],
  ["next/cache", "next/cache.js"],
  ["next/navigation", "next/navigation.js"],
  ["next/headers", "next/headers.js"],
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

export async function initialize({ port } = {}) {
  if (!port) {
    return;
  }
  port.on("message", (cmd) => {
    if (cmd === "enable") {
      stubsEnabled = true;
      port.postMessage({ ok: true, cmd: "enable" });
      return;
    }
    if (cmd === "disable") {
      stubsEnabled = false;
      port.postMessage({ ok: true, cmd: "disable" });
      return;
    }
    port.postMessage({ ok: false, error: `unknown stub command: ${cmd}` });
  });
}

export async function resolve(specifier, context, nextResolve) {
  if (stubsEnabled) {
    const stub = stubSpecifiers.get(specifier);
    if (stub) {
      return { shortCircuit: true, url: pathToFileURL(stub).href };
    }
  }

  const nextTarget = nextEntrypoints.get(specifier);
  if (nextTarget) {
    return nextResolve(nextTarget, context);
  }
  if (specifier.startsWith("@/")) {
    return {
      shortCircuit: true,
      url: resolveAtPath(specifier.slice(2)),
    };
  }
  return nextResolve(specifier, context);
}
