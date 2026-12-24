"use client";

import { useRouter } from "next/navigation";
import { startTransition, useRef, useState } from "react";
import { markPaymentFailed, refreshAfterCheckout, resumeOrderPayment } from "@/app/checkout/actions";
import { Notice, primaryButton } from "@/components/ui/forms";
import { openRazorpayCheckout } from "@/lib/payments/open-checkout";
import { payAgainRemainingMinutes } from "@/lib/payments/pay-again";

const openedCheckouts = new Set<string>();

export function PayAgainButton({
  orderId,
  createdAt,
}: {
  orderId: string;
  createdAt: string;
}) {
  const router = useRouter();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [tone, setTone] = useState<"error" | "ok">("error");

  const minutesLeft = payAgainRemainingMinutes({ createdAt });

  function release() {
    inFlight.current = false;
    setPending(false);
  }

  async function startPayAgain() {
    if (inFlight.current || pending) {
      return;
    }
    inFlight.current = true;
    setPending(true);
    setMessage(null);

    try {
      const result = await resumeOrderPayment(orderId);
      if (result.status !== "pay" || !result.payment) {
        setTone("error");
        setMessage(result.message || "Payment could not be prepared.");
        release();
        return;
      }

      const payment = result.payment;
      if (openedCheckouts.has(payment.razorpayOrderId)) {
        setTone("ok");
        setMessage("Razorpay is already open for this order.");
        release();
        return;
      }
      openedCheckouts.add(payment.razorpayOrderId);
      setTone("ok");
      setMessage("Opening Razorpay for this order.");

      try {
        await openRazorpayCheckout(payment, {
          onSuccess() {
            openedCheckouts.delete(payment.razorpayOrderId);
            release();
            startTransition(() => {
              void refreshAfterCheckout().then(() => {
                router.refresh();
                router.push(`/account/orders/${payment.orderId}`);
              });
            });
          },
          onFailed() {
            openedCheckouts.delete(payment.razorpayOrderId);
            release();
            startTransition(() => {
              void markPaymentFailed(payment.orderId).then((failed) => {
                setTone("error");
                setMessage(
                  failed.message || "The payment did not go through. No courier was booked.",
                );
                router.refresh();
              });
            });
          },
          onDismiss() {
            openedCheckouts.delete(payment.razorpayOrderId);
            release();
            setTone("error");
            setMessage(
              "The payment window was closed. This order stays unpaid. No courier was booked.",
            );
            router.refresh();
          },
        });
      } catch {
        openedCheckouts.delete(payment.razorpayOrderId);
        setTone("error");
        setMessage("Razorpay Checkout did not load. No card was charged.");
        release();
      }
    } catch {
      setTone("error");
      setMessage("Payment could not be prepared.");
      release();
    }
  }

  return (
    <div className="mt-5 flex flex-col gap-3">
      <p className="font-body text-body text-on-surface-variant">
        {minutesLeft > 0
          ? `Payment window: about ${minutesLeft} minute${minutesLeft === 1 ? "" : "s"} left.`
          : "Payment window is ending soon."}
      </p>
      <button
        type="button"
        className={`${primaryButton} w-full`}
        disabled={pending}
        aria-busy={pending}
        onClick={() => {
          void startPayAgain();
        }}
      >
        {pending ? "Opening payment" : "Pay again"}
      </button>
      {message ? <Notice tone={tone}>{message}</Notice> : null}
    </div>
  );
}
