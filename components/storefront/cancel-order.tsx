"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cancelOrder } from "@/app/account/actions";
import { quietButton } from "@/components/ui/forms";
import { cancelOrderLabel } from "@/lib/storefront-a11y";

export function CancelOrderButton({
  orderId,
  orderRef,
}: {
  orderId: string;
  /** Short display id for unique aria-label context (e.g. first 8 chars). */
  orderRef?: string;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ref = orderRef?.trim() || orderId.slice(0, 8);

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        className={quietButton}
        aria-label={cancelOrderLabel(ref)}
        disabled={pending}
        onClick={() => {
          if (!window.confirm("Cancel this order and return the stock?")) {
            return;
          }
          startTransition(async () => {
            const result = await cancelOrder(orderId);
            setMessage(result.message);
            if (result.status === "success") {
              router.refresh();
            }
          });
        }}
      >
        {pending ? "Cancelling" : "Cancel order"}
      </button>
      {message ? (
        <p role="status" aria-live="polite" className="font-body text-body text-on-surface-variant">
          {message}
        </p>
      ) : null}
    </div>
  );
}
