import { createClient } from "@supabase/supabase-js";
import { supabaseAnonKey, supabaseUrl } from "@/lib/env";

/**
 * Anon / publishable Supabase client for public catalog reads.
 *
 * No cookies, no session. Safe to call from `"use cache"` scopes.
 * Do not use the cookie `createClient()` from `lib/supabase/server` inside
 * cached functions — RLS `or is_admin()` would otherwise let an admin
 * request fill the shared cache with unpublished rows.
 *
 * Fetch is left at the platform default so `"use cache"` can retain results.
 * Session/commerce clients keep their own no-store / dynamic behavior.
 */
export function createPublicClient() {
  return createClient(supabaseUrl(), supabaseAnonKey(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
