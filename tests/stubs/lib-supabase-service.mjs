export function createServiceClient() {
  // Match production fail-closed when the env name is unset, even if a test
  // imported the webhook while this stub was mapped.
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY.");
  }
  const client = globalThis.__featureTest?.serviceClient;
  if (!client) {
    throw new Error("feature stub: service client not set");
  }
  return client;
}
