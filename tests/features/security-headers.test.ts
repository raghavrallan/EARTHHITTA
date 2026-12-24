// feature: security-headers
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import { safeNext } from "../../lib/navigation.ts";
import {
  buildContentSecurityPolicy,
  buildPermissionsPolicy,
  buildSecurityHeaders,
  imageHostsFromEnv,
  isSafeRedirectPath,
  isSameOriginMutation,
  sanitizeNextPath,
  securityHeadersConfig,
  supabaseCspSources,
} from "../../lib/security-headers.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestGlobal = {
  __featureStubControl?: FeatureStubControl;
};

function featureGlobal(): FeatureTestGlobal {
  return globalThis as FeatureTestGlobal;
}

async function enableStubs() {
  const control = featureGlobal().__featureStubControl;
  assert.ok(control, "feature stub control missing; load tests/loaders/register.mjs");
  await control.enable();
}

async function disableStubs() {
  const control = featureGlobal().__featureStubControl;
  if (control) {
    await control.disable();
  }
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

function headerMap(
  headers: Array<{ key: string; value: string }>,
): Map<string, string> {
  return new Map(headers.map((h) => [h.key, h.value]));
}

function mutationRequest(headers: Record<string, string>): Request {
  return new Request("http://localhost/api/probe", {
    method: "POST",
    headers,
  });
}

const envKeys = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SITE_URL",
  "VERCEL",
] as const;

function setEnv(key: (typeof envKeys)[number], value: string | undefined) {
  if (value === undefined) {
    delete process.env[key];
    return;
  }
  process.env[key] = value;
}

const savedEnv = new Map<string, string | undefined>();

function snapshotEnv() {
  for (const key of envKeys) {
    savedEnv.set(key, process.env[key]);
  }
}

function restoreEnv() {
  for (const key of envKeys) {
    setEnv(key, savedEnv.get(key));
  }
}

snapshotEnv();
afterEach(async () => {
  restoreEnv();
  await disableStubs();
});

let cartPost: typeof import("../../app/api/cart/route.ts").POST;
let newsletterPost: typeof import("../../app/api/newsletter/route.ts").POST;

before(async () => {
  await enableStubs();
  ({ POST: cartPost } = await import("../../app/api/cart/route.ts"));
  ({ POST: newsletterPost } = await import("../../app/api/newsletter/route.ts"));
  await disableStubs();
});

// --- imageHostsFromEnv -------------------------------------------------------

test("imageHostsFromEnv always includes Google LH3 and a Supabase hostname", () => {
  const fromValid = imageHostsFromEnv("https://abc123.supabase.co");
  assert.deepEqual(fromValid, ["lh3.googleusercontent.com", "abc123.supabase.co"]);

  const fromMissing = imageHostsFromEnv(undefined);
  assert.deepEqual(fromMissing, [
    "lh3.googleusercontent.com",
    "yagjnglohlhdazcabxvv.supabase.co",
  ]);

  const fromBlank = imageHostsFromEnv("");
  assert.deepEqual(fromBlank, [
    "lh3.googleusercontent.com",
    "yagjnglohlhdazcabxvv.supabase.co",
  ]);

  const fromGarbage = imageHostsFromEnv("not a url");
  assert.deepEqual(fromGarbage, [
    "lh3.googleusercontent.com",
    "yagjnglohlhdazcabxvv.supabase.co",
  ]);

  const fromLocalHttp = imageHostsFromEnv("http://127.0.0.1:54321");
  assert.deepEqual(fromLocalHttp, ["lh3.googleusercontent.com"]);
  assert.equal(fromLocalHttp.includes("127.0.0.1"), false);
});

test("supabaseCspSources adds the exact local HTTP origin and matching ws URL", () => {
  const sources = supabaseCspSources("http://127.0.0.1:54321");
  assert.equal(sources.img.includes("http://127.0.0.1:54321"), true);
  assert.equal(sources.connect.includes("http://127.0.0.1:54321"), true);
  assert.equal(sources.connect.includes("ws://127.0.0.1:54321"), true);
  assert.equal(sources.img.includes("https://*.supabase.co"), true);
  assert.equal(sources.connect.includes("https://*.supabase.co"), true);
  assert.equal(sources.connect.includes("wss://*.supabase.co"), true);
});

// --- isSafeRedirectPath / sanitizeNextPath / safeNext ------------------------

test("isSafeRedirectPath accepts in-app relative paths with query and hash", () => {
  assert.equal(isSafeRedirectPath("/account"), true);
  assert.equal(isSafeRedirectPath("/shop?tag=hair&page=2"), true);
  assert.equal(isSafeRedirectPath("/shop?q=neem%20oil"), true);
  assert.equal(isSafeRedirectPath("/orders/abc#tracking"), true);
  assert.equal(isSafeRedirectPath("/reset-password"), true);
});

test("isSafeRedirectPath rejects non-strings, empty, oversized, and open redirects", () => {
  assert.equal(isSafeRedirectPath(undefined), false);
  assert.equal(isSafeRedirectPath(null), false);
  assert.equal(isSafeRedirectPath(12), false);
  assert.equal(isSafeRedirectPath({}), false);
  assert.equal(isSafeRedirectPath(""), false);
  assert.equal(isSafeRedirectPath(`/${"a".repeat(2048)}`), false);
  assert.equal(isSafeRedirectPath("account"), false);
  assert.equal(isSafeRedirectPath("//evil.example"), false);
  assert.equal(isSafeRedirectPath("https://evil.example"), false);
  assert.equal(isSafeRedirectPath("/\\evil.example"), false);
  assert.equal(isSafeRedirectPath("/path://evil"), false);
});

test("isSafeRedirectPath rejects control chars, spaces, and scheme-like prefixes", () => {
  assert.equal(isSafeRedirectPath("/account\r"), false);
  assert.equal(isSafeRedirectPath("/account\n"), false);
  assert.equal(isSafeRedirectPath("/account\t"), false);
  assert.equal(isSafeRedirectPath("/account "), false);
  assert.equal(isSafeRedirectPath("/acc\u0000ount"), false);
  assert.equal(isSafeRedirectPath("/javascript:alert(1)"), false);
  assert.equal(isSafeRedirectPath("/data:text/html,hi"), false);
});

test("isSafeRedirectPath rejects invalid encoding and single-decoded bypasses", () => {
  assert.equal(isSafeRedirectPath("/%E0%A4%A"), false);
  assert.equal(isSafeRedirectPath("/%2f%2fevil.example"), false);
  assert.equal(isSafeRedirectPath("/%5cevil.example"), false);
  assert.equal(isSafeRedirectPath("/account%0d%0aSet-Cookie:a=1"), false);
  assert.equal(isSafeRedirectPath("/%6aavascript:alert(1)"), false);
});

test("sanitizeNextPath and safeNext return the caller fallback on rejected inputs", () => {
  assert.equal(sanitizeNextPath("//evil.example"), "/account");
  assert.equal(sanitizeNextPath("/%2f%2fevil.example", "/reset-password"), "/reset-password");
  assert.equal(sanitizeNextPath("/shop?tag=hair&page=2"), "/shop?tag=hair&page=2");
  assert.equal(sanitizeNextPath("/shop?q=neem%20oil"), "/shop?q=neem%20oil");
  assert.equal(safeNext("/shop?q=neem%20oil"), "/shop?q=neem%20oil");
  assert.equal(safeNext(undefined), "/account");
  assert.equal(safeNext("https://evil.example", "/reset-password"), "/reset-password");
  assert.equal(safeNext("/orders/abc#tracking"), "/orders/abc#tracking");
  assert.equal(safeNext("/javascript:alert(1)"), "/account");
  assert.equal(safeNext("/%6aavascript:alert(1)", "/reset-password"), "/reset-password");
});

// --- isSameOriginMutation ----------------------------------------------------

test("isSameOriginMutation fails closed without Host or without Origin and Referer", () => {
  assert.equal(
    isSameOriginMutation(mutationRequest({ Origin: "http://localhost" })),
    false,
  );
  assert.equal(
    isSameOriginMutation(mutationRequest({ Host: "localhost" })),
    false,
  );
  assert.equal(
    isSameOriginMutation(
      mutationRequest({ Host: "localhost", Origin: "", Referer: "" }),
    ),
    false,
  );
});

test("isSameOriginMutation accepts matching Origin (case-insensitive host, http/https)", () => {
  assert.equal(
    isSameOriginMutation(
      mutationRequest({ Host: "Earthhitta.Example", Origin: "https://earthhitta.example" }),
    ),
    true,
  );
  assert.equal(
    isSameOriginMutation(
      mutationRequest({ Host: "localhost:3000", Origin: "http://localhost:3000" }),
    ),
    true,
  );
});

test("isSameOriginMutation accepts matching Referer when Origin is absent", () => {
  assert.equal(
    isSameOriginMutation(
      mutationRequest({
        Host: "localhost:3000",
        Referer: "http://localhost:3000/shop?tag=hair",
      }),
    ),
    true,
  );
  assert.equal(
    isSameOriginMutation(
      mutationRequest({ Host: "localhost:3000", Referer: "not a url" }),
    ),
    false,
  );
  assert.equal(
    isSameOriginMutation(
      mutationRequest({
        Host: "localhost:3000",
        Referer: "https://evil.example/shop",
      }),
    ),
    false,
  );
});

test("isSameOriginMutation rejects cross-origin Origin including null and non-http schemes", () => {
  assert.equal(
    isSameOriginMutation(
      mutationRequest({ Host: "localhost:3000", Origin: "null" }),
    ),
    false,
  );
  assert.equal(
    isSameOriginMutation(
      mutationRequest({ Host: "localhost:3000", Origin: "file://localhost:3000" }),
    ),
    false,
  );
  assert.equal(
    isSameOriginMutation(
      mutationRequest({
        Host: "localhost:3000",
        Origin: "https://evil.example",
        Referer: "http://localhost:3000/shop",
      }),
    ),
    false,
  );
});

test("isSameOriginMutation honors allowedOrigins and ignores malformed entries", () => {
  assert.equal(
    isSameOriginMutation(
      mutationRequest({
        Host: "preview.example",
        Origin: "https://earthhitta.vercel.app",
      }),
      ["https://earthhitta.vercel.app", "not a url", ""],
    ),
    true,
  );
  assert.equal(
    isSameOriginMutation(
      mutationRequest({
        Host: "preview.example",
        Origin: "https://evil.example",
      }),
      ["https://earthhitta.vercel.app", ":::bad"],
    ),
    false,
  );
});

// --- CSP / Permissions-Policy / security headers -----------------------------

test("buildSecurityHeaders uses enforceable CSP by default and Report-Only when asked", () => {
  const enforced = headerMap(buildSecurityHeaders({ includeHsts: false }));
  assert.equal(enforced.has("Content-Security-Policy"), true);
  assert.equal(enforced.has("Content-Security-Policy-Report-Only"), false);

  const reportOnly = headerMap(
    buildSecurityHeaders({ includeHsts: false, reportOnly: true }),
  );
  assert.equal(reportOnly.has("Content-Security-Policy-Report-Only"), true);
  assert.equal(reportOnly.has("Content-Security-Policy"), false);
});

test("buildSecurityHeaders includes the required baseline headers and Permissions-Policy", () => {
  const headers = headerMap(buildSecurityHeaders({ includeHsts: false }));
  assert.equal(headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(headers.get("Referrer-Policy"), "strict-origin-when-cross-origin");
  assert.equal(headers.get("X-Frame-Options"), "DENY");

  const permissions = buildPermissionsPolicy();
  assert.equal(headers.get("Permissions-Policy"), permissions);
  assert.match(permissions, /camera=\(\)/);
  assert.match(permissions, /microphone=\(\)/);
  assert.match(permissions, /geolocation=\(\)/);
  assert.match(permissions, /magnetometer=\(\)/);
  assert.match(permissions, /gyroscope=\(\)/);
  assert.match(permissions, /accelerometer=\(\)/);
  assert.match(
    permissions,
    /payment=\(self "https:\/\/api\.razorpay\.com" "https:\/\/checkout\.razorpay\.com"\)/,
  );
});

test("buildSecurityHeaders includes HSTS and upgrade-insecure-requests only when includeHsts is true", () => {
  const withHsts = headerMap(buildSecurityHeaders({ includeHsts: true }));
  assert.equal(
    withHsts.get("Strict-Transport-Security"),
    "max-age=63072000; includeSubDomains",
  );
  assert.match(
    withHsts.get("Content-Security-Policy") ?? "",
    /upgrade-insecure-requests/,
  );

  const withoutHsts = headerMap(buildSecurityHeaders({ includeHsts: false }));
  assert.equal(withoutHsts.has("Strict-Transport-Security"), false);
  assert.equal(
    (withoutHsts.get("Content-Security-Policy") ?? "").includes(
      "upgrade-insecure-requests",
    ),
    false,
  );
});

test("buildSecurityHeaders defaults HSTS to VERCEL=1 and omits it otherwise", () => {
  setEnv("VERCEL", undefined);
  const unset = headerMap(buildSecurityHeaders());
  assert.equal(unset.has("Strict-Transport-Security"), false);
  assert.equal(
    (unset.get("Content-Security-Policy") ?? "").includes(
      "upgrade-insecure-requests",
    ),
    false,
  );

  setEnv("VERCEL", "0");
  const notOne = headerMap(buildSecurityHeaders());
  assert.equal(notOne.has("Strict-Transport-Security"), false);
  assert.equal(
    (notOne.get("Content-Security-Policy") ?? "").includes(
      "upgrade-insecure-requests",
    ),
    false,
  );

  setEnv("VERCEL", "1");
  const onVercel = headerMap(buildSecurityHeaders());
  assert.equal(
    onVercel.get("Strict-Transport-Security"),
    "max-age=63072000; includeSubDomains",
  );
  assert.match(
    onVercel.get("Content-Security-Policy") ?? "",
    /upgrade-insecure-requests/,
  );
});

test("buildContentSecurityPolicy allows Razorpay, Supabase, fonts, analytics, and locks down object/base/form/frame-ancestors", () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  const csp = buildContentSecurityPolicy({
    includeHsts: false,
    imageHosts: ["lh3.googleusercontent.com", "custom-images.example"],
  });

  assert.match(csp, /script-src[^;]*'unsafe-inline'/);
  assert.match(csp, /script-src[^;]*https:\/\/checkout\.razorpay\.com/);
  assert.match(csp, /script-src[^;]*https:\/\/va\.vercel-scripts\.com/);
  assert.match(csp, /style-src[^;]*'unsafe-inline'/);
  assert.match(csp, /style-src[^;]*https:\/\/fonts\.googleapis\.com/);
  assert.match(csp, /img-src[^;]*https:\/\/lh3\.googleusercontent\.com/);
  assert.match(csp, /img-src[^;]*https:\/\/custom-images\.example/);
  assert.match(csp, /img-src[^;]*https:\/\/\*\.supabase\.co/);
  assert.match(csp, /img-src[^;]*http:\/\/127\.0\.0\.1:54321/);
  assert.match(csp, /font-src[^;]*https:\/\/fonts\.gstatic\.com/);
  assert.match(csp, /connect-src[^;]*https:\/\/\*\.supabase\.co/);
  assert.match(csp, /connect-src[^;]*wss:\/\/\*\.supabase\.co/);
  assert.match(csp, /connect-src[^;]*http:\/\/127\.0\.0\.1:54321/);
  assert.match(csp, /connect-src[^;]*ws:\/\/127\.0\.0\.1:54321/);
  assert.match(csp, /connect-src[^;]*https:\/\/api\.razorpay\.com/);
  assert.match(csp, /connect-src[^;]*https:\/\/lumberjack\.razorpay\.com/);
  assert.match(csp, /connect-src[^;]*https:\/\/vitals\.vercel-insights\.com/);
  assert.match(csp, /frame-src[^;]*https:\/\/api\.razorpay\.com/);
  assert.match(csp, /frame-src[^;]*https:\/\/checkout\.razorpay\.com/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'self'/);
  assert.match(csp, /form-action 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
});

test("securityHeadersConfig returns source /(.*) with the built headers", () => {
  const config = securityHeadersConfig({
    includeHsts: true,
    imageHosts: ["lh3.googleusercontent.com"],
  });
  assert.equal(config.length, 1);
  assert.equal(config[0]?.source, "/(.*)");
  const keys = config[0]?.headers.map((h) => h.key) ?? [];
  assert.ok(keys.includes("Content-Security-Policy"));
  assert.ok(keys.includes("Strict-Transport-Security"));
  assert.ok(keys.includes("X-Frame-Options"));
});

// --- Route CSRF gate (POST /api/cart, POST /api/newsletter) -------------------

test("POST /api/cart and /api/newsletter return 403 Forbidden for cross-origin or missing Origin/Referer", async () => {
  for (const [name, handler] of [
    ["cart", cartPost],
    ["newsletter", newsletterPost],
  ] as const) {
    const missing = await handler(
      new Request(`http://localhost/api/${name}`, {
        method: "POST",
        headers: {
          Host: "localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({}),
      }),
    );
    assert.equal(missing.status, 403, `${name} missing Origin/Referer`);
    assert.deepEqual(await missing.json(), { error: "Forbidden" });

    const cross = await handler(
      new Request(`http://localhost/api/${name}`, {
        method: "POST",
        headers: {
          Host: "localhost:3000",
          Origin: "https://evil.example",
          "content-type": "application/json",
        },
        body: JSON.stringify({}),
      }),
    );
    assert.equal(cross.status, 403, `${name} cross-origin Origin`);
    assert.deepEqual(await cross.json(), { error: "Forbidden" });
  }
});

test("POST /api/cart and /api/newsletter pass the CSRF gate and reach payload validation on same-origin", async () => {
  process.env.NEXT_PUBLIC_SITE_URL = "https://earthhitta.vercel.app";

  for (const [name, handler, headers] of [
    [
      "cart",
      cartPost,
      {
        Host: "localhost:3000",
        Origin: "http://localhost:3000",
        "content-type": "application/json",
      },
    ],
    [
      "newsletter",
      newsletterPost,
      {
        Host: "localhost:3000",
        Referer: "http://localhost:3000/journal",
        "content-type": "application/json",
      },
    ],
  ] as const) {
    const response = await handler(
      new Request(`http://localhost/api/${name}`, {
        method: "POST",
        headers,
        body: JSON.stringify({}),
      }),
    );
    assert.equal(response.status, 400, `${name} should fail validation not CSRF`);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.notEqual(body.error, "Forbidden");
  }
});

// --- Config & proxy wiring ---------------------------------------------------

test("next.config.ts headers() wires securityHeadersConfig and imageHostsFromEnv", () => {
  const source = readRepo("next.config.ts");
  assert.match(source, /from ["']\.\/lib\/security-headers["']/);
  assert.match(source, /imageHostsFromEnv/);
  assert.match(source, /securityHeadersConfig/);
  assert.match(source, /async headers\(\)/);
  assert.match(
    source,
    /securityHeadersConfig\(\s*\{\s*imageHosts:\s*imageHostsFromEnv\(\)/,
  );
});

test("proxy.ts sanitizes the login next path with sanitizeNextPath", () => {
  const source = readRepo("proxy.ts");
  assert.match(source, /from ["']@\/lib\/security-headers["']/);
  assert.match(source, /sanitizeNextPath/);
  assert.match(
    source,
    /searchParams\.set\(\s*["']next["']\s*,\s*sanitizeNextPath\(/,
  );
});
