// feature: auth-password-reset-pages
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";
import { renderResetPasswordPage } from "../helpers/render-reset-password-page.mjs";
import {
  mapAuthCallbackError,
  type AuthCallbackErrorToken,
} from "../../lib/auth-callback-errors.ts";
import { sanitizeNextPath } from "../../lib/security-headers.ts";
import {
  passwordSchema,
  registerSchema,
  resetPasswordSchema,
} from "../../lib/validation.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type ResetEmailCall = {
  email: string;
  options?: { redirectTo?: string };
};

type UpdateUserCall = { password?: string };

type FeatureTestGlob = {
  __featureTest?: {
    supabase?: {
      auth: {
        resetPasswordForEmail?: (
          email: string,
          options?: { redirectTo?: string },
        ) => Promise<{ data: unknown; error: { message: string } | null }>;
        getUser?: () => Promise<{ data: { user: { id: string } | null }; error: null }>;
        getSession?: () => Promise<{
          data: {
            session: { access_token: string; user: { id: string } } | null;
          };
          error: null;
        }>;
        updateUser?: (
          args: UpdateUserCall,
        ) => Promise<{ data: unknown; error: { message: string } | null }>;
        signOut?: () => Promise<{ error: null }>;
        exchangeCodeForSession?: (code: string) => Promise<{
          data: unknown;
          error: { message: string } | null;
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
const CANONICAL = "https://www.earthhitta.com";
const EXISTING_EMAIL = "already-here@example.com";
const UNKNOWN_EMAIL = "brand-new@example.com";
const GOOD_PASSWORD = "password12";
const RESET_SUCCESS =
  "If that account exists, we'll email you a link to choose a new password.";
const NO_SESSION_MESSAGE =
  "That reset link has expired or is invalid. Request a new link, then try again.";
const USER_ID = "user-1";
/** Recovery AMR window is 15 minutes; stay inside / outside without naming the helper. */
const RECOVERY_WINDOW_SECONDS = 15 * 60;

function unsignedJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.sig`;
}

function sessionToken(options: {
  amr: Array<{ method: string; timestamp: number }>;
  userId?: string;
  sub?: string;
}): string {
  const userId = options.userId ?? USER_ID;
  return unsignedJwt({
    sub: options.sub ?? userId,
    amr: options.amr,
  });
}

type AmrSessionOptions = {
  user?: { id: string } | null;
  amr?: Array<{ method: string; timestamp: number }>;
  /** JWT `sub` override; defaults to the session user id. */
  sub?: string;
};

function authSessionStub(options: AmrSessionOptions & {
  updateCalls?: UpdateUserCall[];
  onSignOut?: () => void;
}) {
  const user = options.user === undefined ? { id: USER_ID } : options.user;
  const now = Math.floor(Date.now() / 1000);
  const amr = options.amr ?? [{ method: "recovery", timestamp: now }];
  const token = user
    ? sessionToken({ amr, userId: user.id, sub: options.sub })
    : "";

  return {
    auth: {
      async getUser() {
        return { data: { user }, error: null };
      },
      async getSession() {
        if (!user) {
          return { data: { session: null }, error: null };
        }
        return {
          data: { session: { access_token: token, user } },
          error: null,
        };
      },
      async updateUser(args: UpdateUserCall) {
        options.updateCalls?.push(args);
        return { data: { user }, error: null };
      },
      async signOut() {
        options.onSignOut?.();
        return { error: null };
      },
    },
  };
}

function assertExpiredResetHtml(html: string, options: { signedIn?: boolean } = {}) {
  assert.equal(html.includes("That reset link has expired or is invalid"), true);
  assert.equal(html.includes("Send a new link"), true);
  assert.equal(html.includes("data-reset-form"), false);
  assert.equal(html.includes("Save password"), false);
  assert.match(html, /href="\/forgot-password"/);
  assert.equal(html.includes("We never use an email from the"), true);
  if (options.signedIn) {
    assert.equal(html.includes("Change password on your account"), true);
    assert.match(html, /href="\/account\/profile"/);
  }
}

const FORBIDDEN_CUSTOMER_COPY = ["supabase", "mail catcher", "mail-catcher", "mailcatcher"];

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

/** Collect string / JSX text literals (customer-facing copy), not identifiers. */
function customerFacingLiterals(source: string): string {
  const chunks: string[] = [];
  const re = /(["'`])((?:\\.|(?!\1)[\s\S])*?)\1/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(source)) !== null) {
    // Skip import paths and module specifiers.
    const start = match.index;
    const before = source.slice(Math.max(0, start - 40), start);
    if (/from\s*$/.test(before) || /import\s*\(\s*$/.test(before)) {
      continue;
    }
    chunks.push(match[2] ?? "");
  }
  return chunks.join("\n");
}

function assertNoVendorCopy(source: string, label: string) {
  const lower = customerFacingLiterals(source).toLowerCase();
  for (const needle of FORBIDDEN_CUSTOMER_COPY) {
    assert.equal(lower.includes(needle), false, `${label} must not mention "${needle}"`);
  }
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

function redirectLocation(response: Response): string {
  const location = response.headers.get("location");
  assert.ok(location, "expected Location header");
  return location;
}

function forgotForm(email: string): FormData {
  const form = new FormData();
  form.set("email", email);
  return form;
}

function resetForm(
  overrides: Record<string, string | null | undefined> = {},
): FormData {
  const form = new FormData();
  const fields: Record<string, string | null | undefined> = {
    password: GOOD_PASSWORD,
    confirmPassword: GOOD_PASSWORD,
    ...overrides,
  };
  for (const [key, value] of Object.entries(fields)) {
    if (value != null) {
      form.set(key, value);
    }
  }
  return form;
}

/** Signup password rule cases reused for reset schema / updatePassword. */
const SIGNUP_PASSWORD_CASES = [
  { password: "short", ok: false, message: "Use at least 8 characters." },
  { password: "a".repeat(7), ok: false, message: "Use at least 8 characters." },
  { password: "abcdefgh", ok: true },
  { password: "a".repeat(8), ok: true },
  { password: "a".repeat(72), ok: true },
  { password: "a".repeat(73), ok: false },
] as const;

snapshotEnv();

afterEach(async () => {
  delete featureGlob().__featureTest;
  await disableStubs();
  restoreEnv();
});

let requestPasswordReset: typeof import("../../app/auth/actions.ts").requestPasswordReset;
let updatePassword: typeof import("../../app/auth/actions.ts").updatePassword;
let authCallbackGet: typeof import("../../app/auth/callback/route.ts").GET;
let getValidatedAuthAccess: typeof import("../../lib/auth-access.ts").getValidatedAuthAccess;
let getRecoverySession: typeof import("../../lib/auth-recovery-session.ts").getRecoverySession;

before(async () => {
  await enableStubs();
  ({ requestPasswordReset, updatePassword } = await import("../../app/auth/actions.ts"));
  ({ GET: authCallbackGet } = await import("../../app/auth/callback/route.ts"));
  ({ getValidatedAuthAccess } = await import("@/lib/auth-access"));
  ({ getRecoverySession } = await import("../../lib/auth-recovery-session.ts"));
  await disableStubs();
});

const idle = { status: "idle" as const, message: "" };

// --- 1. forgot-password anti-enumeration ------------------------------------

test("requestPasswordReset returns the same success for existing and unknown emails", async () => {
  const existingCalls: ResetEmailCall[] = [];
  const unknownCalls: ResetEmailCall[] = [];

  await enableStubs();
  featureGlob().__featureTest = {
    supabase: {
      auth: {
        async resetPasswordForEmail(email, options) {
          existingCalls.push({ email, options });
          return { data: {}, error: null };
        },
      },
    },
  };
  const existing = await requestPasswordReset(idle, forgotForm(EXISTING_EMAIL));

  featureGlob().__featureTest = {
    supabase: {
      auth: {
        async resetPasswordForEmail(email, options) {
          unknownCalls.push({ email, options });
          // Auth may also error for unknown addresses; action still returns success.
          return { data: null, error: { message: "user not found" } };
        },
      },
    },
  };
  const unknown = await requestPasswordReset(idle, forgotForm(UNKNOWN_EMAIL));

  assert.deepEqual(existing, { status: "success", message: RESET_SUCCESS });
  assert.deepEqual(unknown, existing);
  assert.equal(existingCalls.length, 1);
  assert.equal(unknownCalls.length, 1);
  assert.equal(existingCalls[0]?.email, EXISTING_EMAIL);
  assert.equal(unknownCalls[0]?.email, UNKNOWN_EMAIL);

  for (const call of [...existingCalls, ...unknownCalls]) {
    const redirectTo = call.options?.redirectTo ?? "";
    assert.match(redirectTo, /\/auth\/callback\?/);
    assert.match(redirectTo, /next=%2Freset-password/);
    assert.equal(redirectTo.includes(EXISTING_EMAIL), false);
    assert.equal(redirectTo.includes(UNKNOWN_EMAIL), false);
    assert.equal(redirectTo.toLowerCase().includes("token"), false);
  }
});

test("requestPasswordReset does not branch copy on Auth error or account existence", () => {
  const actions = readRepo("app/auth/actions.ts");
  const start = actions.indexOf("export async function requestPasswordReset");
  const end = actions.indexOf("export async function updatePassword");
  assert.ok(start >= 0 && end > start);
  const body = actions.slice(start, end);

  assert.match(body, /RESET_REQUEST_SUCCESS/);
  assert.match(body, /status:\s*["']success["']/);
  assert.equal(body.includes("if (error)"), false);
  assert.equal(/enumerat|exists|user_not_found|identities/i.test(body), false);
  assert.match(body, /Never log the email/);
});

// --- 2. send-new-link / expired UI never reads email from URL ----------------

test("reset-password expired state links to forgot-password without reading email or tokens from the URL", async () => {
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: authSessionStub({ user: null }),
  };
  const html = await renderResetPasswordPage();
  assertExpiredResetHtml(html);

  const page = readRepo("app/reset-password/page.tsx");
  const forms = readRepo("components/auth/forms.tsx");

  // No searchParams / email query / recovery-token wiring on the page or ResetForm.
  assert.equal(page.includes("searchParams"), false);
  assert.equal(/params\.email|searchParams\.email|get\(["']email["']\)/.test(page), false);
  assert.equal(/access_token|refresh_token|type=recovery|searchParams\.get\(["']token["']\)/.test(page), false);
  assert.equal(/useSearchParams|URLSearchParams/.test(page), false);

  const resetStart = forms.indexOf("export function ResetForm");
  assert.ok(resetStart >= 0);
  const resetFormSrc = forms.slice(resetStart);
  assert.equal(resetFormSrc.includes("searchParams"), false);
  assert.equal(/defaultValue=\{.*email/.test(resetFormSrc), false);
  assert.equal(resetFormSrc.includes('name="email"'), false);
  assert.equal(/useSearchParams|URLSearchParams|access_token/.test(resetFormSrc), false);
});

test("forgot-password and reset redirectTo never put email or token in the URL", async () => {
  const calls: ResetEmailCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: {
      auth: {
        async resetPasswordForEmail(email, options) {
          calls.push({ email, options });
          return { data: {}, error: null };
        },
      },
    },
  };

  await requestPasswordReset(idle, forgotForm(EXISTING_EMAIL));
  assert.equal(calls.length, 1);
  const redirectTo = calls[0]?.options?.redirectTo ?? "";
  const parsed = new URL(redirectTo);
  assert.equal(parsed.pathname, "/auth/callback");
  assert.equal(parsed.searchParams.get("next"), "/reset-password");
  assert.equal(parsed.searchParams.has("email"), false);
  assert.equal(parsed.searchParams.has("token"), false);
  assert.equal(redirectTo.includes(EXISTING_EMAIL), false);
  assert.equal(redirectTo.includes(encodeURIComponent(EXISTING_EMAIL)), false);
});

// --- 3. updatePassword rejects without recovery session (server-side) -------

test("updatePassword rejects with no valid recovery session and never calls updateUser or redirect", async () => {
  const updateCalls: UpdateUserCall[] = [];
  let signedOut = false;

  await enableStubs();
  featureGlob().__featureTest = {
    supabase: authSessionStub({
      user: null,
      updateCalls,
      onSignOut: () => {
        signedOut = true;
      },
    }),
  };

  const result = await updatePassword(idle, resetForm());
  assert.equal(result.status, "error");
  assert.equal(result.message, NO_SESSION_MESSAGE);
  assert.equal(updateCalls.length, 0);
  assert.equal(signedOut, false);
});

test("updatePassword rejects a signed-in password session and never calls updateUser", async () => {
  const updateCalls: UpdateUserCall[] = [];
  const now = Math.floor(Date.now() / 1000);

  await enableStubs();
  featureGlob().__featureTest = {
    supabase: authSessionStub({
      amr: [{ method: "password", timestamp: now }],
      updateCalls,
    }),
  };

  const result = await updatePassword(idle, resetForm());
  assert.equal(result.status, "error");
  assert.equal(result.message, NO_SESSION_MESSAGE);
  assert.equal(updateCalls.length, 0);
});

test("updatePassword rejects a plain otp amr", async () => {
  const updateCalls: UpdateUserCall[] = [];
  const now = Math.floor(Date.now() / 1000);

  await enableStubs();
  featureGlob().__featureTest = {
    supabase: authSessionStub({
      amr: [{ method: "otp", timestamp: now }],
      updateCalls,
    }),
  };

  const result = await updatePassword(idle, resetForm());
  assert.equal(result.status, "error");
  assert.equal(result.message, NO_SESSION_MESSAGE);
  assert.equal(updateCalls.length, 0);
});

test("updatePassword rejects a recovery amr older than 15 minutes", async () => {
  const updateCalls: UpdateUserCall[] = [];
  const stale = Math.floor(Date.now() / 1000) - RECOVERY_WINDOW_SECONDS - 60;

  await enableStubs();
  featureGlob().__featureTest = {
    supabase: authSessionStub({
      amr: [{ method: "recovery", timestamp: stale }],
      updateCalls,
    }),
  };

  const result = await updatePassword(idle, resetForm());
  assert.equal(result.status, "error");
  assert.equal(result.message, NO_SESSION_MESSAGE);
  assert.equal(updateCalls.length, 0);
});

test("updatePassword rejects a recovery token whose sub does not match the user", async () => {
  const updateCalls: UpdateUserCall[] = [];
  const now = Math.floor(Date.now() / 1000);

  await enableStubs();
  featureGlob().__featureTest = {
    supabase: authSessionStub({
      amr: [{ method: "recovery", timestamp: now }],
      sub: "other-user",
      updateCalls,
    }),
  };

  const result = await updatePassword(idle, resetForm());
  assert.equal(result.status, "error");
  assert.equal(result.message, NO_SESSION_MESSAGE);
  assert.equal(updateCalls.length, 0);
});

test("getValidatedAuthAccess with a null accessToken fails the recovery gate", async () => {
  const updateCalls: UpdateUserCall[] = [];
  const user = { id: USER_ID };

  await enableStubs();
  // getUser-only stub: getValidatedAuthAccess returns the user with accessToken null.
  featureGlob().__featureTest = {
    supabase: {
      auth: {
        async getUser() {
          return { data: { user }, error: null };
        },
        async updateUser(args: UpdateUserCall) {
          updateCalls.push(args);
          return { data: { user }, error: null };
        },
        async signOut() {
          return { error: null };
        },
      },
    },
  };

  const access = await getValidatedAuthAccess();
  assert.ok(access);
  assert.equal(access.user.id, USER_ID);
  assert.equal(access.accessToken, null);
  assert.equal(await getRecoverySession(), null);

  const result = await updatePassword(idle, resetForm());
  assert.equal(result.status, "error");
  assert.equal(result.message, NO_SESSION_MESSAGE);
  assert.equal(updateCalls.length, 0);

  const html = await renderResetPasswordPage();
  assertExpiredResetHtml(html, { signedIn: true });
});

// --- 4. reset schema: confirm match + same password rules as sign-up --------

test("resetPasswordSchema reuses signup password min/max and requires matching confirm", () => {
  for (const sample of SIGNUP_PASSWORD_CASES) {
    const signup = passwordSchema.safeParse(sample.password);
    const register = registerSchema.safeParse({
      fullName: "Buyer",
      email: "buyer@example.com",
      password: sample.password,
    });
    const reset = resetPasswordSchema.safeParse({
      password: sample.password,
      confirmPassword: sample.password,
    });

    assert.equal(signup.success, sample.ok, sample.password);
    assert.equal(register.success, sample.ok, sample.password);
    assert.equal(reset.success, sample.ok, sample.password);

    if (!sample.ok && "message" in sample && sample.message) {
      assert.equal(signup.success, false);
      if (!signup.success) {
        assert.equal(signup.error.issues[0]?.message, sample.message);
      }
      if (!reset.success) {
        assert.equal(reset.error.issues[0]?.message, sample.message);
      }
    }
  }

  const mismatch = resetPasswordSchema.safeParse({
    password: GOOD_PASSWORD,
    confirmPassword: "password99",
  });
  assert.equal(mismatch.success, false);
  if (!mismatch.success) {
    assert.equal(mismatch.error.issues[0]?.message, "The new passwords do not match.");
  }
});

test("updatePassword surfaces signup password rules and confirm mismatch before Auth", async () => {
  const updateCalls: UpdateUserCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: {
      auth: {
        async getUser() {
          return { data: { user: { id: "user-1" } }, error: null };
        },
        async updateUser(args) {
          updateCalls.push(args);
          return { data: {}, error: null };
        },
        async signOut() {
          return { error: null };
        },
      },
    },
  };

  const short = await updatePassword(
    idle,
    resetForm({ password: "short", confirmPassword: "short" }),
  );
  assert.equal(short.status, "error");
  assert.equal(short.message, "Use at least 8 characters.");

  const mismatch = await updatePassword(
    idle,
    resetForm({ password: GOOD_PASSWORD, confirmPassword: "password99" }),
  );
  assert.equal(mismatch.status, "error");
  assert.equal(mismatch.message, "The new passwords do not match.");

  const tooLong = "a".repeat(73);
  const long = await updatePassword(
    idle,
    resetForm({ password: tooLong, confirmPassword: tooLong }),
  );
  assert.equal(long.status, "error");
  assert.ok(long.message);

  assert.equal(updateCalls.length, 0);
});

// --- 5. success: signOut + /login?reset=1 + AuthFlash reset copy -------------

test("updatePassword with a fresh recovery amr updates password, signs out, and redirects to /login?reset=1", async () => {
  const updateCalls: UpdateUserCall[] = [];
  let signedOut = false;
  const now = Math.floor(Date.now() / 1000);

  await enableStubs();
  featureGlob().__featureTest = {
    supabase: authSessionStub({
      amr: [{ method: "recovery", timestamp: now }],
      updateCalls,
      onSignOut: () => {
        signedOut = true;
      },
    }),
  };

  const location = redirectPath(
    await catchRedirect(() => updatePassword(idle, resetForm())),
  );
  assert.equal(location, "/login?reset=1");
  assert.equal(updateCalls.length, 1);
  assert.equal(updateCalls[0]?.password, GOOD_PASSWORD);
  assert.equal(signedOut, true);
});

test("AuthFlash reset kind and login?reset=1 render the password-updated copy", () => {
  const flash = readRepo("components/auth/auth-flash.tsx");
  const login = readRepo("app/login/page.tsx");

  assert.match(flash, /export type AuthFlashKind =[\s\S]*["']reset["']/);
  assert.match(
    flash,
    /reset:\s*\{[\s\S]*?tone:\s*["']ok["'][\s\S]*?title:\s*["']Password updated["']/,
  );
  assert.match(
    flash,
    /reset:[\s\S]*?Your password was changed\. Sign in with your new password\./,
  );

  assert.match(login, /firstQueryValue\(params\.reset\) === ["']1["']/);
  assert.match(login, /resetDone\s*\?\s*["']reset["']/);
  assert.match(login, /\{flashKind\s*\?\s*<AuthFlash\s+kind=\{flashKind\}\s*\/>\s*:\s*null\}/);
  assert.match(
    login,
    /\{resetDone\s*\?\s*\([\s\S]*?<Notice\s+tone=["']ok["']>\s*Your password was changed\. Sign in with your new password\./,
  );
});

// --- 6. /reset-password with no session shows expired-link state ------------

test("reset-password without a session shows expired-link UI instead of ResetForm", async () => {
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: authSessionStub({ user: null }),
  };
  const html = await renderResetPasswordPage();
  assertExpiredResetHtml(html);
  assert.equal(html.includes("Back to sign in"), true);
  assert.equal(html.includes("Change password on your account"), false);
});

test("reset-password with a password session shows the expired state and account change-password pointer", async () => {
  const now = Math.floor(Date.now() / 1000);
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: authSessionStub({
      amr: [{ method: "password", timestamp: now }],
    }),
  };
  const html = await renderResetPasswordPage();
  assertExpiredResetHtml(html, { signedIn: true });
});

test("reset-password with a fresh recovery amr shows the new-password form", async () => {
  const now = Math.floor(Date.now() / 1000);
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: authSessionStub({
      amr: [{ method: "recovery", timestamp: now }],
    }),
  };
  const html = await renderResetPasswordPage();
  assert.equal(html.includes("Use at least 8 characters"), true);
  assert.equal(html.includes("data-reset-form"), true);
  assert.equal(html.includes("That reset link has expired or is invalid"), false);
  assert.equal(html.includes("Send a new link"), false);
});

// --- 7. callback maps error / error_description via allowlist ---------------

test("mapAuthCallbackError maps provider codes to link|denied and never returns raw text", () => {
  assert.equal(mapAuthCallbackError(null, null), null);
  assert.equal(mapAuthCallbackError("", ""), null);
  assert.equal(mapAuthCallbackError("access_denied", "User cancelled"), "denied");
  assert.equal(mapAuthCallbackError("otp_expired", "anything"), "link");
  assert.equal(mapAuthCallbackError("expired_token", null), "link");
  assert.equal(mapAuthCallbackError("flow_state_expired", null), "link");
  assert.equal(mapAuthCallbackError("server_error", "something expired"), "link");
  assert.equal(mapAuthCallbackError("weird", "otp_expired in description"), "link");

  const evil = '<script>alert(1)</script>';
  const long = "x".repeat(4000);
  for (const [error, description] of [
    [evil, evil],
    ["server_error", evil],
    ["server_error", long],
    [long, long],
  ] as const) {
    const token = mapAuthCallbackError(error, description);
    assert.ok(token === "link" || token === "denied");
    assert.equal(token.includes("<"), false);
    assert.equal(token.includes("script"), false);
    assert.equal(String(token).length <= 6, true);
  }
});

test("auth callback redirects provider errors to fixed /login?error= tokens without echoing provider text", async () => {
  const calls: { code: string }[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: {
      auth: {
        async exchangeCodeForSession(code) {
          calls.push({ code });
          return { data: { session: {} }, error: null };
        },
      },
    },
  };

  const cases: Array<{
    qs: string;
    expected: AuthCallbackErrorToken;
    poison: string[];
  }> = [
    {
      qs: `error=access_denied&error_description=${encodeURIComponent("User denied access")}`,
      expected: "denied",
      poison: ["User denied access", "access_denied"],
    },
    {
      qs: `error=otp_expired&error_description=${encodeURIComponent("Email link is invalid or has expired")}`,
      expected: "link",
      poison: ["Email link is invalid or has expired", "otp_expired"],
    },
    {
      qs: `error=${encodeURIComponent("<script>alert(1)</script>")}&error_description=${encodeURIComponent("<img onerror=1>")}`,
      expected: "link",
      poison: ["<script>", "onerror", "alert(1)"],
    },
    {
      qs: `error=server_error&error_description=${encodeURIComponent("x".repeat(500))}`,
      expected: "link",
      poison: ["xxxx"],
    },
  ];

  for (const sample of cases) {
    const response = await authCallbackGet(
      new Request(`${CANONICAL}/auth/callback?${sample.qs}&next=/reset-password`),
    );
    assert.equal(response.status, 307, sample.qs);
    const location = redirectLocation(response);
    assert.equal(location, `${CANONICAL}/login?error=${sample.expected}`, sample.qs);
    for (const poison of sample.poison) {
      assert.equal(location.includes(poison), false, `${sample.qs} leaked ${poison}`);
    }
    assert.equal(location.includes("error_description"), false, sample.qs);
    assert.equal(location.includes("next="), false, sample.qs);
  }

  // Provider error short-circuits before code exchange.
  assert.equal(calls.length, 0);
});

test("login maps error=link and error=denied to fixed flash/notice copy only", () => {
  const login = readRepo("app/login/page.tsx");
  const flash = readRepo("components/auth/auth-flash.tsx");

  assert.match(login, /errorToken === ["']link["']/);
  assert.match(login, /errorToken === ["']denied["']/);
  assert.match(login, /linkError\s*\?\s*["']link-error["']/);
  assert.match(login, /denied\s*\?\s*["']denied["']/);

  assert.match(
    flash,
    /["']link-error["']:\s*\{[\s\S]*?Request a new confirmation or reset link/,
  );
  assert.match(
    flash,
    /denied:\s*\{[\s\S]*?Access was denied or cancelled/,
  );
  assert.match(
    login,
    /That confirmation or reset link has expired or is invalid/,
  );
  assert.match(login, /Access was denied or cancelled/);

  // Login never renders raw provider error_description.
  assert.equal(login.includes("error_description"), false);
  assert.equal(login.includes("params.error_description"), false);
});

// --- 8. next through sanitizeNextPath ----------------------------------------

test("sanitizeNextPath keeps same-origin relative paths and rejects open redirects", () => {
  assert.equal(sanitizeNextPath("/reset-password"), "/reset-password");
  assert.equal(sanitizeNextPath("/account/orders?tab=1"), "/account/orders?tab=1");
  assert.equal(sanitizeNextPath("/checkout"), "/checkout");

  for (const unsafe of [
    "//evil.com",
    "https://evil.com",
    "/\\evil.com",
    "javascript:alert(1)",
    "/javascript:alert(1)",
    "///evil.com",
    "http://evil.com",
  ]) {
    assert.equal(sanitizeNextPath(unsafe, "/account"), "/account", unsafe);
    assert.equal(sanitizeNextPath(unsafe, "/reset-password"), "/reset-password", unsafe);
  }
});

test("auth callback rejects unsafe next after a valid code exchange", async () => {
  const calls: { code: string }[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: {
      auth: {
        async exchangeCodeForSession(code) {
          calls.push({ code });
          return { data: { session: {} }, error: null };
        },
      },
    },
  };

  for (const unsafe of ["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)"]) {
    const response = await authCallbackGet(
      new Request(
        `${CANONICAL}/auth/callback?code=ok-code&next=${encodeURIComponent(unsafe)}`,
      ),
    );
    assert.equal(response.status, 307, unsafe);
    const location = redirectLocation(response);
    assert.equal(location, `${CANONICAL}/account`, unsafe);
    assert.equal(location.includes("evil"), false, unsafe);
    assert.equal(location.includes("javascript"), false, unsafe);
  }
  assert.equal(calls.length, 4);
});

// --- 9. old mail-catcher / Supabase customer copy is gone -------------------

test("forgot/reset/login/auth flash and actions have no mail-catcher or Supabase customer copy", () => {
  const paths = [
    "app/forgot-password/page.tsx",
    "app/reset-password/page.tsx",
    "app/login/page.tsx",
    "app/auth/actions.ts",
    "components/auth/forms.tsx",
    "components/auth/auth-flash.tsx",
    "components/auth/auth-panel.tsx",
  ];
  for (const rel of paths) {
    assertNoVendorCopy(readRepo(rel), rel);
  }

  const forgot = readRepo("app/forgot-password/page.tsx");
  assert.match(
    forgot,
    /We'll email you a link to choose a new password/,
  );
  assert.match(readRepo("app/auth/actions.ts"), new RegExp(RESET_SUCCESS.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});
