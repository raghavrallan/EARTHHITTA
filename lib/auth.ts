import { cache } from "react";
import { redirect } from "next/navigation";
import { adminEntry, loginPath, profileEntry } from "@/lib/navigation";
import { createClient } from "@/lib/supabase/server";
import type { User } from "@supabase/supabase-js";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: "customer" | "admin";
}

export type ValidatedAuthAccess = {
  user: User;
  /** Exact access token string passed to `getUser(jwt)`. Never log it. */
  accessToken: string;
};

/**
 * Cookie access token + Auth-validated user for this request.
 * Reads the session cookie locally (`getSession` — no `/auth/v1/user`), then
 * calls `getUser(accessToken)` so the JWT Auth validates is the same string
 * callers may decode for claims such as `amr`.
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
});

/** Per-request session user (see `getValidatedAuthAccess`). */
export const getAuthUser = cache(async (): Promise<User | null> => {
  const access = await getValidatedAuthAccess();
  return access?.user ?? null;
});

/**
 * Cookie-session user id used only to narrow own-data queries. Not an authz
 * check: RLS and PostgREST JWT validation stay the gate. Guards and chrome
 * still call getUser() via getAuthUser. getSession() reads the cookie locally
 * and does not call /auth/v1/user, so Cache Components page segments that
 * cannot share getAuthUser's React cache() do not pay a second getUser.
 */
export const getSessionUserId = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user?.id ?? null;
});

export const getProfile = cache(async (): Promise<Profile | null> => {
  const user = await getAuthUser();
  if (!user) {
    return null;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role")
    .eq("id", user.id)
    .single();

  if (error || !data) {
    return null;
  }

  return data as Profile;
});

/**
 * Own profile row via the cookie session + RLS, narrowed to the session user
 * id. Does not call auth.getUser(). Returns null when there is no session id
 * (no unfiltered query — admin RLS would otherwise return every profile).
 */
export async function getOwnProfileFromSession(): Promise<Profile | null> {
  const userId = await getSessionUserId();
  if (!userId) {
    return null;
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role")
    .eq("id", userId)
    .maybeSingle();
  if (error || !data) {
    return null;
  }
  return data as Profile;
}

export async function requireProfile(nextPath: string): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) {
    redirect(profileEntry(profile, nextPath) ?? loginPath(nextPath));
  }
  return profile;
}

export async function requireAdmin(): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) {
    redirect(adminEntry(profile) ?? "/login?next=/admin");
  }
  if (profile.role !== "admin") {
    redirect(adminEntry(profile) ?? "/account");
  }
  return profile;
}
