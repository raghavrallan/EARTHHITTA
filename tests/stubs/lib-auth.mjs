/**
 * Feature-test stub for @/lib/auth.
 * Mirrors the exports pages/actions import after the v2.0.3 request-dedupe work
 * and the recovery-AMR getValidatedAuthAccess helper.
 * getAuthUser falls through to the supabase stub when no profile is set.
 * getSessionUserId mirrors the cookie-local id used to narrow *FromSession reads.
 */

export async function getValidatedAuthAccess() {
  const client = globalThis.__featureTest?.supabase;
  if (!client?.auth?.getSession) {
    return null;
  }
  const {
    data: { session },
  } = await client.auth.getSession();
  const accessToken = session?.access_token;
  if (!accessToken) {
    return null;
  }
  if (!client.auth.getUser) {
    return null;
  }
  const {
    data: { user },
    error,
  } = await client.auth.getUser(accessToken);
  if (error || !user) {
    return null;
  }
  return { user, accessToken };
}

export async function getAuthUser() {
  const profile = globalThis.__featureTest?.profile;
  if (profile) {
    return {
      id: profile.id,
      email: profile.email ?? `${profile.id}@example.com`,
    };
  }
  const access = await getValidatedAuthAccess();
  if (access?.user) {
    return access.user;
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
