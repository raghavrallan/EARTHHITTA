"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useState } from "react";
import { markPaymentFailed, placeOrder, refreshAfterCheckout } from "@/app/checkout/actions";
import { Icon } from "@/components/storefront/icon";
import { Field, Notice, primaryButton } from "@/components/ui/forms";
import { formatMoney } from "@/lib/money";
import type { CheckoutPayment, CheckoutState } from "@/lib/types";

const idle: CheckoutState = { status: "idle", message: "" };
const checkoutScript = "https://checkout.razorpay.com/v1/checkout.js";
const openedCheckouts = new Set<string>();

interface CheckoutFormProps {
  defaultName: string;
  chargesCard: boolean;
  totalCents: number;
}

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
      existing.addEventListener("load", () => {
        existing.dataset.ready = "true";
        finish();
      }, { once: true });
      existing.addEventListener("error", () => reject(new Error("Razorpay Checkout did not load.")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = checkoutScript;
    script.async = true;
    script.addEventListener("load", () => {
      script.dataset.ready = "true";
      finish();
    }, { once: true });
    script.addEventListener("error", () => reject(new Error("Razorpay Checkout did not load.")), { once: true });
    document.body.appendChild(script);
  });
}

async function openRazorpay(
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

export function CheckoutForm({ defaultName, chargesCard, totalCents }: CheckoutFormProps) {
  const router = useRouter();
  const [idempotencyKey] = useState(() => `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const [state, action, pending] = useActionState(placeOrder, idle);
  const [followUp, setFollowUp] = useState<{ message: string; orderId: string } | null>(null);
  const payment = state.status === "pay" ? state.payment : undefined;

  useEffect(() => {
    if (!payment) return;
    if (openedCheckouts.has(payment.razorpayOrderId)) return;
    openedCheckouts.add(payment.razorpayOrderId);
    const current = payment;
    void openRazorpay(current, {
      onSuccess() {
        startTransition(() => {
          void refreshAfterCheckout().then(() => {
            router.push(`/account/orders/${current.orderId}`);
          });
        });
      },
      onFailed() {
        startTransition(() => {
          void markPaymentFailed(current.orderId).then((result) => {
            setFollowUp({
              message: result.message || "The payment did not go through. No courier was booked.",
              orderId: current.orderId,
            });
          });
        });
      },
      onDismiss() {
        setFollowUp({
          message: "The payment window was closed. This order stays unpaid. No courier was booked.",
          orderId: current.orderId,
        });
      },
    }).catch(() => {
      setFollowUp({
        message: "Razorpay Checkout did not load. No card was charged.",
        orderId: current.orderId,
      });
    });
  }, [payment, router]);

  const message = followUp?.message || (state.status === "pay" ? "" : state.message);
  const linkedOrder = followUp?.orderId || state.orderId;

  return (
    <form
      action={action}
      className="flex flex-col gap-6"
      onSubmit={() => {
        setFollowUp(null);
      }}
    >
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <section className="flex flex-col gap-3" aria-labelledby="checkout-name">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary font-body text-xs text-on-primary">
            1
          </span>
          <h3 id="checkout-name" className="font-body text-label uppercase text-primary">
            Name
          </h3>
        </div>
        <Field label="Full name" name="fullName" autoComplete="name" defaultValue={defaultName} />
      </section>
      <section className="flex flex-col gap-3 border-t border-primary/10 pt-6" aria-labelledby="checkout-address">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary font-body text-xs text-on-primary">
            2
          </span>
          <h3 id="checkout-address" className="font-body text-label uppercase text-primary">
            Address
          </h3>
        </div>
        <Field label="Street" name="line1" autoComplete="address-line1" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="City" name="city" autoComplete="address-level2" />
          <Field label="Region" name="region" autoComplete="address-level1" />
          <Field label="Postal code" name="postalCode" autoComplete="postal-code" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Country" name="country" autoComplete="country-name" />
          <Field label="Phone" name="phone" type="tel" autoComplete="tel" />
        </div>
      </section>
      <section className="flex flex-col gap-3 border-t border-primary/10 pt-6" aria-labelledby="checkout-payment">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary font-body text-xs text-on-primary">
              3
            </span>
            <h3 id="checkout-payment" className="font-body text-label uppercase text-primary">
              Payment
            </h3>
          </div>
          <span className="inline-flex items-center gap-1 font-body text-xs text-secondary">
            <Icon name="lock" className="text-[16px]" />
            {chargesCard ? "Razorpay" : "No card is charged"}
          </span>
        </div>
        <p className="font-body text-xs text-on-surface-variant">
          {chargesCard
            ? "The order is recorded and stock is reserved, then Razorpay opens for this total. A courier is booked only after Razorpay confirms the payment."
            : "This records the order and reserves stock. No card is charged."}
        </p>
      </section>
      {state.status === "pay" && !followUp ? <Notice tone="ok">Opening Razorpay for this order.</Notice> : null}
      {message ? <Notice tone="error">{message}</Notice> : null}
      {linkedOrder ? (
        <Link
          href={`/account/orders/${linkedOrder}`}
          className="font-body text-body text-primary"
          onClick={(event) => {
            event.preventDefault();
            startTransition(() => {
              void refreshAfterCheckout().then(() => {
                router.push(`/account/orders/${linkedOrder}`);
              });
            });
          }}
        >
          View the order
        </Link>
      ) : null}
      <button className={`${primaryButton} w-full`} disabled={pending || state.status === "pay" || Boolean(state.orderId)}>
        {pending ? "Placing order" : `Place order · ${formatMoney(totalCents)}`}
      </button>
    </form>
  );
}
