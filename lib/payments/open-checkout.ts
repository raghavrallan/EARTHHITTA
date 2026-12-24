/**
 * Browser Razorpay Checkout opener shared by checkout and pay-again.
 * Secret stays server-side; only the key id is passed in CheckoutPayment.
 */

import type { CheckoutPayment } from "@/lib/types";

const checkoutScript = "https://checkout.razorpay.com/v1/checkout.js";

interface RazorpayFailedResponse {
  error?: { description?: string };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: "payment.failed", handler: (response: RazorpayFailedResponse) => void) => void;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: "INR";
  name: string;
  description: string;
  order_id: string;
  prefill: { name: string; email: string; contact: string };
  handler: () => void;
  modal: { ondismiss: () => void };
}

type RazorpayConstructor = new (options: RazorpayOptions) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

function loadRazorpay(): Promise<RazorpayConstructor> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Razorpay Checkout only runs in the browser."));
  }
  if (window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }
  return new Promise((resolve, reject) => {
    const finish = () => {
      if (window.Razorpay) resolve(window.Razorpay);
      else reject(new Error("Razorpay Checkout did not load."));
    };
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${checkoutScript}"]`);
    if (existing) {
      if (existing.dataset.ready === "true") {
        finish();
        return;
      }
      existing.addEventListener(
        "load",
        () => {
          existing.dataset.ready = "true";
          finish();
        },
        { once: true },
      );
      existing.addEventListener("error", () => reject(new Error("Razorpay Checkout did not load.")), {
        once: true,
      });
      return;
    }
    const script = document.createElement("script");
    script.src = checkoutScript;
    script.async = true;
    script.addEventListener(
      "load",
      () => {
        script.dataset.ready = "true";
        finish();
      },
      { once: true },
    );
    script.addEventListener("error", () => reject(new Error("Razorpay Checkout did not load.")), {
      once: true,
    });
    document.body.appendChild(script);
  });
}

export async function openRazorpayCheckout(
  payment: CheckoutPayment,
  handlers: { onSuccess: () => void; onFailed: () => void; onDismiss: () => void },
): Promise<void> {
  const RazorpayCheckout = await loadRazorpay();
  let outcome: "open" | "failed" | "paid" = "open";
  const checkout = new RazorpayCheckout({
    key: payment.keyId,
    amount: payment.amount,
    currency: "INR",
    name: "Earthhitta",
    description: "Order",
    order_id: payment.razorpayOrderId,
    prefill: {
      name: payment.name,
      email: payment.email,
      contact: payment.contact,
    },
    handler() {
      outcome = "paid";
      handlers.onSuccess();
    },
    modal: {
      ondismiss() {
        if (outcome === "paid") return;
        if (outcome === "failed") handlers.onFailed();
        else handlers.onDismiss();
      },
    },
  });
  checkout.on("payment.failed", () => {
    if (outcome === "paid") return;
    outcome = "failed";
  });
  checkout.open();
}
