// feature: auth-signup-no-enumeration
import assert from "node:assert/strict";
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

const EMAIL = "shopper@example.com";
const FULL_NAME = "Test Shopper";
const PASSWORD = "password12";
const GENERIC_SIGNUP_ERROR = "An account could not be created with that email.";
/** Exact documented Auth text the action matches when older GoTrue omits code. */
const USER_ALREADY_REGISTERED = "User already registered";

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

type SignUpOutcome =
  | { kind: "redirect"; location: string; digest: string }
  | { kind: "state"; state: { status: string; message: string } };

async function signUpOutcome(run: () => Promise<{ status: string; message: string }>): Promise<SignUpOutcome> {
  try {
    const state = await run();
    return { kind: "state", state };
  } catch (error) {
    assert.ok(error instanceof Error);
    const digest = String((error as { digest?: string }).digest ?? error.message);
    assert.match(digest, /NEXT_REDIRECT/);
    const parts = digest.split(";");
    const path = parts[2];
    assert.ok(path, `expected redirect path in digest: ${digest}`);
    return { kind: "redirect", location: path, digest };
  }
}

async function catchRedirect(run: () => Promise<unknown>): Promise<string> {
  const outcome = await signUpOutcome(async () => {
    const result = await run();
    if (result && typeof result === "object" && "status" in result) {
      assert.fail("expected redirect");
    }
    return { status: "idle", message: "" };
  });
  assert.equal(outcome.kind, "redirect");
  return outcome.kind === "redirect" ? outcome.location : "";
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

function assertNoPiiInLocation(location: string) {
  assert.equal(location.includes(EMAIL), false, location);
  assert.equal(location.includes(encodeURIComponent(EMAIL)), false, location);
  assert.equal(location.includes(FULL_NAME), false, location);
  assert.equal(location.toLowerCase().includes("shopper"), false, location);
  const url = new URL(location, "http://localhost");
  assert.equal(url.searchParams.has("email"), false, location);
  assert.equal(url.searchParams.has("fullName"), false, location);
  assert.equal(url.searchParams.has("name"), false, location);
}

function assertNeutralRegisteredRedirect(outcome: SignUpOutcome, expectedLocation: string) {
  assert.equal(outcome.kind, "redirect");
  if (outcome.kind !== "redirect") {
    return;
  }
  assert.equal(outcome.location, expectedLocation);
  assertNoPiiInLocation(outcome.location);
  assert.equal(outcome.location.toLowerCase().includes("already"), false);
  assert.equal(outcome.location.toLowerCase().includes("exists"), false);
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

test("signUp user_already_exists takes the same registered redirect as a new signup and returns no error", async () => {
  const calls: SignUpCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: signUpStub({
      calls,
      error: { message: "exists", code: "user_already_exists" },
    }),
  };

  const outcome = await signUpOutcome(() => signUp(idle, registerForm({ next: "/account" })));
  assertNeutralRegisteredRedirect(outcome, "/login?registered=1");
  assert.equal(calls.length, 1);
});

test("signUp email_exists takes the same registered redirect as a new signup and returns no error", async () => {
  const calls: SignUpCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: signUpStub({
      calls,
      error: { message: "exists", code: "email_exists" },
    }),
  };

  const outcome = await signUpOutcome(() => signUp(idle, registerForm({ next: "/account" })));
  assertNeutralRegisteredRedirect(outcome, "/login?registered=1");
  assert.equal(calls.length, 1);
});

test("signUp exact User already registered message fallback takes the neutral registered path", async () => {
  const calls: SignUpCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: signUpStub({
      calls,
      error: { message: USER_ALREADY_REGISTERED },
    }),
  };

  const outcome = await signUpOutcome(() => signUp(idle, registerForm({ next: "/account" })));
  assertNeutralRegisteredRedirect(outcome, "/login?registered=1");
  assert.equal(calls.length, 1);
});

test("signUp unrelated Auth errors still return the generic signup error", async () => {
  const calls: SignUpCall[] = [];
  await enableStubs();

  for (const error of [
    { message: "Password should be at least 6 characters.", code: "weak_password" },
    { message: "rate limited", code: "over_request_rate_limit" },
  ]) {
    featureGlob().__featureTest = { supabase: signUpStub({ calls, error }) };
    const outcome = await signUpOutcome(() => signUp(idle, registerForm()));
    assert.equal(outcome.kind, "state", error.code);
    if (outcome.kind === "state") {
      assert.equal(outcome.state.status, "error");
      assert.equal(outcome.state.message, GENERIC_SIGNUP_ERROR);
      assert.equal(outcome.state.message.includes("already uses that email"), false);
    }
  }
  assert.equal(calls.length, 2);
});

test("signUp existing-email neutral result matches brand-new confirmation-required success", async () => {
  await enableStubs();

  const newCalls: SignUpCall[] = [];
  featureGlob().__featureTest = { supabase: signUpStub({ calls: newCalls }) };
  const newOutcome = await signUpOutcome(() => signUp(idle, registerForm({ next: "/account" })));

  const existingCalls: SignUpCall[] = [];
  featureGlob().__featureTest = {
    supabase: signUpStub({
      calls: existingCalls,
      error: { message: "exists", code: "user_already_exists" },
    }),
  };
  const existingOutcome = await signUpOutcome(() => signUp(idle, registerForm({ next: "/account" })));

  assert.equal(newOutcome.kind, "redirect");
  assert.equal(existingOutcome.kind, "redirect");
  if (newOutcome.kind === "redirect" && existingOutcome.kind === "redirect") {
    assert.equal(newOutcome.location, "/login?registered=1");
    assert.equal(existingOutcome.location, newOutcome.location);
    assert.equal(existingOutcome.digest, newOutcome.digest);
    assertNoPiiInLocation(newOutcome.location);
    assertNoPiiInLocation(existingOutcome.location);
  }
  assert.equal(newCalls.length, 1);
  assert.equal(existingCalls.length, 1);
});

test("signUp existing-email neutral path keeps a safe non-default next", async () => {
  const calls: SignUpCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: signUpStub({
      calls,
      error: { message: USER_ALREADY_REGISTERED, code: "email_exists" },
    }),
  };

  const location = await catchRedirect(() => signUp(idle, registerForm({ next: "/checkout" })));
  const url = new URL(location, "http://localhost");
  assert.equal(url.pathname, "/login");
  assert.equal(url.searchParams.get("registered"), "1");
  assert.equal(url.searchParams.get("next"), "/checkout");
  assertNoPiiInLocation(location);
  assert.equal(calls.length, 1);
});

test("signUp existing-email neutral path drops unsafe or external next values", async () => {
  const calls: SignUpCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: signUpStub({
      calls,
      error: { message: "exists", code: "user_already_exists" },
    }),
  };

  for (const unsafe of ["https://evil.com", "//evil.com", "javascript:"]) {
    const location = await catchRedirect(() => signUp(idle, registerForm({ next: unsafe })));
    assert.equal(location, "/login?registered=1", unsafe);
    assert.equal(location.includes("evil"), false, unsafe);
    assert.equal(location.includes("javascript"), false, unsafe);
    assertNoPiiInLocation(location);
  }
  assert.equal(calls.length, 3);
});

test("signUp validation errors stay unchanged on the no-enumeration path", async () => {
  const calls: SignUpCall[] = [];
  await enableStubs();
  featureGlob().__featureTest = {
    supabase: signUpStub({
      calls,
      error: { message: "exists", code: "user_already_exists" },
    }),
  };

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
