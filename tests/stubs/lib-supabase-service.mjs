export function createServiceClient() {
  const client = globalThis.__featureTest?.serviceClient;
  if (!client) {
    throw new Error("feature stub: service client not set");
  }
  return client;
}
