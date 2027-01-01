"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { removeCartItem, setCartQuantity } from "@/app/actions";
import { Icon } from "@/components/storefront/icon";
import { Photo } from "@/components/storefront/photo";
import {
  CART_QTY_MAX,
  evaluateCartLineIssues,
  type CartLineIssue,
} from "@/lib/checkout-ux";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import { formatMoney } from "@/lib/money";
import type { CartLine } from "@/lib/queries/commerce";
import {
  cartQtyDecrementLabel,
  cartQtyIncrementLabel,
  cartRemoveItemLabel,
  productCardLinkLabel,
} from "@/lib/storefront-a11y";

interface CartEditorProps {
  lines: CartLine[];
  /** Optional precomputed issues from the server; recomputed client-side when omitted. */
  lineIssues?: CartLineIssue[];
}

function quantityCap(line: CartLine): number {
  if (!line.published) return 0;
  return Math.min(CART_QTY_MAX, Math.max(line.stock, 0));
}

function issueForLine(issues: CartLineIssue[], lineId: string): CartLineIssue | undefined {
  return issues.find((issue) => issue.lineId === lineId);
}

export function CartEditor({ lines, lineIssues }: CartEditorProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const issues =
    lineIssues ??
    evaluateCartLineIssues(
      lines.map((line) => ({
        id: line.id,
        name: line.name,
        quantity: line.quantity,
        stock: line.stock,
        published: line.published,
      })),
    );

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
    <div className={`flex flex-col gap-4 ${pending ? "opacity-70" : ""}`}>
      {error ? (
        <p role="alert" className="font-body text-body text-tertiary">
          {error}
        </p>
      ) : null}
      {lines.map((line) => {
        const cap = quantityCap(line);
        const lineCents = line.priceCents * line.quantity;
        const issue = issueForLine(issues, line.id);
        const isUnavailable =
          issue?.kind === "unpublished" || issue?.kind === "out_of_stock" || cap === 0;
        const isLowStock = issue?.kind === "insufficient_stock";
        return (
          <article
            key={line.id}
            className={`flex flex-col gap-4 rounded-lg bg-surface p-4 shadow-sm sm:flex-row sm:gap-5 ${
              isUnavailable ? "opacity-60" : ""
            }`}
          >
            <div className="relative h-32 w-full shrink-0 overflow-hidden rounded bg-surface-high sm:w-28">
              {line.image ? (
                <Photo src={line.image} alt={line.imageAlt} sizes={IMAGE_SIZES.cartThumb} className="object-cover" />
              ) : null}
              {isUnavailable ? (
                <div className="absolute inset-0 flex items-center justify-center bg-surface/80">
                  <span className="font-body text-label-sm uppercase text-tertiary">Unavailable</span>
                </div>
              ) : null}
            </div>
            <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-headline-sm text-primary">
                    {line.slug ? (
                      <Link
                        href={`/products/${line.slug}`}
                        aria-label={productCardLinkLabel(line.name)}
                        className="hover:text-tertiary-container"
                      >
                        {line.name}
                      </Link>
                    ) : (
                      <span>{line.name}</span>
                    )}
                  </h2>
                  <p className="mt-1 font-body text-xs text-on-surface-variant">
                    {issue?.kind === "unpublished" ? (
                      "This formulation is no longer available"
                    ) : issue?.kind === "out_of_stock" ? (
                      "This formulation is out of stock"
                    ) : (
                      <>
                        {line.stock} left in this batch
                        {line.quantity > 1 ? ` · ${formatMoney(line.priceCents)} each` : ""}
                      </>
                    )}
                  </p>
                  {isLowStock && issue ? (
                    <p role="alert" className="mt-1 font-body text-xs text-tertiary">
                      {issue.message}. Lower the quantity or remove this line to continue — the
                      quantity was not changed automatically.
                    </p>
                  ) : null}
                  {isUnavailable && issue ? (
                    <p role="alert" className="mt-1 font-body text-xs text-tertiary">
                      {issue.message}. Remove this item to continue checkout.
                    </p>
                  ) : null}
                </div>
                <p className="shrink-0 font-body text-title font-semibold tabular-nums text-primary">
                  {formatMoney(lineCents)}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-primary/10 pt-3">
                {isUnavailable ? (
                  <div className="flex-1">
                    <p className="font-body text-xs text-tertiary">Remove this item to continue checkout</p>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 rounded bg-surface-container px-2 py-1">
                    <button
                      type="button"
                      aria-label={cartQtyDecrementLabel(line.name)}
                      disabled={pending || line.quantity <= 1}
                      onClick={() => update(line.id, line.quantity - 1)}
                      className="inline-flex h-6 w-6 items-center justify-center font-body text-sm text-on-surface hover:text-primary disabled:opacity-40"
                    >
                      −
                    </button>
                    <span
                      className="min-w-4 text-center font-body text-label tabular-nums text-primary"
                      aria-live="polite"
                    >
                      {line.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={cartQtyIncrementLabel(line.name)}
                      disabled={pending || line.quantity >= cap}
                      onClick={() => update(line.id, line.quantity + 1)}
                      className="inline-flex h-6 w-6 items-center justify-center font-body text-sm text-on-surface hover:text-primary disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  aria-label={cartRemoveItemLabel(line.name)}
                  disabled={pending}
                  onClick={() => remove(line.id)}
                  className="inline-flex items-center gap-1 font-body text-label-sm uppercase text-on-surface-variant hover:text-tertiary disabled:opacity-40"
                >
                  <Icon name="delete" className="text-[16px]" />
                  Remove
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
