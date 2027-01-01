import { cache } from "react";
import { redirect } from "next/navigation";
import { getValidatedAuthAccess } from "@/lib/auth-access";
import { adminEntry, loginPath, profileEntry } from "@/lib/navigation";
import { createClient } from "@/lib/supabase/server";
import type { User } from "@supabase/supabase-js";

export type { ValidatedAuthAccess } from "@/lib/auth-access";
export { getValidatedAuthAccess } from "@/lib/auth-access";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: "customer" | "admin";
}

/**
 * Per-request session user. React `cache()` dedupes so getProfile / getCart /
 * getCartCount share one auth.getUser() network call within a single render
 * (via `getValidatedAuthAccess`). Proxy still calls getUser separately for
 * cookie refresh — never pass the user id (or any auth claims) from proxy to
 * the page via request headers.
 */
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
