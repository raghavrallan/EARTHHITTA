/**
 * Feature-test stub for @/lib/auth-access.
 * Mirrors getValidatedAuthAccess: cookie getSession + getUser(accessToken).
 * A getUser-only stub (no getSession) returns the user with accessToken null,
 * matching the production-unreachable probe fallback. getRecoverySession
 * then fails closed because it requires a non-null token for amr.
 */

export async function getValidatedAuthAccess() {
  const client = globalThis.__featureTest?.supabase;
  if (!client?.auth) {
    return null;
  }

  if (typeof client.auth.getSession === "function") {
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

  if (!client.auth.getUser) {
    return null;
  }
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user) {
    return null;
  }
  return { user, accessToken: null };
}
