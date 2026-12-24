import { createHmac, timingSafeEqual } from "node:crypto";

const ordersUrl = "https://api.razorpay.com/v1/orders";

export function razorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

export function verifyRazorpayPayment(orderId: string, paymentId: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || !orderId || !paymentId || !signature) {
    return false;
  }
  const expected = createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
  const left = Buffer.from(expected);
  const right = Buffer.from(signature);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function verifyRazorpayWebhook(rawBody: string, signature: string | null): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) {
    return false;
  }
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const left = Buffer.from(expected);
  const right = Buffer.from(signature);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Create a Razorpay order for `amountPaise`.
 * Callers must pass the SQL `orders.total_cents` from `place_order` (post-discount).
 * Never trust a client-supplied discount or total.
 */
export async function createRazorpayOrder(amountPaise: number, receipt: string): Promise<string> {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new Error("Razorpay keys are not set.");
  }
  if (!Number.isInteger(amountPaise) || amountPaise < 100) {
    throw new Error("Razorpay needs an amount of at least 100 paise.");
  }

  const response = await fetch(ordersUrl, {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt }),
  });
  const body = (await response.json()) as { id?: string; error?: { description?: string } };
  if (!response.ok || !body.id) {
    throw new Error(body.error?.description ?? `Razorpay order was not created (${response.status}).`);
  }
  return body.id;
}
