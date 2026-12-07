"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addToCart } from "@/app/actions";
import { primaryButton } from "@/components/ui/forms";

interface AddButtonProps {
  productId: string;
  stock: number;
  quantity?: number;
  label?: string;
  showQuantity?: boolean;
}

export function AddButton({
  productId,
  stock,
  quantity = 1,
  label = "Add to bag",
  showQuantity = false,
}: AddButtonProps) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [count, setCount] = useState(quantity);
  const [pending, startTransition] = useTransition();
  const soldOut = stock < 1;
  const max = Math.max(1, Math.min(10, stock));

  function add() {
    setMessage(null);
    startTransition(async () => {
      const result = await addToCart(productId, count);
      if (!result.ok) {
        if (result.code === "auth") {
          router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        setMessage(result.error);
        return;
      }
      setMessage("Added to your bag.");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {showQuantity ? (
        <label className="flex items-center gap-3 font-body text-label-sm uppercase tracking-wider text-primary">
          Quantity
          <input
            type="number"
            min={1}
            max={max}
            value={count}
            disabled={soldOut}
            onChange={(event) => setCount(Math.min(max, Math.max(1, Number(event.target.value) || 1)))}
            className="w-20 rounded-[0.125rem] border border-outline-variant bg-surface px-3 py-2 font-body text-body"
          />
        </label>
      ) : null}
      <button type="button" className={primaryButton} disabled={pending || soldOut} onClick={add}>
        {soldOut ? "Sold through" : pending ? "Adding" : label}
      </button>
      {message ? (
        <p role="status" className="font-body text-body text-on-surface-variant">
          {message}
        </p>
      ) : null}
    </div>
  );
}
