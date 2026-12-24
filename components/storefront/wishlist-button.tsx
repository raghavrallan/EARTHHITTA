"use client";

import { useState, useTransition, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { toggleWishlistItem } from "@/app/account/wishlist/actions";
import { Icon } from "@/components/storefront/icon";

interface WishlistButtonProps {
  productId: string;
  saved: boolean;
  signedIn: boolean;
  /** Compact heart for shop cards; default is PDP-sized control. */
  variant?: "detail" | "card";
  className?: string;
}

export function WishlistButton({
  productId,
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

  const label = saved ? "Remove from saved items" : "Save for later";
  const card =
    variant === "card"
      ? "inline-flex h-9 w-9 items-center justify-center rounded-full bg-surface-low/90 text-primary shadow-sm backdrop-blur-sm transition hover:bg-surface-high disabled:opacity-60"
      : "inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-outline-variant bg-surface-low text-primary transition hover:border-primary hover:bg-surface-container disabled:opacity-60";

  return (
    <div className={className ? `flex flex-col gap-2 ${className}` : "flex flex-col gap-2"}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={saved}
        title={label}
        disabled={pending}
        onClick={toggle}
        className={card}
      >
        <Icon name="favorite" filled={saved} className={variant === "card" ? "text-[18px]" : "text-[22px]"} />
      </button>
      {variant === "detail" && message ? (
        <p role="status" className="font-body text-body text-on-surface-variant">
          {message}
        </p>
      ) : null}
    </div>
  );
}
