"use server";

import { redirect } from "next/navigation";
import {
  authorizationIdSchema,
  buildOAuthConsentPath,
  buildOAuthLoginRedirect,
  isValidOAuthRedirectUrl,
} from "@/lib/oauth";
import { createClient } from "@/lib/supabase/server";
import type { SubscribeState } from "@/lib/types";

const GENERIC_CONSENT_ERROR =
  "This authorization request could not be completed. Return to the app and try again.";

function consentErrorRedirect(authorizationId: string): never {
  redirect(`${buildOAuthConsentPath(authorizationId)}&error=consent`);
}

async function requireOAuthSession(authorizationId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(buildOAuthLoginRedirect(authorizationId));
  }
  return supabase;
}

export async function approveOAuthConsent(
  _state: SubscribeState,
  formData: FormData,
): Promise<SubscribeState> {
  const parsed = authorizationIdSchema.safeParse(formData.get("authorization_id"));
  if (!parsed.success) {
    return { status: "error", message: GENERIC_CONSENT_ERROR };
  }
  const authorizationId = parsed.data;
  const supabase = await requireOAuthSession(authorizationId);

  const { data, error } = await supabase.auth.oauth.approveAuthorization(authorizationId, {
    skipBrowserRedirect: true,
  });
  const redirectUrl = data?.redirect_url;
  if (error || !redirectUrl || !isValidOAuthRedirectUrl(redirectUrl)) {
    consentErrorRedirect(authorizationId);
  }

  redirect(redirectUrl);
}

export async function denyOAuthConsent(
  _state: SubscribeState,
  formData: FormData,
): Promise<SubscribeState> {
  const parsed = authorizationIdSchema.safeParse(formData.get("authorization_id"));
  if (!parsed.success) {
    return { status: "error", message: GENERIC_CONSENT_ERROR };
  }
  const authorizationId = parsed.data;
  const supabase = await requireOAuthSession(authorizationId);

  const { data, error } = await supabase.auth.oauth.denyAuthorization(authorizationId, {
    skipBrowserRedirect: true,
  });
  const redirectUrl = data?.redirect_url;
  if (error || !redirectUrl || !isValidOAuthRedirectUrl(redirectUrl)) {
    consentErrorRedirect(authorizationId);
  }

  redirect(redirectUrl);
}
