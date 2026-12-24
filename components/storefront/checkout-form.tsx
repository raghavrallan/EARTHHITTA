"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useId, useMemo, useState } from "react";
import {
  markPaymentFailed,
  placeOrder,
  previewCheckoutQuote,
  refreshAfterCheckout,
} from "@/app/checkout/actions";
import { Icon } from "@/components/storefront/icon";
import { Field, Notice, fieldClass, primaryButton, quietButton } from "@/components/ui/forms";
import {
  DEFAULT_MINIMUM_ORDER_CENTS,
  evaluateCheckoutGate,
  type CartLineForGate,
} from "@/lib/checkout-ux";
import { formatMoney } from "@/lib/money";
import { openRazorpayCheckout } from "@/lib/payments/open-checkout";
import type { CustomerAddress } from "@/lib/queries/account";
import type { Quote } from "@/lib/queries/commerce";
import { promoApplyLabel, promoRemoveLabel } from "@/lib/storefront-a11y";
import type { CheckoutState } from "@/lib/types";

const idle: CheckoutState = { status: "idle", message: "" };
const openedCheckouts = new Set<string>();
const NEW_ADDRESS = "new";

interface CheckoutFormProps {
  defaultName: string;
  chargesCard: boolean;
  /** Base cart_quote (no promo). */
  quote: Quote;
  /** Lines used for stock / availability gating. */
  lines: CartLineForGate[];
  minimumOrderCents?: number;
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

interface LiveQuote {
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  discountCents: number;
  discountCode: string | null;
  totalCents: number;
  itemCount: number;
}

function quoteFromBase(quote: Quote): LiveQuote {
  return {
    subtotalCents: quote.subtotalCents,
    shippingCents: quote.shippingCents,
    taxCents: quote.taxCents,
    discountCents: 0,
    discountCode: null,
    totalCents: quote.totalCents,
    itemCount: quote.itemCount,
  };
}

/** Deterministic snapshot of the bag used to invalidate a live promo quote. */
function cartSnapshotKey(quote: Quote, lines: CartLineForGate[]): string {
  return `${quote.subtotalCents}:${quote.itemCount}:${lines.map((line) => `${line.id}:${line.quantity}`).join(",")}`;
}

interface AppliedPromoQuote {
  cartKey: string;
  quote: LiveQuote;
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
  quote,
  lines,
  minimumOrderCents = DEFAULT_MINIMUM_ORDER_CENTS,
  savedAddresses = [],
}: CheckoutFormProps) {
  const router = useRouter();
  const pickerName = useId();
  const promoFieldId = useId();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [state, action, pending] = useActionState(placeOrder, idle);
  const [followUp, setFollowUp] = useState<{ message: string; orderId: string } | null>(null);
  const [selection, setSelection] = useState(() => initialSelection(savedAddresses));
  const [fieldsKey, setFieldsKey] = useState(0);
  const [promoInput, setPromoInput] = useState("");
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoPending, setPromoPending] = useState(false);
  /** Tagged with the cart snapshot at apply-time; ignored when the bag changes. */
  const [promoQuote, setPromoQuote] = useState<AppliedPromoQuote | null>(null);
  const [submitBlock, setSubmitBlock] = useState<string | null>(null);
  const payment = state.status === "pay" ? state.payment : undefined;
  const defaults = shippingDefaults(selection, savedAddresses, defaultName);
  const showPicker = savedAddresses.length > 0;
  const currentCartKey = cartSnapshotKey(quote, lines);
  const activePromo =
    promoQuote !== null && promoQuote.cartKey === currentCartKey ? promoQuote.quote : null;
  const liveQuote = activePromo ?? quoteFromBase(quote);

  const gate = useMemo(
    () =>
      evaluateCheckoutGate({
        lines,
        subtotalCents: liveQuote.subtotalCents,
        totalCents: liveQuote.totalCents,
        hasDiscount: Boolean(liveQuote.discountCode) && liveQuote.discountCents > 0,
        minimumOrderCents,
      }),
    [lines, liveQuote, minimumOrderCents],
  );

  function selectAddress(next: string) {
    if (next === selection) return;
    setSelection(next);
    setFieldsKey((key) => key + 1);
  }

  function applyPromo() {
    setPromoError(null);
    setSubmitBlock(null);
    setPromoPending(true);
    const applyKey = currentCartKey;
    startTransition(() => {
      void previewCheckoutQuote(promoInput)
        .then((result) => {
          if (!result.ok) {
            setPromoError(result.error);
            return;
          }
          setPromoQuote({
            cartKey: applyKey,
            quote: {
              subtotalCents: result.quote.subtotalPaise,
              shippingCents: result.quote.shippingPaise,
              taxCents: result.quote.taxPaise,
              discountCents: result.quote.discountPaise,
              discountCode: result.quote.appliedCode,
              totalCents: result.quote.totalPaise,
              itemCount: quote.itemCount,
            },
          });
          setPromoInput(result.quote.appliedCode ?? promoInput.trim().toUpperCase());
          setPromoError(null);
        })
        .catch(() => {
          setPromoError("That discount code could not be applied.");
        })
        .finally(() => {
          setPromoPending(false);
        });
    });
  }

  function removePromo() {
    setPromoError(null);
    setSubmitBlock(null);
    setPromoInput("");
    setPromoQuote(null);
  }

  useEffect(() => {
    if (!payment) return;
    if (openedCheckouts.has(payment.razorpayOrderId)) return;
    openedCheckouts.add(payment.razorpayOrderId);
    const current = payment;
    void openRazorpayCheckout(current, {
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
  const placeDisabled =
    pending ||
    state.status === "pay" ||
    Boolean(state.orderId) ||
    !gate.canSubmit ||
    promoPending;

  return (
    <form
      action={action}
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        setFollowUp(null);
        setSubmitBlock(null);
        const latest = evaluateCheckoutGate({
          lines,
          subtotalCents: liveQuote.subtotalCents,
          totalCents: liveQuote.totalCents,
          hasDiscount: Boolean(liveQuote.discountCode) && liveQuote.discountCents > 0,
          minimumOrderCents,
        });
        if (!latest.canSubmit) {
          event.preventDefault();
          setSubmitBlock(
            latest.blockingReason ?? "Adjust the bag before placing the order.",
          );
        }
      }}
    >
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <input type="hidden" name="discountCode" value={liveQuote.discountCode ?? ""} />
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
      <section className="flex flex-col gap-3 border-t border-primary/10 pt-6" aria-labelledby="checkout-promo">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary font-body text-xs text-on-primary">
            3
          </span>
          <h3 id="checkout-promo" className="font-body text-label uppercase text-primary">
            Promo code
          </h3>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <label
            htmlFor={promoFieldId}
            className="flex min-w-0 flex-1 flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary"
          >
            Code
            <input
              id={promoFieldId}
              className={fieldClass}
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={promoInput}
              disabled={promoPending || Boolean(liveQuote.discountCode) || pending}
              onChange={(event) => {
                setPromoInput(event.target.value);
                if (promoError) setPromoError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (!liveQuote.discountCode && !promoPending) {
                    applyPromo();
                  }
                }
              }}
              placeholder="Enter code"
            />
          </label>
          {liveQuote.discountCode ? (
            <button
              type="button"
              className={quietButton}
              aria-label={promoRemoveLabel(liveQuote.discountCode)}
              disabled={pending}
              onClick={removePromo}
            >
              Remove
            </button>
          ) : (
            <button
              type="button"
              className={quietButton}
              aria-label={promoApplyLabel()}
              disabled={promoPending || pending || promoInput.trim().length === 0}
              onClick={applyPromo}
            >
              {promoPending ? "Applying" : "Apply"}
            </button>
          )}
        </div>
        {promoError ? (
          <p role="alert" className="font-body text-xs text-tertiary">
            {promoError}
          </p>
        ) : liveQuote.discountCode ? (
          <p role="status" className="font-body text-xs text-secondary">
            {liveQuote.discountCode} applied · −{formatMoney(liveQuote.discountCents)}
          </p>
        ) : promoQuote ? (
          <p role="status" className="font-body text-xs text-on-surface-variant">
            The bag changed. Apply the promo code again.
          </p>
        ) : null}
      </section>
      <section className="flex flex-col gap-3 border-t border-primary/10 pt-6" aria-labelledby="checkout-summary">
        <h3 id="checkout-summary" className="font-body text-label uppercase text-primary">
          Order summary
        </h3>
        <dl className="flex flex-col gap-2 font-body text-body">
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-on-surface-variant">Subtotal</dt>
            <dd className="tabular-nums text-primary">{formatMoney(liveQuote.subtotalCents)}</dd>
          </div>
          {liveQuote.discountCents > 0 ? (
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-on-surface-variant">
                Discount{liveQuote.discountCode ? ` (${liveQuote.discountCode})` : ""}
              </dt>
              <dd className="tabular-nums text-secondary">−{formatMoney(liveQuote.discountCents)}</dd>
            </div>
          ) : null}
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-on-surface-variant">Delivery</dt>
            <dd className="tabular-nums text-primary">{formatMoney(liveQuote.shippingCents)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-on-surface-variant">Tax</dt>
            <dd className="tabular-nums text-primary">{formatMoney(liveQuote.taxCents)}</dd>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-primary/10 pt-3">
            <dt className="font-display text-headline-sm text-primary">Total</dt>
            <dd className="font-display text-headline-sm tabular-nums text-primary">
              {formatMoney(liveQuote.totalCents)}
            </dd>
          </div>
        </dl>
      </section>
      <section className="flex flex-col gap-3 border-t border-primary/10 pt-6" aria-labelledby="checkout-payment">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary font-body text-xs text-on-primary">
              4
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
      {!gate.canSubmit && gate.blockingReason ? (
        <Notice tone="error">{gate.blockingReason}</Notice>
      ) : null}
      {submitBlock && submitBlock !== gate.blockingReason ? (
        <Notice tone="error">{submitBlock}</Notice>
      ) : null}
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
      <button className={`${primaryButton} w-full`} disabled={placeDisabled}>
        {pending ? "Placing order" : `Place order · ${formatMoney(liveQuote.totalCents)}`}
      </button>
    </form>
  );
}
