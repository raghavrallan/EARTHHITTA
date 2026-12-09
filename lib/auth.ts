import { redirect } from "next/navigation";
import { adminEntry, loginPath, profileEntry } from "@/lib/navigation";
import { createClient } from "@/lib/supabase/server";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: "customer" | "admin";
}

export async function getProfile(): Promise<Profile | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role")
    .eq("id", user.id)
    .single();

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
