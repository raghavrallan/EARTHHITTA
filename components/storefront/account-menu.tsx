"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { signOut } from "@/app/auth/actions";
import { accountLinks } from "@/components/account/account-nav";
import { Icon } from "@/components/storefront/icon";

export interface AccountMenuIdentity {
  name: string;
  email: string;
  desk: boolean;
}

const itemClass = "block w-full px-4 py-2 text-left font-body text-body text-primary hover:bg-surface-container";

export function AccountMenu({ account }: { account: AccountMenuIdentity | null }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }

    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="icon-only inline-flex h-9 w-9 items-center justify-center text-on-surface-variant hover:text-primary"
        aria-label="Account"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="person" className="text-[20px]" />
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 top-full z-50 mt-2 w-[min(16rem,calc(100vw-2rem))] border border-outline-variant/80 bg-surface-low py-2 shadow-[0_12px_32px_rgba(30,52,35,0.08)]"
        >
          {account ? (
            <>
              <div className="border-b border-outline-variant/80 px-4 py-3">
                <p className="font-display text-title text-primary">{account.name}</p>
                <p className="mt-1 truncate font-body text-body text-on-surface-variant">{account.email}</p>
              </div>
              <div className="py-1">
                {accountLinks.map((link) => (
                  <Link key={link.href} href={link.href} role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
                    {link.label}
                  </Link>
                ))}
                {account.desk ? (
                  <Link href="/admin" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
                    Apothecary desk
                  </Link>
                ) : null}
              </div>
              <form action={signOut} className="border-t border-outline-variant/80 pt-1">
                <button type="submit" role="menuitem" className={itemClass}>
                  Sign out
                </button>
              </form>
            </>
          ) : (
            <div className="py-1">
              <Link href="/login" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
                Sign in
              </Link>
              <Link href="/register" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
                Create account
              </Link>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
