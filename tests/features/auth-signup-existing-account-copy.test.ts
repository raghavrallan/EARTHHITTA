// feature: auth-signup-existing-account-copy
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";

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

type SignUpUser = {
  id: string;
  identities?: unknown[];
};

type FeatureTestGlob = {
  __featureTest?: {
    supabase?: {
      auth: {
        signUp: (args: SignUpCall) => Promise<{
          data: { session: unknown; user?: SignUpUser | null };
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
const NEW_EMAIL = "brand-new@example.com";
const EXISTING_EMAIL = "already-here@example.com";
const FULL_NAME = "Test Shopper";
const PASSWORD = "password12";

const HINT_FRAGMENT =
  "If no email arrives in a few minutes, you may already have an account — try signing in or";
const INBOX_FRAGMENT =
  "We sent a confirmation link to your email. Confirm it, then sign in.";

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

function registerForm(
  email: string,
  overrides: Record<string, string | null | undefined> = {},
): FormData {
  const form = new FormData();
  const fields: Record<string, string | null | undefined> = {
    fullName: FULL_NAME,
    email,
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
  user: SignUpUser;
  session?: unknown;
  error?: { message: string; code?: string } | null;
}) {
  return {
    auth: {
      async signUp(args: SignUpCall) {
        options.calls.push(args);
        if (options.error) {
          return { data: { session: null, user: null }, error: options.error };
        }
        return {
          data: {
            session: options.session === undefined ? null : options.session,
            user: options.user,
          },
          error: null,
        };
      },
    },
  };
}

/** Brand-new signup: confirmation required, identities present. */
function newAccountUser(): SignUpUser {
  return { id: "user-new", identities: [{ provider: "email" }] };
}

/**
 * Existing-account anti-enumeration shape: Supabase may return success with no
 * session and empty identities (e.g. user_repeated_signup) instead of an error.
 */
function existingAccountUser(): SignUpUser {
  return { id: "user-existing", identities: [] };
}

function assertNoPiiInLocation(location: string, email: string) {
  assert.equal(location.includes(email), false, location);
  assert.equal(location.includes(encodeURIComponent(email)), false, location);
  assert.equal(location.includes(FULL_NAME), false, location);
  assert.equal(location.toLowerCase().includes("shopper"), false, location);
  const url = new URL(location, "http://localhost");
  assert.equal(url.searchParams.has("email"), false, location);
  assert.equal(url.searchParams.has("fullName"), false, location);
  assert.equal(url.searchParams.has("name"), false, location);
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

// --- No account enumeration: identical redirect for new vs existing email ----

test("signUp no-session redirect is identical for new email and existing-email anti-enumeration shapes", async () => {
  const newCalls: SignUpCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: signUpStub({ calls: newCalls, user: newAccountUser() }),
  };
  const newDigest = await catchRedirect(() =>
    signUp(idle, registerForm(NEW_EMAIL, { next: "/account" })),
  );
  const newLocation = redirectPath(newDigest);

  const existingCalls: SignUpCall[] = [];
  featureGlob().__featureTest = {
    supabase: signUpStub({ calls: existingCalls, user: existingAccountUser() }),
  };
  const existingDigest = await catchRedirect(() =>
    signUp(idle, registerForm(EXISTING_EMAIL, { next: "/account" })),
  );
  const existingLocation = redirectPath(existingDigest);

  assert.equal(newLocation, "/login?registered=1");
  assert.equal(existingLocation, newLocation);
  assertNoPiiInLocation(newLocation, NEW_EMAIL);
  assertNoPiiInLocation(existingLocation, EXISTING_EMAIL);
  assert.equal(newCalls.length, 1);
  assert.equal(existingCalls.length, 1);
  assert.equal(newCalls[0]?.email, NEW_EMAIL);
  assert.equal(existingCalls[0]?.email, EXISTING_EMAIL);
});

test("signUp keeps the same sanitized next for new and existing-email cases and never leaks email or name", async () => {
  const newCalls: SignUpCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: signUpStub({ calls: newCalls, user: newAccountUser() }),
  };
  const newLocation = redirectPath(
    await catchRedirect(() => signUp(idle, registerForm(NEW_EMAIL, { next: "/checkout" }))),
  );

  const existingCalls: SignUpCall[] = [];
  featureGlob().__featureTest = {
    supabase: signUpStub({ calls: existingCalls, user: existingAccountUser() }),
  };
  const existingLocation = redirectPath(
    await catchRedirect(() =>
      signUp(idle, registerForm(EXISTING_EMAIL, { next: "/checkout" })),
    ),
  );

  assert.equal(newLocation, "/login?registered=1&next=%2Fcheckout");
  assert.equal(existingLocation, newLocation);

  for (const [location, email] of [
    [newLocation, NEW_EMAIL],
    [existingLocation, EXISTING_EMAIL],
  ] as const) {
    const url = new URL(location, "http://localhost");
    assert.equal(url.pathname, "/login");
    assert.equal(url.searchParams.get("registered"), "1");
    assert.equal(url.searchParams.get("next"), "/checkout");
    assertNoPiiInLocation(location, email);
  }
});

test("signUp action does not branch on identities or account existence before the registered=1 redirect", () => {
  const actions = readRepo("app/auth/actions.ts");
  const signUpStart = actions.indexOf("export async function signUp");
  const signUpEnd = actions.indexOf("export async function requestPasswordReset");
  assert.ok(signUpStart >= 0 && signUpEnd > signUpStart);
  const signUpBody = actions.slice(signUpStart, signUpEnd);

  assert.equal(signUpBody.includes("identities"), false);
  assert.equal(signUpBody.includes("user_repeated_signup"), false);
  assert.equal(/data\.user/.test(signUpBody), false);
  assert.match(signUpBody, /if\s*\(\s*!data\.session\s*\)/);
  // Same registered=1 path via shared helper (also used for existing-email Auth errors).
  assert.match(signUpBody, /redirectAfterSignupRegistered\(\s*nextPath\s*\)/);
  assert.match(actions, /registered:\s*["']1["']/);
  assert.match(actions, /redirect\(`\/login\?\$\{params\.toString\(\)\}`\)/);
});

// --- Same toast + notice copy for everyone; forgot-password link -------------

test("registered toast and /login notice share the inbox + existing-account hint and both link to /forgot-password", () => {
  const flash = readRepo("components/auth/auth-flash.tsx");
  const login = readRepo("app/login/page.tsx");

  const registeredFlash = flash.match(
    /registered:\s*\{[\s\S]*?["']link-error["']/,
  );
  assert.ok(registeredFlash, "expected registered flash copy block");
  const flashBlock = registeredFlash[0];

  assert.match(flashBlock, /Check your inbox/);
  assert.match(flashBlock, new RegExp(INBOX_FRAGMENT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(
    flashBlock,
    /If no\s+email arrives in a few minutes, you may already have an account — try signing\s+in or/,
  );
  assert.match(
    flashBlock,
    /<Link\s+href=["']\/forgot-password["'][\s\S]*?>\s*reset your password\s*<\/Link>/,
  );

  const noticeBlock = login.match(
    /\{registered\s*\?\s*\([\s\S]*?<Notice\s+tone=["']ok["']>[\s\S]*?<\/Notice>[\s\S]*?\)\s*:\s*null\}/,
  );
  assert.ok(noticeBlock, "expected registered Notice block");
  const notice = noticeBlock[0];

  assert.match(notice, /Check your inbox/);
  assert.match(notice, new RegExp(INBOX_FRAGMENT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(
    notice,
    /If\s+no email arrives in a few minutes, you may already have an account — try signing in or/,
  );
  assert.match(
    notice,
    /<Link\s+href=["']\/forgot-password["'][\s\S]*?>\s*reset your password\s*<\/Link>/,
  );

  // Same calm hint for everyone: UI never inspects whether the email exists.
  assert.equal(flash.includes("identities"), false);
  assert.equal(login.includes("identities"), false);
  assert.equal(login.includes("user_repeated_signup"), false);
  assert.equal(flash.includes("user_repeated_signup"), false);
  assert.equal(/already\s+have\s+an\s+account/.test(flashBlock), true);
  assert.equal(/already\s+have\s+an\s+account/.test(notice), true);
  assert.equal(HINT_FRAGMENT.length > 0, true);
});

test("login and AuthFlash never branch registered copy on account existence; only registered=1 shows the hint", () => {
  const login = readRepo("app/login/page.tsx");
  const flash = readRepo("components/auth/auth-flash.tsx");

  assert.match(login, /firstQueryValue\(params\.registered\) === ["']1["']/);
  assert.match(
    login,
    /flashKind:\s*AuthFlashKind\s*\|\s*null\s*=\s*registered\s*\?\s*["']registered["']\s*:\s*linkError\s*\?\s*["']link-error["']\s*:\s*null/,
  );
  assert.match(login, /\{flashKind\s*\?\s*<AuthFlash\s+kind=\{flashKind\}\s*\/>\s*:\s*null\}/);
  assert.match(login, /\{registered\s*\?\s*\([\s\S]*?<Notice\s+tone=["']ok["']/);

  // Hint lives only inside the registered-gated notice / registered flash kind.
  const beforeRegisteredNotice = login.slice(0, login.indexOf("{registered ?"));
  assert.equal(beforeRegisteredNotice.includes("forgot-password"), false);
  assert.equal(beforeRegisteredNotice.includes("already have an account"), false);

  assert.match(flash, /export type AuthFlashKind = ["']registered["'] \| ["']link-error["']/);
  assert.equal(flash.includes('"registered"'), true);
  assert.equal(flash.includes('"link-error"'), true);
});

test("unknown registered values and missing param show no existing-account hint; error=link notice is unchanged", () => {
  const login = readRepo("app/login/page.tsx");
  const flash = readRepo("components/auth/auth-flash.tsx");

  // Only exact registered=1 unlocks the ok notice / registered flash.
  assert.match(login, /firstQueryValue\(params\.registered\) === ["']1["']/);
  assert.equal(/registered\s*===\s*["']true["']/.test(login), false);
  assert.equal(/params\.registered\)\s*!==\s*null/.test(login), false);

  const linkErrorNotice = login.match(
    /\{linkError\s*\?\s*\([\s\S]*?<Notice\s+tone=["']error["']>[\s\S]*?<\/Notice>[\s\S]*?\)\s*:\s*null\}/,
  );
  assert.ok(linkErrorNotice, "expected linkError Notice block");
  const linkNotice = linkErrorNotice[0];
  assert.match(
    linkNotice,
    /That confirmation or reset link has expired or is invalid\.\s+Request a new link, or sign in if your\s+account is already confirmed\./,
  );
  assert.equal(linkNotice.includes("already have an account"), false);
  assert.equal(linkNotice.includes("forgot-password"), false);
  assert.equal(linkNotice.includes("If no email arrives"), false);

  const linkErrorFlash = flash.match(
    /["']link-error["']:\s*\{[\s\S]*?\},\s*\};/,
  );
  assert.ok(linkErrorFlash, "expected link-error flash copy");
  assert.match(
    linkErrorFlash[0],
    /Request a new confirmation or reset link, or sign in if your account is already confirmed\./,
  );
  assert.equal(linkErrorFlash[0].includes("already have an account"), false);
  assert.equal(linkErrorFlash[0].includes("forgot-password"), false);
  assert.equal(linkErrorFlash[0].includes("If no email arrives"), false);
});
