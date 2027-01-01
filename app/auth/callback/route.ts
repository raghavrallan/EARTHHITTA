import { NextResponse } from "next/server";
import { mapAuthCallbackError } from "@/lib/auth-callback-errors";
import { authRedirectOrigin } from "@/lib/auth-redirect";
import { safeNext } from "@/lib/navigation";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"), "/account");
  const origin = authRedirectOrigin({ requestOrigin: url.origin });

  // Provider errors: map to a fixed allowlisted query token. Never put raw
  // error / error_description / email / tokens into the redirect URL or logs.
  const providerError = mapAuthCallbackError(
    url.searchParams.get("error"),
    url.searchParams.get("error_description"),
  );
  if (providerError) {
    return NextResponse.redirect(new URL(`/login?error=${providerError}`, origin));
  }

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=link", origin));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL("/login?error=link", origin));
  }

  return NextResponse.redirect(new URL(next, origin));
}
