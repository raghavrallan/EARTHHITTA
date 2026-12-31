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

/**
 * Per-request session user. React `cache()` dedupes so getProfile / getCart /
 * getCartCount share one auth.getUser() network call within a single render.
 * Proxy still calls getUser separately for cookie refresh — never pass the user
 * id (or any auth claims) from proxy to the page via request headers.
 */
export const getAuthUser = cache(async (): Promise<User | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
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
 * Own profile row via the cookie session + RLS. Does not call auth.getUser().
 * Use under an already-authenticated tree (proxy session gate and/or
 * SessionChrome) so page/layout segments do not pay a second getUser outside
 * the chrome React cache() scope under Cache Components.
 */
export async function getOwnProfileFromSession(): Promise<Profile | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role")
    .limit(1)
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
