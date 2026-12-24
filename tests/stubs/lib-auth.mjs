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
    const error = new Error("NEXT_REDIRECT;/account");
    error.digest = "NEXT_REDIRECT;/account";
    throw error;
  }
  return profile;
}
