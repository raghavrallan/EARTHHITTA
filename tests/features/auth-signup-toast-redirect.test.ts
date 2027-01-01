// feature: auth-signup-toast-redirect
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import { renderLoginPage } from "../helpers/render-login-page.mjs";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type SignUpCall = {
  email: string;
  password: string;
  options?: {
    data?: { full_name?: string };
    emailRedirectTo?: string;
  };
};

type FeatureTestGlob = {
  __featureTest?: {
    supabase?: {
      auth: {
        signUp: (args: SignUpCall) => Promise<{
          data: { session: unknown; user?: unknown };
          error: { message: string; code?: string } | null;
        }>;
      };
    };
    requestHeaders?: Record<string, string>;
  };
  __featureStubControl?: FeatureStubControl;
};

function featureGlob(): FeatureTestGlob {
  return globalThis as FeatureTestGlob;
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const EMAIL = "shopper@example.com";
const FULL_NAME = "Test Shopper";
const PASSWORD = "password12";

const LINK_ERROR_NOTICE =
  "That confirmation or reset link has expired or is invalid. Request a new link, or sign in if your account is already confirmed.";
const LINK_ERROR_FLASH_TITLE = "That link is no longer valid";
const DENIED_COPY = "Access was denied or cancelled";
const REGISTERED_TITLE = "Check your inbox";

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

async function catchRedirect(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
    assert.fail("expected redirect");
  } catch (error) {
    assert.ok(error instanceof Error);
    return String((error as { digest?: string }).digest ?? error.message);
  }
}

function redirectPath(digest: string): string {
  assert.match(digest, /NEXT_REDIRECT/);
  const parts = digest.split(";");
  const path = parts[2];
  assert.ok(path, `expected redirect path in digest: ${digest}`);
  return path;
}

function registerForm(overrides: Record<string, string | null | undefined> = {}): FormData {
  const form = new FormData();
  const fields: Record<string, string | null | undefined> = {
    fullName: FULL_NAME,
    email: EMAIL,
    password: PASSWORD,
    next: "/account",
    ...overrides,
  };
  for (const [key, value] of Object.entries(fields)) {
    if (value != null) {
      form.set(key, value);
    }
  }
  return form;
}

function signUpStub(options: {
  calls: SignUpCall[];
  session?: unknown;
  error?: { message: string; code?: string } | null;
}) {
  return {
    auth: {
      async signUp(args: SignUpCall) {
        options.calls.push(args);
        if (options.error) {
          return { data: { session: null }, error: options.error };
        }
        return {
          data: {
            session: options.session === undefined ? null : options.session,
            user: { id: "user-1" },
          },
          error: null,
        };
      },
    },
  };
}

snapshotEnv();

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
  restoreEnv();
});

let signUp: typeof import("../../app/auth/actions.ts").signUp;

before(async () => {
  await enableStubs();
  ({ signUp } = await import("../../app/auth/actions.ts"));
  await disableStubs();
});

const idle = { status: "idle" as const, message: "" };

// --- signUp redirects (confirmation required / session returned) -------------

test("signUp with no session redirects to /login?registered=1 without next when next is /account", async () => {
  const calls: SignUpCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = { supabase: signUpStub({ calls }) };

  const digest = await catchRedirect(() => signUp(idle, registerForm({ next: "/account" })));
  const location = redirectPath(digest);

  assert.equal(location, "/login?registered=1");
  assert.equal(location.includes("next="), false);
  assert.equal(location.includes(EMAIL), false);
  assert.equal(location.toLowerCase().includes("shopper"), false);
  assert.equal(location.includes(FULL_NAME), false);
  assert.equal(calls.length, 1);
});

test("signUp with no session keeps a sanitized non-default next and never puts email in the URL", async () => {
  const calls: SignUpCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = { supabase: signUpStub({ calls }) };

  const digest = await catchRedirect(() => signUp(idle, registerForm({ next: "/checkout" })));
  const location = redirectPath(digest);
  const url = new URL(location, "http://localhost");

  assert.equal(url.pathname, "/login");
  assert.equal(url.searchParams.get("registered"), "1");
  assert.equal(url.searchParams.get("next"), "/checkout");
  assert.equal(url.searchParams.has("email"), false);
  assert.equal(location.includes(EMAIL), false);
  assert.equal(location.includes(encodeURIComponent(EMAIL)), false);
  assert.equal(Object.fromEntries(url.searchParams.entries()).email, undefined);
  assert.equal(calls.length, 1);
});

test("signUp with no session drops unsafe or external next values", async () => {
  const calls: SignUpCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = { supabase: signUpStub({ calls }) };

  for (const unsafe of ["https://evil.com", "//evil.com", "javascript:alert(1)"]) {
    const digest = await catchRedirect(() => signUp(idle, registerForm({ next: unsafe })));
    const location = redirectPath(digest);
    assert.equal(location, "/login?registered=1", unsafe);
    assert.equal(location.includes("evil"), false, unsafe);
    assert.equal(location.includes("javascript"), false, unsafe);
    assert.equal(location.includes(EMAIL), false, unsafe);
  }
  assert.equal(calls.length, 3);
});

test("signUp that returns a session redirects to the sanitized next", async () => {
  const calls: SignUpCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: signUpStub({ calls, session: { access_token: "tok" } }),
  };

  const digest = await catchRedirect(() => signUp(idle, registerForm({ next: "/checkout" })));
  assert.equal(redirectPath(digest), "/checkout");
  assert.equal(calls.length, 1);

  const defaultDigest = await catchRedirect(() =>
    signUp(idle, registerForm({ next: "/account" })),
  );
  assert.equal(redirectPath(defaultDigest), "/account");

  const unsafeDigest = await catchRedirect(() =>
    signUp(idle, registerForm({ next: "https://evil.com" })),
  );
  assert.equal(redirectPath(unsafeDigest), "/account");
  assert.equal(redirectPath(unsafeDigest).includes("evil"), false);
});

test("signUp validation errors are unchanged and do not redirect", async () => {
  const calls: SignUpCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = { supabase: signUpStub({ calls }) };

  const shortName = await signUp(idle, registerForm({ fullName: "A" }));
  assert.equal(shortName.status, "error");
  assert.equal(shortName.message, "Enter your name.");

  const badEmail = await signUp(idle, registerForm({ email: "not-an-email" }));
  assert.equal(badEmail.status, "error");
  assert.match(badEmail.message ?? "", /email|valid|check/i);

  const shortPassword = await signUp(idle, registerForm({ password: "short" }));
  assert.equal(shortPassword.status, "error");
  assert.equal(shortPassword.message, "Use at least 8 characters.");

  assert.equal(calls.length, 0);
});

test("signUp existing-email Auth errors redirect like confirmation-required success", async () => {
  const calls: SignUpCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: signUpStub({
      calls,
      error: { message: "exists", code: "user_already_exists" },
    }),
  };

  const digest = await catchRedirect(() => signUp(idle, registerForm()));
  const location = redirectPath(digest);
  assert.equal(location, "/login?registered=1");
  assert.equal(location.includes(EMAIL), false);
  assert.equal(calls.length, 1);
});

test("signUp unknown Auth errors return a generic message without redirecting", async () => {
  const calls: SignUpCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: signUpStub({
      calls,
      error: { message: "rate limited", code: "over_request_rate_limit" },
    }),
  };

  const result = await signUp(idle, registerForm());
  assert.equal(result.status, "error");
  assert.equal(result.message, "An account could not be created with that email.");
  assert.equal(calls.length, 1);
});

// --- /login AuthFlash + Notice mapping (rendered behavior) -------------------

test("login page maps registered=1 and error=link to AuthFlash and Notice; unknown values are ignored", async () => {
  const registeredHtml = await renderLoginPage({ registered: "1" });
  assert.equal(registeredHtml.includes(REGISTERED_TITLE), true);
  assert.equal(
    registeredHtml.includes(
      "We sent a confirmation link to your email. Confirm it, then sign in.",
    ),
    true,
  );
  assert.equal(
    registeredHtml.includes(
      "If no email arrives in a few minutes, you may already have an account — try signing in or",
    ),
    true,
  );
  assert.match(registeredHtml, /href="\/forgot-password"/);
  assert.equal(registeredHtml.includes("reset your password"), true);
  assert.equal(registeredHtml.includes(LINK_ERROR_FLASH_TITLE), false);
  assert.equal(registeredHtml.includes(LINK_ERROR_NOTICE), false);

  const linkHtml = await renderLoginPage({ error: "link" });
  assert.equal(linkHtml.includes(LINK_ERROR_FLASH_TITLE), true);
  assert.equal(linkHtml.includes(LINK_ERROR_NOTICE), true);
  assert.equal(
    linkHtml.includes("Request a new confirmation or reset link, or sign in if your account is already confirmed."),
    true,
  );
  assert.equal(linkHtml.includes(REGISTERED_TITLE), false);
  assert.equal(linkHtml.includes("already have an account"), false);

  const deniedHtml = await renderLoginPage({ error: "denied" });
  assert.equal(deniedHtml.includes(DENIED_COPY), true);
  assert.equal(deniedHtml.includes("That sign-in was cancelled"), true);
  assert.equal(deniedHtml.includes(LINK_ERROR_FLASH_TITLE), false);
  assert.equal(deniedHtml.includes(REGISTERED_TITLE), false);

  for (const raw of ["<script>x</script>", "somethingrandom"]) {
    const html = await renderLoginPage({ error: raw });
    assert.equal(html.includes(REGISTERED_TITLE), false, raw);
    assert.equal(html.includes(LINK_ERROR_FLASH_TITLE), false, raw);
    assert.equal(html.includes(LINK_ERROR_NOTICE), false, raw);
    assert.equal(html.includes(DENIED_COPY), false, raw);
    assert.equal(html.includes("That sign-in was cancelled"), false, raw);
    assert.equal(html.includes("Password updated"), false, raw);
    assert.equal(html.includes(raw), false, `raw error echoed: ${raw}`);
    assert.equal(html.includes("somethingrandom"), false);
    assert.equal(html.includes("<script>"), false);
  }

  // registered=1 wins the AuthFlash kind over an allowlisted error token.
  const both = await renderLoginPage({ registered: "1", error: "link" });
  assert.equal(both.includes(REGISTERED_TITLE), true);
  assert.equal(both.includes(LINK_ERROR_FLASH_TITLE), false);
  assert.equal(both.includes("already have an account"), true);
});

// --- Toast accessibility contract --------------------------------------------

test("Toast uses status/polite for ok, alert/assertive for errors, and a labelled close button", () => {
  const toast = readRepo("components/ui/toast.tsx");

  assert.match(toast, /role=\{isError\s*\?\s*["']alert["']\s*:\s*["']status["']\}/);
  assert.match(
    toast,
    /aria-live=\{isError\s*\?\s*["']assertive["']\s*:\s*["']polite["']\}/,
  );
  assert.match(toast, /aria-atomic=["']true["']/);
  assert.match(toast, /aria-label=["']Dismiss notification["']/);
  assert.match(toast, />\s*Close\s*</);
  assert.match(toast, /type=["']button["']/);
});

// --- Register form no longer shows success copy ------------------------------

test("RegisterForm shows only error notices after signup toast redirect change", () => {
  const forms = readRepo("components/auth/forms.tsx");
  const registerStart = forms.indexOf("export function RegisterForm");
  const registerEnd = forms.indexOf("export function ForgotForm");
  assert.ok(registerStart >= 0 && registerEnd > registerStart);
  const registerForm = forms.slice(registerStart, registerEnd);

  assert.match(
    registerForm,
    /\{state\.status === ["']error["'] && state\.message \? <Notice tone=["']error["']>\{state\.message\}<\/Notice> : null\}/,
  );
  assert.equal(registerForm.includes("success"), false);
  assert.equal(registerForm.includes('tone="ok"'), false);
});
