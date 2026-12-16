export async function checkoutChargesCard() {
  return globalThis.__featureTest?.chargesCard !== false;
}
