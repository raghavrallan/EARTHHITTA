// feature: oauth-consent
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import { safeNext } from "../../lib/navigation.ts";
import {
  AUTHORIZATION_ID_MAX_LENGTH,
  authorizationIdSchema,
  buildOAuthConsentPath,
  buildOAuthLoginRedirect,
  formatOAuthScopeLabel,
  isValidAuthorizationId,
  isValidOAuthRedirectUrl,
  parseAuthorizationId,
  parseOAuthScopes,
} from "../../lib/oauth.ts";
import { privatePageMetadata } from "../../lib/seo.ts";
import { sanitizeNextPath } from "../../lib/security-headers.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestGlob = {
  __featureTest?: {
    supabase?: unknown;
  };
  __featureStubControl?: FeatureStubControl;
};

function featureGlob(): FeatureTestGlob {
  return globalThis as FeatureTestGlob;
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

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

async function catchRedirect(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
    assert.fail("expected redirect");
  } catch (error) {
    assert.ok(error instanceof Error);
    return String((error as { digest?: string }).digest ?? error.message);
  }
}

const VALID_UUID = "11111111-1111-4111-8111-111111111111";
const VALID_TOKEN = "authz_AbC12._~-token";
const USER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const GENERIC_CONSENT_ERROR =
  "This authorization request could not be completed. Return to the app and try again.";

type OAuthCall = {
  method: "approveAuthorization" | "denyAuthorization";
  authorizationId: string;
  options: { skipBrowserRedirect?: boolean };
};

function oauthSupabaseStub(options: {
  user?: { id: string; email?: string } | null;
  calls: OAuthCall[];
  approve?: {
    data?: { redirect_url?: string | null } | null;
    error?: { message: string } | null;
  };
  deny?: {
    data?: { redirect_url?: string | null } | null;
    error?: { message: string } | null;
  };
}) {
  const user = options.user === undefined ? { id: USER_ID, email: "buyer@example.com" } : options.user;

  return {
    auth: {
      async getUser() {
        return { data: { user }, error: null };
      },
      oauth: {
        async approveAuthorization(authorizationId: string, opts: { skipBrowserRedirect?: boolean }) {
          options.calls.push({
            method: "approveAuthorization",
            authorizationId,
            options: { ...opts },
          });
          return {
            data: options.approve?.data ?? { redirect_url: "https://app.example.com/callback" },
            error: options.approve?.error ?? null,
          };
        },
        async denyAuthorization(authorizationId: string, opts: { skipBrowserRedirect?: boolean }) {
          options.calls.push({
            method: "denyAuthorization",
            authorizationId,
            options: { ...opts },
          });
          return {
            data: options.deny?.data ?? { redirect_url: "https://app.example.com/denied" },
            error: options.deny?.error ?? null,
          };
        },
      },
    },
  };
}

function consentForm(overrides: Record<string, string | null | undefined> = {}): FormData {
  const form = new FormData();
  const fields: Record<string, string | null | undefined> = {
    authorization_id: VALID_UUID,
    ...overrides,
  };
  for (const [key, value] of Object.entries(fields)) {
    if (value != null) {
      form.set(key, value);
    }
  }
  return form;
}

let approveOAuthConsent: typeof import("../../app/oauth/consent/actions.ts").approveOAuthConsent;
let denyOAuthConsent: typeof import("../../app/oauth/consent/actions.ts").denyOAuthConsent;

before(async () => {
  await enableStubs();
  ({ approveOAuthConsent, denyOAuthConsent } = await import("../../app/oauth/consent/actions.ts"));
  await disableStubs();
});

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
});

// --- 1. authorization_id helpers ---------------------------------------------

test("AUTHORIZATION_ID_MAX_LENGTH is 128", () => {
  assert.equal(AUTHORIZATION_ID_MAX_LENGTH, 128);
});

test("authorizationIdSchema and isValidAuthorizationId accept UUIDs and RFC 3986 unreserved tokens", () => {
  const valid = [
    VALID_UUID,
    VALID_UUID.toUpperCase(),
    "a",
    "Z9",
    "token._~-ok",
    "AbC123._~-",
    "a".repeat(AUTHORIZATION_ID_MAX_LENGTH),
  ];
  for (const value of valid) {
    assert.equal(authorizationIdSchema.safeParse(value).success, true, value);
    assert.equal(isValidAuthorizationId(value), true, value);
  }
});

test("parseAuthorizationId trims surrounding whitespace then validates", () => {
  assert.equal(parseAuthorizationId(`  ${VALID_UUID}  `), VALID_UUID);
  assert.equal(parseAuthorizationId(`\t${VALID_TOKEN}\n`), VALID_TOKEN);
  assert.equal(parseAuthorizationId(` ${VALID_TOKEN} `), VALID_TOKEN);
  assert.equal(parseAuthorizationId("  "), null);
  // Internal whitespace remains invalid after trim.
  assert.equal(parseAuthorizationId(" bad id "), null);
});

test("authorization id helpers reject empty overlong whitespace control chars punctuation slashes and non-strings", () => {
  const rejected: unknown[] = [
    "",
    "   ",
    "a".repeat(AUTHORIZATION_ID_MAX_LENGTH + 1),
    "has space",
    "tab\there",
    "null\x00byte",
    "new\nline",
    "carriage\rreturn",
    "del\x7fchar",
    ".leading-dot",
    "-leading-dash",
    "_leading-underscore",
    "~leading-tilde",
    "has/slash",
    "has?query",
    "has#fragment",
    'has"quote',
    "has'quote",
    null,
    undefined,
    42,
    true,
    {},
    [],
  ];
  for (const value of rejected) {
    assert.equal(authorizationIdSchema.safeParse(value).success, false, String(value));
    assert.equal(isValidAuthorizationId(value), false, String(value));
    assert.equal(parseAuthorizationId(value), null, String(value));
  }
});

// --- 2. Consent path / login redirect + safeNext round-trip ------------------

test("buildOAuthConsentPath encodes a valid id and falls back without one", () => {
  assert.equal(
    buildOAuthConsentPath(VALID_UUID),
    `/oauth/consent?authorization_id=${encodeURIComponent(VALID_UUID)}`,
  );
  assert.equal(
    buildOAuthConsentPath(VALID_TOKEN),
    `/oauth/consent?authorization_id=${encodeURIComponent(VALID_TOKEN)}`,
  );
  assert.equal(buildOAuthConsentPath(""), "/oauth/consent");
  assert.equal(buildOAuthConsentPath("bad id"), "/oauth/consent");
  assert.equal(buildOAuthConsentPath("has/slash"), "/oauth/consent");
});

test("buildOAuthLoginRedirect wraps consent path in /login?next= for valid and invalid ids", () => {
  const validConsent = buildOAuthConsentPath(VALID_UUID);
  assert.equal(
    buildOAuthLoginRedirect(VALID_UUID),
    `/login?next=${encodeURIComponent(validConsent)}`,
  );
  assert.equal(buildOAuthLoginRedirect("not valid"), `/login?next=${encodeURIComponent("/oauth/consent")}`);
});

test("consent next path survives safeNext and sanitizeNextPath after sign-in", () => {
  const consentPath = buildOAuthConsentPath(VALID_UUID);
  const login = buildOAuthLoginRedirect(VALID_UUID);
  assert.equal(login.startsWith("/login?next="), true);

  const encodedNext = login.slice("/login?next=".length);
  const decodedNext = decodeURIComponent(encodedNext);
  assert.equal(decodedNext, consentPath);
  assert.equal(safeNext(decodedNext), consentPath);
  assert.equal(sanitizeNextPath(decodedNext), consentPath);
  assert.equal(safeNext(consentPath, "/account"), consentPath);
  assert.match(consentPath, /^\/oauth\/consent\?authorization_id=/);
});

// --- 3. Scopes ---------------------------------------------------------------

test("parseOAuthScopes splits space-separated tokens, dedupes in order, and rejects blank inputs", () => {
  assert.deepEqual(parseOAuthScopes("openid profile email"), ["openid", "profile", "email"]);
  assert.deepEqual(parseOAuthScopes("  openid   profile  openid  email  "), [
    "openid",
    "profile",
    "email",
  ]);
  assert.deepEqual(parseOAuthScopes("openid\tprofile\nemail"), ["openid", "profile", "email"]);
  assert.deepEqual(parseOAuthScopes(""), []);
  assert.deepEqual(parseOAuthScopes("   "), []);
  assert.deepEqual(parseOAuthScopes(null), []);
  assert.deepEqual(parseOAuthScopes(undefined), []);
  assert.deepEqual(parseOAuthScopes(12), []);
});

test("formatOAuthScopeLabel covers known OIDC scopes, case-insensitivity, and custom labels", () => {
  assert.equal(formatOAuthScopeLabel("openid"), "Sign you in (OpenID)");
  assert.equal(formatOAuthScopeLabel("profile"), "View your profile name and picture");
  assert.equal(formatOAuthScopeLabel("email"), "View your email address");
  assert.equal(formatOAuthScopeLabel("phone"), "View your phone number");
  assert.equal(formatOAuthScopeLabel("offline_access"), "Stay connected when you are offline");

  assert.equal(formatOAuthScopeLabel("OPENID"), "Sign you in (OpenID)");
  assert.equal(formatOAuthScopeLabel(" Offline_Access "), "Stay connected when you are offline");

  assert.equal(formatOAuthScopeLabel("custom_read"), "Custom read");
  assert.equal(formatOAuthScopeLabel("read-write"), "Read write");
  assert.equal(formatOAuthScopeLabel("mixed_scope-name"), "Mixed scope name");

  assert.equal(formatOAuthScopeLabel(""), "Additional access");
  assert.equal(formatOAuthScopeLabel("   "), "Additional access");
  assert.equal(formatOAuthScopeLabel("___"), "Additional access");
  assert.equal(formatOAuthScopeLabel("---"), "Additional access");
  assert.equal(formatOAuthScopeLabel("_-_"), "Additional access");
});

// --- 4. Redirect URL gate ----------------------------------------------------

test("isValidOAuthRedirectUrl accepts https and local http hosts", () => {
  const accepted = [
    "https://app.example.com/callback",
    "https://example.com",
    "https://sub.example.co.uk/path?code=1#frag",
    "http://localhost",
    "http://localhost:3000/callback",
    "http://127.0.0.1",
    "http://127.0.0.1:54321/auth/v1/callback?x=1",
  ];
  for (const url of accepted) {
    assert.equal(isValidOAuthRedirectUrl(url), true, url);
  }
});

test("isValidOAuthRedirectUrl rejects dangerous non-local relative empty overlong and non-string values", () => {
  const rejected: unknown[] = [
    "javascript:alert(1)",
    "data:text/html,hi",
    "vbscript:msgbox(1)",
    "http://example.com/callback",
    "http://evil.example",
    "/account",
    "//evil.com",
    "",
    "a".repeat(2049),
    "https://example.com/\x00",
    "https://example.com/\n",
    "not a url",
    "https://",
    null,
    undefined,
    42,
    true,
    {},
  ];
  for (const url of rejected) {
    assert.equal(isValidOAuthRedirectUrl(url), false, String(url));
  }
});

// --- 5. Server actions: invalid FormData -------------------------------------

test("approveOAuthConsent and denyOAuthConsent return generic error for invalid or missing authorization_id", async () => {
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: oauthSupabaseStub({ calls: [] }),
  };

  const idle = { status: "idle" as const, message: "" };
  const cases: Array<FormData | (() => FormData)> = [
    () => consentForm({ authorization_id: "" }),
    () => consentForm({ authorization_id: "bad id" }),
    () => consentForm({ authorization_id: "has/slash" }),
    () => consentForm({ authorization_id: "a".repeat(AUTHORIZATION_ID_MAX_LENGTH + 1) }),
    () => consentForm({ authorization_id: null }),
    () => new FormData(),
  ];

  for (const makeForm of cases) {
    const form = typeof makeForm === "function" ? makeForm() : makeForm;
    const approve = await approveOAuthConsent(idle, form);
    assert.equal(approve.status, "error");
    assert.equal(approve.message, GENERIC_CONSENT_ERROR);
    assert.equal(approve.message.includes("Error"), false);
    assert.equal(approve.message.includes("stack"), false);

    const deny = await denyOAuthConsent(idle, form);
    assert.equal(deny.status, "error");
    assert.equal(deny.message, GENERIC_CONSENT_ERROR);
  }
});

// --- 6. Server actions: session + oauth redirects ----------------------------

test("unauthenticated approve and deny redirect to /login?next=consent path", async () => {
  const calls: OAuthCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: oauthSupabaseStub({ user: null, calls }),
  };

  const idle = { status: "idle" as const, message: "" };
  const expectedLogin = buildOAuthLoginRedirect(VALID_UUID);

  const approveDigest = await catchRedirect(() => approveOAuthConsent(idle, consentForm()));
  assert.match(approveDigest, /NEXT_REDIRECT/);
  assert.ok(approveDigest.includes(encodeURIComponent("/oauth/consent?authorization_id=")));
  assert.ok(approveDigest.includes(encodeURIComponent(VALID_UUID)) || approveDigest.includes(VALID_UUID));
  assert.match(approveDigest, /\/login\?next=/);
  assert.ok(approveDigest.includes(expectedLogin) || approveDigest.includes(encodeURIComponent(expectedLogin.split("?next=")[1]!)));

  const denyDigest = await catchRedirect(() => denyOAuthConsent(idle, consentForm()));
  assert.match(denyDigest, /NEXT_REDIRECT/);
  assert.match(denyDigest, /\/login\?next=/);

  assert.equal(calls.length, 0);
});

test("approveOAuthConsent calls approveAuthorization with skipBrowserRedirect and redirects to a safe url", async () => {
  const calls: OAuthCall[] = [];
  const redirectUrl = "https://client.example.com/oauth/callback?code=abc";
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: oauthSupabaseStub({
      calls,
      approve: { data: { redirect_url: redirectUrl }, error: null },
    }),
  };

  const digest = await catchRedirect(() =>
    approveOAuthConsent({ status: "idle", message: "" }, consentForm()),
  );

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], {
    method: "approveAuthorization",
    authorizationId: VALID_UUID,
    options: { skipBrowserRedirect: true },
  });
  assert.match(digest, /NEXT_REDIRECT/);
  assert.ok(digest.includes(redirectUrl));
});

test("denyOAuthConsent calls denyAuthorization with skipBrowserRedirect and redirects to a safe url", async () => {
  const calls: OAuthCall[] = [];
  const redirectUrl = "http://localhost:3000/denied";
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: oauthSupabaseStub({
      calls,
      deny: { data: { redirect_url: redirectUrl }, error: null },
    }),
  };

  const digest = await catchRedirect(() =>
    denyOAuthConsent({ status: "idle", message: "" }, consentForm()),
  );

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], {
    method: "denyAuthorization",
    authorizationId: VALID_UUID,
    options: { skipBrowserRedirect: true },
  });
  assert.match(digest, /NEXT_REDIRECT/);
  assert.ok(digest.includes(redirectUrl));
});

test("unsafe missing or error redirect_url sends approve/deny back to consent?error=consent", async () => {
  const idle = { status: "idle" as const, message: "" };
  const errorTarget = `${buildOAuthConsentPath(VALID_UUID)}&error=consent`;

  const scenarios: Array<{
    label: string;
    approve?: {
      data?: { redirect_url?: string | null } | null;
      error?: { message: string } | null;
    };
    deny?: {
      data?: { redirect_url?: string | null } | null;
      error?: { message: string } | null;
    };
  }> = [
    {
      label: "unsafe javascript url",
      approve: { data: { redirect_url: "javascript:alert(1)" }, error: null },
      deny: { data: { redirect_url: "javascript:alert(1)" }, error: null },
    },
    {
      label: "non-local http",
      approve: { data: { redirect_url: "http://example.com/cb" }, error: null },
      deny: { data: { redirect_url: "http://example.com/cb" }, error: null },
    },
    {
      label: "missing redirect_url",
      approve: { data: {}, error: null },
      deny: { data: { redirect_url: null }, error: null },
    },
    {
      label: "oauth error",
      approve: { data: null, error: { message: "boom" } },
      deny: { data: null, error: { message: "boom" } },
    },
  ];

  for (const scenario of scenarios) {
    const approveCalls: OAuthCall[] = [];
    await enableStubs();
    featureGlob().__featureTest = {
      supabase: oauthSupabaseStub({ calls: approveCalls, approve: scenario.approve }),
    };
    const approveDigest = await catchRedirect(() => approveOAuthConsent(idle, consentForm()));
    assert.match(approveDigest, /NEXT_REDIRECT/, scenario.label);
    assert.ok(approveDigest.includes(errorTarget) || approveDigest.includes("error=consent"), scenario.label);
    assert.ok(approveDigest.includes("authorization_id="), scenario.label);
    assert.equal(approveDigest.includes("javascript:"), false, scenario.label);
    assert.equal(approveCalls.length, 1, scenario.label);

    const denyCalls: OAuthCall[] = [];
    featureGlob().__featureTest = {
      supabase: oauthSupabaseStub({ calls: denyCalls, deny: scenario.deny }),
    };
    const denyDigest = await catchRedirect(() => denyOAuthConsent(idle, consentForm()));
    assert.match(denyDigest, /NEXT_REDIRECT/, scenario.label);
    assert.ok(denyDigest.includes(errorTarget) || denyDigest.includes("error=consent"), scenario.label);
    assert.equal(denyCalls.length, 1, scenario.label);

    await disableStubs();
  }
});

// --- 7. Structural / security contracts --------------------------------------

test("consent page metadata is private noindex and wires session client oauth helpers", () => {
  const meta = privatePageMetadata({
    path: "/oauth/consent",
    title: "Authorize app — EARTHHITTA",
  });
  assert.deepEqual(meta.robots, { index: false, follow: false });

  const page = readRepo("app/oauth/consent/page.tsx");
  assert.match(page, /privatePageMetadata\(\s*\{\s*path:\s*["']\/oauth\/consent["']/);
  assert.match(page, /from ["']@\/lib\/supabase\/server["']/);
  assert.match(page, /createClient\(\)/);
  assert.equal(page.includes("createServiceClient"), false);
  assert.equal(page.includes("supabase/service"), false);
  assert.equal(page.includes("SERVICE_ROLE"), false);
  assert.match(page, /getAuthorizationDetails/);
  assert.match(page, /isValidOAuthRedirectUrl/);
  assert.match(page, /buildOAuthLoginRedirect/);
  assert.match(page, /parseAuthorizationId/);
});

test("consent actions and form gate redirects and never use the service role client", () => {
  const actions = readRepo("app/oauth/consent/actions.ts");
  assert.match(actions, /from ["']@\/lib\/supabase\/server["']/);
  assert.match(actions, /createClient\(\)/);
  assert.equal(actions.includes("createServiceClient"), false);
  assert.equal(actions.includes("supabase/service"), false);
  assert.equal(actions.includes("SERVICE_ROLE"), false);
  assert.match(actions, /approveAuthorization\([^)]*skipBrowserRedirect:\s*true/);
  assert.match(actions, /denyAuthorization\([^)]*skipBrowserRedirect:\s*true/);
  assert.match(actions, /isValidOAuthRedirectUrl\(redirectUrl\)/);
  assert.match(actions, /redirect\(redirectUrl\)/);
  assert.match(actions, /error=consent/);

  const form = readRepo("app/oauth/consent/consent-form.tsx");
  assert.match(form, /approveOAuthConsent/);
  assert.match(form, /denyOAuthConsent/);
  assert.match(form, /name=["']authorization_id["']/);
  assert.match(form, /Approve/);
  assert.match(form, /Deny/);
});
