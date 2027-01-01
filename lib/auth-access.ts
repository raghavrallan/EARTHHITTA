import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { User } from "@supabase/supabase-js";

export type ValidatedAuthAccess = {
  user: User;
  /**
   * Exact access token string passed to `getUser(jwt)`, when available.
   * Never log it. Null only in limited test stubs that expose getUser alone.
   */
  accessToken: string | null;
};

/**
 * Cookie access token + Auth-validated user for this request.
 *
 * Production path: read the session cookie locally (`getSession` — no
 * `/auth/v1/user`), then call `getUser(accessToken)` so the JWT Auth validates
 * is the same string callers may decode for claims such as `amr`.
 *
 * `getClaims()` stays off: hosted Auth has no asymmetric JWT signing keys, so
 * claims verification would fall back to a network call anyway.
 *
 * React `cache()` dedupes so getAuthUser / getProfile / getCart /
 * getRecoverySession share one auth.getUser() network call within a render.
 * Proxy still calls getUser separately for cookie refresh — never pass the user
 * id (or any auth claims) from proxy to the page via request headers.
 */
export const getValidatedAuthAccess = cache(async (): Promise<ValidatedAuthAccess | null> => {
  const supabase = await createClient();

  if (typeof supabase.auth.getSession === "function") {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const accessToken = session?.access_token;
    if (!accessToken) {
      return null;
    }

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser(accessToken);
    if (error || !user) {
      return null;
    }

    return { user, accessToken };
  }

  // Probe-only fallback: real `@supabase/ssr` clients always expose
  // `getSession`, so this branch is unreachable in production. Stubs that
  // omit it get a user with `accessToken: null`; `getRecoverySession` then
  // fails closed (requires a non-null token for amr).
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) {
    return null;
  }
  return { user, accessToken: null };
});
