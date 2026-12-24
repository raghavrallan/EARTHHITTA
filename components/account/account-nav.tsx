"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import { formatMoney } from "@/lib/money";

export const accountLinks = [
  { href: "/account", label: "Account" },
  { href: "/account/orders", label: "Orders" },
  { href: "/account/profile", label: "Profile" },
  { href: "/account/addresses", label: "Addresses" },
  { href: "/account/wishlist", label: "Saved" },
  { href: "/cart", label: "Bag" },
  { href: "/shop", label: "Shop" },
];

export function AccountNav({
  desk,
  openOrders,
  spentCents,
  bagCount,
}: {
  desk: boolean;
  openOrders: number;
  spentCents: number;
  bagCount: number;
}) {
  const pathname = usePathname();

  return (
    <div className="flex flex-col gap-6">
      <nav className="flex flex-wrap gap-2 lg:flex-col lg:flex-nowrap" aria-label="Account">
        {accountLinks.map((link) => {
          const active = link.href === "/account" ? pathname === "/account" : pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={`px-3 py-2 font-body text-body ${
                active ? "bg-primary text-on-primary" : "text-primary hover:bg-surface-container"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
        {desk ? (
          <Link href="/admin" className="px-3 py-2 font-body text-body text-secondary hover:bg-surface-container">
            Apothecary desk
          </Link>
        ) : null}
      </nav>
      <dl className="border border-outline-variant/80 bg-surface-low">
        <div className="flex items-baseline justify-between gap-4 border-b border-outline-variant/80 px-3 py-3">
          <dt className="font-body text-label uppercase text-secondary">Open</dt>
          <dd className="font-display text-title text-primary">{openOrders}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-b border-outline-variant/80 px-3 py-3">
          <dt className="font-body text-label uppercase text-secondary">Spent</dt>
          <dd className="font-display text-title text-primary">{formatMoney(spentCents)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 px-3 py-3">
          <dt className="font-body text-label uppercase text-secondary">In the bag</dt>
          <dd className="font-display text-title text-primary">{bagCount}</dd>
        </div>
      </dl>
      <form action={signOut}>
        <button type="submit" className="px-3 py-2 font-body text-body text-primary hover:bg-surface-container">
          Sign out
        </button>
      </form>
    </div>
  );
}
