export function createPublicClient() {
  const client = globalThis.__featureTest?.supabase;
  if (!client) {
    throw new Error("feature stub: supabase client not set");
  }
  return client;
}
