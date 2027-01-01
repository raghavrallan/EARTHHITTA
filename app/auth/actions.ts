"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { authCallbackUrl } from "@/lib/auth-redirect";
import { safeNext } from "@/lib/navigation";
import { createClient } from "@/lib/supabase/server";
import { getRecoverySession } from "@/lib/auth-recovery-session";
import { loginSchema, registerSchema, resetPasswordSchema } from "@/lib/validation";
import type { SubscribeState } from "@/lib/types";

/** Same success copy for every forgot-password attempt (anti-enumeration). */
const RESET_REQUEST_SUCCESS =
  "If that account exists, we'll email you a link to choose a new password.";

async function requestOrigin(): Promise<string> {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host") ?? "localhost:3000";
  const proto = headerStore.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

/** Exact Auth error messages (no substring match) when GoTrue omits error.code. */
const EXISTING_EMAIL_AUTH_MESSAGES = new Set(["user already registered"]);

/** True when Auth refused signup because the email is already registered. */
function isExistingEmailSignupError(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? "";
  if (code === "user_already_exists" || code === "email_exists") {
    return true;
  }
  // Exact documented GoTrue text only — never substring match.
  return EXISTING_EMAIL_AUTH_MESSAGES.has((error.message ?? "").trim().toLowerCase());
}

export async function signIn(
  _state: SubscribeState,
  formData: FormData,
): Promise<SubscribeState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { status: "error", message: "Enter the email and password for your account." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    const message =
      error.code === "email_not_confirmed"
        ? "Confirm the email on this account, then sign in."
        : "Those sign-in details were not recognized.";
    return { status: "error", message };
  }

  redirect(safeNext(formData.get("next")));
}

export async function signUp(
  _state: SubscribeState,
  formData: FormData,
): Promise<SubscribeState> {
  const parsed = registerSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Check the account details.",
    };
  }

  const nextPath = safeNext(formData.get("next"));
  const origin = await requestOrigin();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: authCallbackUrl(nextPath, { requestOrigin: origin }),
    },
  });

  // Same path as confirmation-required success (no distinguishable signal for existing email).
  const redirectRegistered = (): never => {
    const params = new URLSearchParams({ registered: "1" });
    if (nextPath !== "/account") {
      params.set("next", nextPath);
    }
    redirect(`/login?${params.toString()}`);
  };

  if (error) {
    if (isExistingEmailSignupError(error)) {
      redirectRegistered();
    }
    return { status: "error", message: "An account could not be created with that email." };
  }
  if (!data.session) {
    redirectRegistered();
  }

  redirect(nextPath);
}

export async function requestPasswordReset(
  _state: SubscribeState,
  formData: FormData,
): Promise<SubscribeState> {
  const parsed = loginSchema.shape.email.safeParse(formData.get("email"));
  if (!parsed.success) {
    return { status: "error", message: "Enter a valid email address." };
  }

  // Always take the same Auth path and return the same success shape whether or
  // not the address has an account. Never log the email or branch on existence.
  const supabase = await createClient();
  const origin = await requestOrigin();
  await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: authCallbackUrl("/reset-password", { requestOrigin: origin }),
  });

  return {
    status: "success",
    message: RESET_REQUEST_SUCCESS,
  };
}

export async function updatePassword(
  _state: SubscribeState,
  formData: FormData,
): Promise<SubscribeState> {
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
    return {
      status: "error",
      message: issue?.message ?? "Check the new password.",
      field,
    };
  }

  const supabase = await createClient();
  // Recovery AMR gate (not merely "signed in"). Stolen/password sessions cannot reset.
  const recovery = await getRecoverySession();
  if (!recovery) {
    return {
      status: "error",
      message: "That reset link has expired or is invalid. Request a new link, then try again.",
    };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { status: "error", message: "The password could not be changed." };
  }

  // End the recovery session so /login?reset=1 can show the success flash.
  await supabase.auth.signOut();
  redirect("/login?reset=1");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
