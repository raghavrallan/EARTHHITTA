"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { removeCartItem, setCartQuantity } from "@/app/actions";
import { quietButton } from "@/components/ui/forms";
import type { CartLine } from "@/lib/queries/commerce";

export function CartEditor({ lines }: { lines: CartLine[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function update(itemId: string, quantity: number) {
    setError(null);
    startTransition(async () => {
      const result = await setCartQuantity(itemId, quantity);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  function remove(itemId: string) {
    if (!window.confirm("Remove this formulation from the bag?")) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await removeCartItem(itemId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {error ? (
        <p role="alert" className="font-body text-body text-tertiary">
          {error}
        </p>
      ) : null}
      {lines.map((line) => (
        <div key={line.id} className="flex flex-col gap-3 border-b border-primary/10 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link href={`/products/${line.slug}`} className="font-display text-headline-sm text-primary">
              {line.name}
            </Link>
            <p className="font-body text-xs text-on-surface-variant">{line.stock} left in this batch</p>
          </div>
          <div className="flex items-center gap-3">
            <label className="font-body text-label-sm uppercase text-primary">
              Qty
              <input
                type="number"
                min={1}
                max={Math.min(10, line.stock)}
                defaultValue={line.quantity}
                disabled={pending}
                onChange={(event) => update(line.id, Number(event.target.value))}
                className="ml-2 w-20 rounded-[0.125rem] border border-outline-variant bg-surface px-2 py-1"
              />
            </label>
            <button type="button" className={quietButton} disabled={pending} onClick={() => remove(line.id)}>
              Remove
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
