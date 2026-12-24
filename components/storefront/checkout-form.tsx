"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useId, useState } from "react";
import { markPaymentFailed, placeOrder, refreshAfterCheckout } from "@/app/checkout/actions";
import { Icon } from "@/components/storefront/icon";
import { Field, Notice, primaryButton } from "@/components/ui/forms";
import { formatMoney } from "@/lib/money";
import type { CustomerAddress } from "@/lib/queries/account";
import type { CheckoutPayment, CheckoutState } from "@/lib/types";

const idle: CheckoutState = { status: "idle", message: "" };
const checkoutScript = "https://checkout.razorpay.com/v1/checkout.js";
const openedCheckouts = new Set<string>();
const NEW_ADDRESS = "new";

interface CheckoutFormProps {
  defaultName: string;
  chargesCard: boolean;
  totalCents: number;
  /** Owner saved addresses (default first). Empty when none or load failed. */
  savedAddresses?: CustomerAddress[];
}

interface ShippingDefaults {
  fullName: string;
  line1: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
  phone: string;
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

function initialSelection(addresses: CustomerAddress[]): string {
  const preferred = addresses.find((address) => address.isDefault) ?? addresses[0];
  return preferred?.id ?? NEW_ADDRESS;
}

function shippingDefaults(
  selection: string,
  addresses: CustomerAddress[],
  defaultName: string,
): ShippingDefaults {
  if (selection === NEW_ADDRESS) {
    return {
      fullName: defaultName,
      line1: "",
      city: "",
      region: "",
      postalCode: "",
      country: "",
      phone: "",
    };
  }
  const address = addresses.find((row) => row.id === selection);
  if (!address) {
    return shippingDefaults(NEW_ADDRESS, addresses, defaultName);
  }
  return {
    fullName: address.fullName,
    line1: address.line1,
    city: address.city,
    region: address.region,
    postalCode: address.postalCode,
    country: address.country,
    phone: address.phone,
  };
}

function addressSummary(address: CustomerAddress): string {
  return `${address.line1}, ${address.city}, ${address.region} ${address.postalCode}`;
}

export function CheckoutForm({
  defaultName,
  chargesCard,
  totalCents,
  savedAddresses = [],
}: CheckoutFormProps) {
  const router = useRouter();
  const pickerName = useId();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [state, action, pending] = useActionState(placeOrder, idle);
  const [followUp, setFollowUp] = useState<{ message: string; orderId: string } | null>(null);
  const [selection, setSelection] = useState(() => initialSelection(savedAddresses));
  const [fieldsKey, setFieldsKey] = useState(0);
  const payment = state.status === "pay" ? state.payment : undefined;
  const defaults = shippingDefaults(selection, savedAddresses, defaultName);
  const showPicker = savedAddresses.length > 0;

  function selectAddress(next: string) {
    if (next === selection) return;
    setSelection(next);
    setFieldsKey((key) => key + 1);
  }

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
      {showPicker ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="font-body text-label-sm uppercase tracking-wider text-primary">
            Saved address
          </legend>
          <div className="flex flex-col gap-2" role="radiogroup" aria-label="Saved address">
            {savedAddresses.map((address) => {
              const selected = selection === address.id;
              return (
                <label
                  key={address.id}
                  className={`flex cursor-pointer items-start gap-3 border px-3 py-3 transition ${
                    selected
                      ? "border-primary bg-surface"
                      : "border-outline-variant/80 bg-surface hover:border-primary/40"
                  }`}
                >
                  <input
                    type="radio"
                    className="mt-1 accent-primary"
                    name={pickerName}
                    value={address.id}
                    checked={selected}
                    onChange={() => selectAddress(address.id)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-2">
                      <span className="font-body text-body font-medium text-on-surface">{address.label}</span>
                      {address.isDefault ? (
                        <span className="font-body text-label-sm uppercase text-secondary">Default</span>
                      ) : null}
                    </span>
                    <span className="mt-1 block font-body text-xs text-on-surface-variant">
                      {address.fullName} · {addressSummary(address)}
                    </span>
                  </span>
                </label>
              );
            })}
            <label
              className={`flex cursor-pointer items-start gap-3 border px-3 py-3 transition ${
                selection === NEW_ADDRESS
                  ? "border-primary bg-surface"
                  : "border-outline-variant/80 bg-surface hover:border-primary/40"
              }`}
            >
              <input
                type="radio"
                className="mt-1 accent-primary"
                name={pickerName}
                value={NEW_ADDRESS}
                checked={selection === NEW_ADDRESS}
                onChange={() => selectAddress(NEW_ADDRESS)}
              />
              <span className="font-body text-body text-on-surface">Enter a new address</span>
            </label>
          </div>
          <p className="pt-1">
            <Link
              href="/account/addresses"
              className="font-body text-xs text-on-surface-variant underline-offset-4 hover:text-primary hover:underline"
            >
              Manage saved addresses
            </Link>
          </p>
        </fieldset>
      ) : (
        <p>
          <Link
            href="/account/addresses"
            className="font-body text-xs text-on-surface-variant underline-offset-4 hover:text-primary hover:underline"
          >
            Manage saved addresses
          </Link>
        </p>
      )}
      <div key={fieldsKey} className="flex flex-col gap-6">
        <section className="flex flex-col gap-3" aria-labelledby="checkout-name">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary font-body text-xs text-on-primary">
              1
            </span>
            <h3 id="checkout-name" className="font-body text-label uppercase text-primary">
              Name
            </h3>
          </div>
          <Field label="Full name" name="fullName" autoComplete="name" defaultValue={defaults.fullName} />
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
          <Field label="Street" name="line1" autoComplete="address-line1" defaultValue={defaults.line1} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="City" name="city" autoComplete="address-level2" defaultValue={defaults.city} />
            <Field label="Region" name="region" autoComplete="address-level1" defaultValue={defaults.region} />
            <Field
              label="Postal code"
              name="postalCode"
              autoComplete="postal-code"
              defaultValue={defaults.postalCode}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Country" name="country" autoComplete="country-name" defaultValue={defaults.country} />
            <Field label="Phone" name="phone" type="tel" autoComplete="tel" defaultValue={defaults.phone} />
          </div>
        </section>
      </div>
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
