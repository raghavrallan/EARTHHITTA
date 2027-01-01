"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addToCart } from "@/app/actions";
import { Icon } from "@/components/storefront/icon";
import { primaryButton } from "@/components/ui/forms";
import {
  addToBagLabel,
  cartQtyDecrementLabel,
  cartQtyIncrementLabel,
} from "@/lib/storefront-a11y";

interface AddButtonProps {
  productId: string;
  productName?: string;
  stock: number;
  quantity?: number;
  label?: string;
  showQuantity?: boolean;
}

export function AddButton({
  productId,
  productName,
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
  const named = productName?.trim() || "formulation";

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

  const buyButton =
    "inline-flex h-14 w-full flex-1 items-center justify-center gap-2 rounded-xl bg-primary-container px-6 font-body text-label-sm uppercase tracking-wider text-on-primary transition-colors hover:bg-primary disabled:opacity-60 sm:w-auto";

  return (
    <div className="flex flex-col gap-3">
      {showQuantity ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex h-14 w-full items-center justify-between rounded-xl bg-surface-high p-1 sm:w-36">
            <button
              type="button"
              aria-label={cartQtyDecrementLabel(named)}
              disabled={soldOut || count <= 1}
              onClick={() => setCount((value) => Math.max(1, value - 1))}
              className="icon-only flex h-10 w-10 items-center justify-center rounded-lg text-primary transition-colors hover:bg-surface disabled:opacity-40"
            >
              <Icon name="remove" className="text-[18px]" />
            </button>
            <span
              className="w-8 text-center font-body text-label tabular-nums text-primary"
              aria-live="polite"
            >
              {count}
            </span>
            <button
              type="button"
              aria-label={cartQtyIncrementLabel(named)}
              disabled={soldOut || count >= max}
              onClick={() => setCount((value) => Math.min(max, value + 1))}
              className="icon-only flex h-10 w-10 items-center justify-center rounded-lg text-primary transition-colors hover:bg-surface disabled:opacity-40"
            >
              <Icon name="add" className="text-[18px]" />
            </button>
          </div>
          <button
            type="button"
            className={buyButton}
            aria-label={addToBagLabel(named)}
            disabled={pending || soldOut}
            onClick={add}
          >
            <Icon name="shopping_bag" className="text-[18px]" />
            {soldOut ? "Sold through" : pending ? "Adding" : label}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className={primaryButton}
          aria-label={addToBagLabel(named)}
          disabled={pending || soldOut}
          onClick={add}
        >
          {soldOut ? "Sold through" : pending ? "Adding" : label}
        </button>
      )}
      {message ? (
        <p role="status" aria-live="polite" className="font-body text-body text-on-surface-variant">
          {message}
        </p>
      ) : null}
    </div>
  );
}
