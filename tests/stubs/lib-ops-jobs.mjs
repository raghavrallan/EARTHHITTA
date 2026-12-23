export async function enqueueShipment(orderId) {
  const calls = globalThis.__featureTest?.calls;
  if (calls) {
    calls.push(`enqueueShipment:${orderId}`);
  }
  if (globalThis.__featureTest?.enqueueShipmentError) {
    throw new Error(String(globalThis.__featureTest.enqueueShipmentError));
  }
}
