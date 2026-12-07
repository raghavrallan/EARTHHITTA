"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cancelOrder } from "@/app/checkout/actions";
import { quietButton } from "@/components/ui/forms";

export function CancelOrderButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        className={quietButton}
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
      {message ? <p className="font-body text-body text-on-surface-variant">{message}</p> : null}
    </div>
  );
}
