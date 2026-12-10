"use client";

import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { AccountMenu, type AccountMenuIdentity } from "@/components/storefront/account-menu";
import { Icon } from "@/components/storefront/icon";
import { Wordmark } from "@/components/storefront/wordmark";
import type { NavLink } from "@/lib/types";

interface SiteChromeProps {
  announcement: string;
  navigation: NavLink[];
  bag: ReactNode;
  account: AccountMenuIdentity | null;
  children: ReactNode;
}

export function SiteChrome({
  announcement,
  navigation,
  bag,
  account,
  children,
}: SiteChromeProps) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const primaryLinks = navigation.filter((link) => link.tone === "display");
  const quietLinks = navigation.filter((link) => link.tone === "quiet");

  useEffect(() => {
    if (!open) {
      return;
    }

    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 bg-surface-low/90 shadow-[0_1px_8px_rgba(0,0,0,0.03)] backdrop-blur-xl">
        <div className="bg-primary-container px-5 py-2 text-center text-on-primary">
          <p className="font-body text-[12px] font-medium tracking-[0.1em] uppercase text-on-primary">
            {announcement}
          </p>
        </div>
        <div className="grid h-20 grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 md:px-10 lg:px-16">
          <div>
            <button
              type="button"
              className="group flex items-center gap-2.5 px-1 py-2 text-primary"
              aria-expanded={open}
              aria-controls="store-navigation"
              onClick={() => setOpen(true)}
            >
              <span className="flex h-5 w-6 flex-col items-start justify-center gap-1.5">
                <span className="h-[1.5px] w-6 bg-primary transition-colors group-hover:bg-primary-container" />
                <span className="h-[1.5px] w-4 bg-primary transition-all group-hover:w-6 group-hover:bg-primary-container" />
                <span className="h-[1.5px] w-5 bg-primary transition-colors group-hover:bg-primary-container" />
              </span>
              <span className="hidden font-body text-label uppercase text-primary group-hover:text-primary-container sm:inline">
                Menu
              </span>
            </button>
          </div>
          <Link href="/" className="shrink-0" aria-label="EARTHHITTA home">
            <Wordmark />
          </Link>
          <div className="flex items-center justify-end gap-4">
            <Link href="/search" aria-label="Search" className="p-1.5 text-on-surface-variant hover:text-primary">
              <Icon name="search" className="text-[20px]" />
            </Link>
            <AccountMenu account={account} />
            <Link href="/cart" aria-label="Shopping bag" className="relative p-1.5 text-on-surface-variant hover:text-primary">
              <Icon name="shopping_bag" className="text-[20px]" />
              {bag}
            </Link>
          </div>
        </div>
      </header>

      <div
        className={`fixed inset-0 z-50 bg-black/40 backdrop-blur-sm transition-opacity duration-300 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={() => setOpen(false)}
        aria-hidden={!open}
      />
      <aside
        id="store-navigation"
        role="dialog"
        aria-modal={open}
        aria-hidden={!open}
        inert={!open}
        aria-labelledby={titleId}
        className={`fixed inset-y-0 left-0 z-50 flex w-full max-w-[85vw] flex-col justify-between overflow-y-auto bg-surface-low text-on-surface shadow-2xl transition-transform duration-300 sm:w-96 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex flex-col gap-6 p-6 md:p-8">
          <div className="flex items-center justify-between border-b border-primary/10 pb-6">
            <div id={titleId}>
              <Wordmark compact />
            </div>
            <button
              type="button"
              aria-label="Close navigation menu"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-container text-primary hover:bg-primary hover:text-on-primary"
              onClick={() => setOpen(false)}
            >
              <Icon name="close" className="text-[20px]" />
            </button>
          </div>
          <div className="inline-flex w-fit items-center gap-2 rounded-full bg-surface-container px-3 py-1">
            <span className="h-1.5 w-1.5 rounded-full bg-secondary" />
            <span className="font-body text-label-sm uppercase text-primary">
              Apothecary Dispensary
            </span>
          </div>
          <nav className="mt-1 flex flex-col gap-4" aria-label="Store">
            {primaryLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className="font-display text-headline-sm text-primary transition-all duration-200 hover:translate-x-1 hover:text-tertiary-container"
                onClick={() => setOpen(false)}
              >
                {link.label}
              </Link>
            ))}
            <div className="my-1 h-px bg-primary/10" />
            {quietLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className="font-body text-body-lg text-on-surface-variant hover:text-primary"
                onClick={() => setOpen(false)}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex flex-col gap-3 border-t border-primary/10 bg-surface-container/60 p-6 md:p-8">
          <div className="flex items-center gap-2 font-body text-label-sm uppercase tracking-wider text-secondary">
            <Icon name="eco" className="text-[16px]" />
            <span>Micro-Batches of 40 • Zero Synthetics</span>
          </div>
          <p className="font-body text-xs text-on-surface-variant">
            Western Ghats & Himalayas, India
          </p>
          <div className="flex items-center gap-4 pt-1 font-body text-label-sm uppercase text-on-surface-variant">
            <Link href="/journal" className="hover:text-primary" onClick={() => setOpen(false)}>
              Journal
            </Link>
            <Link href="/pages/faq" className="hover:text-primary" onClick={() => setOpen(false)}>
              Care FAQ
            </Link>
          </div>
        </div>
      </aside>
      {children}
    </>
  );
}
