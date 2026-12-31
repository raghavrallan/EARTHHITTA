"use client";

import { useState, useTransition, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { toggleWishlistItem } from "@/app/account/wishlist/actions";
import { Icon } from "@/components/storefront/icon";
import { wishlistToggleLabel } from "@/lib/storefront-a11y";

interface WishlistButtonProps {
  productId: string;
  productName: string;
  saved: boolean;
  signedIn: boolean;
  /** Compact heart for shop cards; default is PDP-sized control. */
  variant?: "detail" | "card";
  className?: string;
}

export function WishlistButton({
  productId,
  productName,
  saved: initialSaved,
  signedIn,
  variant = "detail",
  className,
}: WishlistButtonProps) {
  const router = useRouter();
  const [saved, setSaved] = useState(initialSaved);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function toggle(event?: MouseEvent) {
    event?.preventDefault();
    event?.stopPropagation();
    setMessage(null);

    if (!signedIn) {
      router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }

    startTransition(async () => {
      const previous = saved;
      setSaved(!previous);
      const result = await toggleWishlistItem(productId);
      if (!result.ok) {
        setSaved(previous);
        if (result.code === "auth") {
          router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        setMessage(result.error);
        return;
      }
      setSaved(result.saved);
      router.refresh();
    });
  }

  // Keep "Save for later" / "Remove from saved items" phrasing; helper adds product context.
  const label = wishlistToggleLabel(productName, saved);
  const card =
    variant === "card"
      ? "icon-only inline-flex h-9 w-9 items-center justify-center rounded-full bg-surface-low/90 text-primary shadow-sm backdrop-blur-sm transition hover:bg-surface-high disabled:opacity-60"
      : "icon-only inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-outline-variant bg-surface-low text-primary transition hover:border-primary hover:bg-surface-container disabled:opacity-60";
  const statusClass =
    variant === "card"
      ? "max-w-[11rem] rounded-md bg-surface-low/95 px-2 py-1 text-right font-body text-label-sm text-on-surface-variant shadow-sm"
      : "font-body text-body text-on-surface-variant";

  return (
    <div
      className={
        className
          ? `flex flex-col gap-2 ${variant === "card" ? "items-end" : ""} ${className}`
          : `flex flex-col gap-2 ${variant === "card" ? "items-end" : ""}`
      }
    >
      <button
        type="button"
        aria-label={label}
        aria-pressed={saved}
        title={message ?? label}
        disabled={pending}
        onClick={toggle}
        className={card}
      >
        <Icon name="favorite" filled={saved} className={variant === "card" ? "text-[18px]" : "text-[22px]"} />
      </button>
      {message ? (
        <p role="status" aria-live="polite" className={statusClass}>
          {message}
        </p>
      ) : null}
    </div>
  );
}
