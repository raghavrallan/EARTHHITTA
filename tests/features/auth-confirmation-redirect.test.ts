// feature: auth-confirmation-redirect
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import {
  authCallbackUrl,
  authRedirectOrigin,
} from "../../lib/auth-redirect.ts";
import { PRODUCTION_SITE_ORIGIN } from "../../lib/seo.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type ExchangeCall = { code: string };

type FeatureTestGlob = {
  __featureTest?: {
    supabase?: {
      auth: {
        exchangeCodeForSession: (code: string) => Promise<{
          data: unknown;
          error: { message: string } | null;
        }>;
      };
    };
  };
  __featureStubControl?: FeatureStubControl;
};

function featureGlob(): FeatureTestGlob {
  return globalThis as FeatureTestGlob;
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CANONICAL = "https://www.earthhitta.com";
const PREVIEW_ORIGIN = "https://earthhitta-preview.vercel.app";
const LOCAL_ORIGIN = "http://localhost:3000";

const envKeys = ["NEXT_PUBLIC_SITE_URL", "VERCEL_ENV"] as const;
const savedEnv = new Map<string, string | undefined>();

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
}

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

async function enableStubs() {
  const control = featureGlob().__featureStubControl;
  assert.ok(control, "feature stub control missing; load tests/loaders/register.mjs");
  await control.enable();
}

async function disableStubs() {
  const control = featureGlob().__featureStubControl;
  if (control) {
    await control.disable();
  }
}

function productionOriginFallback(): string {
  return PRODUCTION_SITE_ORIGIN.replace(/\/$/, "");
}

function exchangeStub(options: {
  calls: ExchangeCall[];
  error?: { message: string } | null;
}) {
  return {
    auth: {
      async exchangeCodeForSession(code: string) {
        options.calls.push({ code });
        return {
          data: options.error ? null : { session: {} },
          error: options.error ?? null,
        };
      },
    },
  };
}

function redirectLocation(response: Response): string {
  const location = response.headers.get("location");
  assert.ok(location, "expected Location header");
  return location;
}

snapshotEnv();

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
  restoreEnv();
});

let authCallbackGet: typeof import("../../app/auth/callback/route.ts").GET;

before(async () => {
  await enableStubs();
  ({ GET: authCallbackGet } = await import("../../app/auth/callback/route.ts"));
  await disableStubs();
});

// --- authRedirectOrigin ------------------------------------------------------

test("authRedirectOrigin prefers siteUrl / NEXT_PUBLIC_SITE_URL over requestOrigin including vercel.app", () => {
  assert.equal(
    authRedirectOrigin({
      siteUrl: " https://www.earthhitta.com/ ",
      requestOrigin: PREVIEW_ORIGIN,
      vercelEnv: "production",
    }),
    CANONICAL,
  );
  assert.equal(
    authRedirectOrigin({
      siteUrl: "https://www.earthhitta.com/",
      requestOrigin: "https://other.vercel.app",
      vercelEnv: "preview",
    }),
    CANONICAL,
  );

  process.env.NEXT_PUBLIC_SITE_URL = " https://www.earthhitta.com/ ";
  assert.equal(
    authRedirectOrigin({
      requestOrigin: PREVIEW_ORIGIN,
      vercelEnv: "production",
    }),
    CANONICAL,
  );
});

test("authRedirectOrigin in production without siteUrl uses productionOrigin / PRODUCTION_SITE_ORIGIN not requestOrigin", () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;

  assert.equal(
    authRedirectOrigin({
      siteUrl: "",
      requestOrigin: PREVIEW_ORIGIN,
      vercelEnv: "production",
      productionOrigin: CANONICAL,
    }),
    CANONICAL,
  );
  assert.equal(
    authRedirectOrigin({
      siteUrl: "   ",
      requestOrigin: "https://deployment.vercel.app",
      vercelEnv: "production",
      productionOrigin: CANONICAL,
    }),
    CANONICAL,
  );

  const withoutInject = authRedirectOrigin({
    siteUrl: null,
    requestOrigin: PREVIEW_ORIGIN,
    vercelEnv: "production",
  });
  assert.equal(withoutInject, productionOriginFallback());
  assert.equal(withoutInject.includes("earthhitta-preview.vercel.app"), false);
  assert.match(withoutInject, /^https?:\/\//);
});

test("authRedirectOrigin falls back to requestOrigin when siteUrl blank and not production", () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;

  assert.equal(
    authRedirectOrigin({
      siteUrl: "",
      requestOrigin: "http://localhost:3000/",
      vercelEnv: "development",
    }),
    LOCAL_ORIGIN,
  );
  assert.equal(
    authRedirectOrigin({
      siteUrl: null,
      requestOrigin: LOCAL_ORIGIN,
      vercelEnv: "preview",
    }),
    LOCAL_ORIGIN,
  );
  assert.equal(
    authRedirectOrigin({
      siteUrl: "  ",
      requestOrigin: PREVIEW_ORIGIN,
      vercelEnv: null,
    }),
    PREVIEW_ORIGIN,
  );
});

test("authRedirectOrigin falls back to PRODUCTION_SITE_ORIGIN when siteUrl and requestOrigin are blank", () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;

  assert.equal(
    authRedirectOrigin({
      siteUrl: "",
      requestOrigin: "",
      vercelEnv: "development",
      productionOrigin: CANONICAL,
    }),
    productionOriginFallback(),
  );
  assert.equal(
    authRedirectOrigin({
      siteUrl: null,
      requestOrigin: null,
      vercelEnv: "preview",
    }),
    productionOriginFallback(),
  );
  assert.equal(
    authRedirectOrigin({
      siteUrl: "  ",
      requestOrigin: "   ",
      vercelEnv: "production",
      productionOrigin: CANONICAL,
    }),
    CANONICAL,
  );
});

// --- authCallbackUrl ---------------------------------------------------------

test("authCallbackUrl defaults next to /account when omitted null or empty", () => {
  const expected = `${CANONICAL}/auth/callback?next=${encodeURIComponent("/account")}`;
  assert.equal(authCallbackUrl(undefined, { siteUrl: CANONICAL }), expected);
  assert.equal(authCallbackUrl(null, { siteUrl: CANONICAL }), expected);
  assert.equal(authCallbackUrl("", { siteUrl: CANONICAL }), expected);
});

test("authCallbackUrl preserves safe relative paths with URL encoding", () => {
  assert.equal(
    authCallbackUrl("/reset-password", { siteUrl: CANONICAL }),
    `${CANONICAL}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
  );
  assert.equal(
    authCallbackUrl("/checkout?step=2", { siteUrl: CANONICAL }),
    `${CANONICAL}/auth/callback?next=${encodeURIComponent("/checkout?step=2")}`,
  );
});

test("authCallbackUrl rejects open redirects and falls back to /account", () => {
  const expected = `${CANONICAL}/auth/callback?next=${encodeURIComponent("/account")}`;
  for (const unsafe of ["//evil.com", "https://evil.com", "javascript:alert(1)", "///evil.com"]) {
    assert.equal(authCallbackUrl(unsafe, { siteUrl: CANONICAL }), expected, unsafe);
  }
});

test("authCallbackUrl never emits a *.vercel.app URL in production", () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;
  const url = authCallbackUrl("/account", {
    siteUrl: "",
    requestOrigin: PREVIEW_ORIGIN,
    vercelEnv: "production",
    productionOrigin: CANONICAL,
  });
  assert.equal(url.startsWith(`${CANONICAL}/auth/callback?`), true);
  assert.equal(url.includes("vercel.app"), false);
  assert.equal(url.includes(PREVIEW_ORIGIN), false);

  const withSiteUrl = authCallbackUrl("/account", {
    siteUrl: CANONICAL,
    requestOrigin: PREVIEW_ORIGIN,
    vercelEnv: "production",
  });
  assert.equal(withSiteUrl.includes("vercel.app"), false);
});

// --- GET /auth/callback ------------------------------------------------------

test("auth callback missing code redirects to login?error=link without exchanging", async () => {
  const calls: ExchangeCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = { supabase: exchangeStub({ calls }) };

  const response = await authCallbackGet(
    new Request(`${CANONICAL}/auth/callback?next=/account`),
  );

  assert.equal(response.status, 307);
  assert.equal(redirectLocation(response), `${CANONICAL}/login?error=link`);
  assert.equal(calls.length, 0);
});

test("auth callback failed exchange redirects to login?error=link without leaking error text", async () => {
  const calls: ExchangeCall[] = [];
  const rawError = "secret-exchange-failure-detail-xyz";
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: exchangeStub({ calls, error: { message: rawError } }),
  };

  const response = await authCallbackGet(
    new Request(`${CANONICAL}/auth/callback?code=bad-code&next=/account`),
  );

  assert.equal(response.status, 307);
  const location = redirectLocation(response);
  assert.equal(location, `${CANONICAL}/login?error=link`);
  assert.equal(location.includes(rawError), false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.code, "bad-code");
});

test("auth callback valid code with no next redirects to /account", async () => {
  const calls: ExchangeCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = { supabase: exchangeStub({ calls }) };

  const response = await authCallbackGet(
    new Request(`${CANONICAL}/auth/callback?code=ok-code`),
  );

  assert.equal(response.status, 307);
  assert.equal(redirectLocation(response), `${CANONICAL}/account`);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.code, "ok-code");
});

test("auth callback valid code with next=/reset-password redirects there", async () => {
  const calls: ExchangeCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = { supabase: exchangeStub({ calls }) };

  const response = await authCallbackGet(
    new Request(`${CANONICAL}/auth/callback?code=ok-code&next=/reset-password`),
  );

  assert.equal(response.status, 307);
  assert.equal(redirectLocation(response), `${CANONICAL}/reset-password`);
  assert.equal(calls.length, 1);
});

test("auth callback rejects unsafe next and redirects to /account", async () => {
  const calls: ExchangeCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = { supabase: exchangeStub({ calls }) };

  for (const unsafe of ["https://evil.com", "//evil.com"]) {
    const response = await authCallbackGet(
      new Request(
        `${CANONICAL}/auth/callback?code=ok-code&next=${encodeURIComponent(unsafe)}`,
      ),
    );
    assert.equal(response.status, 307, unsafe);
    assert.equal(redirectLocation(response), `${CANONICAL}/account`, unsafe);
  }
  assert.equal(calls.length, 2);
});

test("auth callback on vercel.app preview with NEXT_PUBLIC_SITE_URL redirects to canonical origin", async () => {
  process.env.NEXT_PUBLIC_SITE_URL = CANONICAL;
  const calls: ExchangeCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = { supabase: exchangeStub({ calls }) };

  const response = await authCallbackGet(
    new Request(`${PREVIEW_ORIGIN}/auth/callback?code=abc`),
  );

  assert.equal(response.status, 307);
  const location = redirectLocation(response);
  assert.equal(location, `${CANONICAL}/account`);
  assert.equal(location.includes("vercel.app"), false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.code, "abc");
});

// --- Source wiring: app/auth/actions.ts --------------------------------------

test("signUp and requestPasswordReset wire safeNext and authCallbackUrl", () => {
  const actions = readRepo("app/auth/actions.ts");

  assert.match(actions, /from ["']@\/lib\/auth-redirect["']/);
  assert.match(actions, /from ["']@\/lib\/navigation["']/);

  assert.match(actions, /const nextPath = safeNext\(formData\.get\(["']next["']\)\)/);
  assert.match(
    actions,
    /emailRedirectTo:\s*authCallbackUrl\(nextPath,\s*\{\s*requestOrigin:\s*origin\s*\}\)/,
  );

  assert.match(
    actions,
    /redirectTo:\s*authCallbackUrl\(["']\/reset-password["'],\s*\{\s*requestOrigin:\s*origin\s*\}\)/,
  );
});
