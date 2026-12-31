"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { authCallbackUrl } from "@/lib/auth-redirect";
import { safeNext } from "@/lib/navigation";
import { createClient } from "@/lib/supabase/server";
import { loginSchema, passwordSchema, registerSchema } from "@/lib/validation";
import type { SubscribeState } from "@/lib/types";

async function requestOrigin(): Promise<string> {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host") ?? "localhost:3000";
  const proto = headerStore.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

/** True when Auth refused signup because the email is already registered. */
function isExistingEmailSignupError(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? "";
  if (code === "user_already_exists" || code === "email_exists") {
    return true;
  }
  const message = (error.message ?? "").toLowerCase();
  return (
    message.includes("user already registered") ||
    message.includes("already been registered") ||
    message.includes("email address is already") ||
    message.includes("user_already_exists") ||
    message.includes("email_exists")
  );
}

/** Same redirect as confirmation-required signup success (no distinguishable signal). */
function redirectAfterSignupRegistered(nextPath: string): never {
  const params = new URLSearchParams({ registered: "1" });
  if (nextPath !== "/account") {
    params.set("next", nextPath);
  }
  redirect(`/login?${params.toString()}`);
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
  if (error) {
    // Existing email must look identical to confirmation-required success (no enumeration).
    if (isExistingEmailSignupError(error)) {
      redirectAfterSignupRegistered(nextPath);
    }
    return { status: "error", message: "An account could not be created with that email." };
  }
  if (!data.session) {
    redirectAfterSignupRegistered(nextPath);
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

  const supabase = await createClient();
  const origin = await requestOrigin();
  await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: authCallbackUrl("/reset-password", { requestOrigin: origin }),
  });

  return {
    status: "success",
    message: "If that account exists, a reset link is in the mail. In local development, open the mail catcher.",
  };
}

export async function updatePassword(
  _state: SubscribeState,
  formData: FormData,
): Promise<SubscribeState> {
  const parsed = passwordSchema.safeParse(formData.get("password"));
  if (!parsed.success) {
    return { status: "error", message: "Use at least 8 characters." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "error", message: "Open the reset link again, then choose a password." };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) {
    return { status: "error", message: "The password could not be changed." };
  }

  redirect("/account");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
