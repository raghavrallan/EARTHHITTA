/**
 * Feature-test stub for @/lib/auth.
 * Mirrors the exports pages/actions import after the v2.0.3 request-dedupe work.
 * getAuthUser falls through to the supabase stub's auth.getUser when no profile
 * is set, so commerce getCart / getCartCount keep working under stubs.
 * getSessionUserId mirrors the cookie-local id used to narrow *FromSession reads.
 */

export async function getAuthUser() {
  const profile = globalThis.__featureTest?.profile;
  if (profile) {
    return {
      id: profile.id,
      email: profile.email ?? `${profile.id}@example.com`,
    };
  }
  const client = globalThis.__featureTest?.supabase;
  if (client?.auth?.getUser) {
    const { data } = await client.auth.getUser();
    return data?.user ?? null;
  }
  return null;
}

/** Local cookie session id (no /auth/v1/user). Prefer getSession, else profile/getUser. */
export async function getSessionUserId() {
  const client = globalThis.__featureTest?.supabase;
  if (client?.auth?.getSession) {
    const { data } = await client.auth.getSession();
    return data?.session?.user?.id ?? null;
  }
  const profile = globalThis.__featureTest?.profile;
  if (profile?.id) {
    return profile.id;
  }
  if (client?.auth?.getUser) {
    const { data } = await client.auth.getUser();
    return data?.user?.id ?? null;
  }
  return null;
}

export async function getProfile() {
  const profile = globalThis.__featureTest?.profile;
  if (profile) {
    return profile;
  }
  return null;
}

export async function getOwnProfileFromSession() {
  const profile = globalThis.__featureTest?.profile;
  if (profile) {
    return profile;
  }
  return null;
}

export async function requireProfile() {
  const profile = globalThis.__featureTest?.profile;
  if (!profile) {
    throw new Error("feature stub: profile not set");
  }
  return profile;
}

export async function requireAdmin() {
  const profile = globalThis.__featureTest?.profile;
  if (!profile) {
    throw new Error("feature stub: admin profile not set");
  }
  if (profile.role !== "admin") {
    throw new Error("feature stub: not admin");
  }
  return profile;
}
