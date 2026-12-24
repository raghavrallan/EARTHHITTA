"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { signOut } from "@/app/auth/actions";
import { Icon } from "@/components/storefront/icon";
import { quietButton } from "@/components/ui/forms";

interface DeskProfile {
  full_name: string;
  email: string;
}

interface NavItem {
  href: string;
  label: string;
  icon: string;
  exact?: boolean;
  badge?: "placed" | "lowStock";
}

const core: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: "dashboard", exact: true },
  { href: "/admin/customers", label: "Customers", icon: "group" },
  { href: "/admin/products", label: "Formulations", icon: "spa", badge: "lowStock" },
  { href: "/admin/orders", label: "Orders", icon: "receipt_long", badge: "placed" },
  { href: "/admin/returns", label: "Returns", icon: "assignment_return" },
  { href: "/admin/operations", label: "Delivery", icon: "local_shipping" },
  { href: "/admin/email", label: "Email", icon: "mail" },
  { href: "/admin/newsletter", label: "Newsletter", icon: "forward_to_inbox" },
  { href: "/admin/inquiries", label: "Inquiries", icon: "contact_mail" },
  { href: "/admin/promos", label: "Promos", icon: "sell" },
];

const content: NavItem[] = [
  { href: "/admin/content", label: "Content", icon: "auto_stories" },
  { href: "/admin/collections", label: "Collections", icon: "grid_view" },
  { href: "/admin/reviews", label: "Reviews", icon: "rate_review" },
  { href: "/admin/journal", label: "Journal", icon: "menu_book" },
  { href: "/admin/seo", label: "Search", icon: "search" },
];

const system: NavItem[] = [
  { href: "/admin/settings", label: "Settings", icon: "settings" },
  { href: "/", label: "Shop", icon: "storefront", exact: true },
];

const groups = [
  { label: "Core", items: core },
  { label: "Content", items: content },
  { label: "System", items: system },
];

const searchPlaceholders: Record<string, string> = {
  "/admin/customers": "Search name or email",
  "/admin/products": "Search formulations",
  "/admin/orders": "Search name, email, city, phone, or order id",
  "/admin/newsletter": "Search email",
  "/admin/inquiries": "Search name, email, order, or message",
  "/admin/reviews": "Search reviews",
  "/admin/content": "Search content",
  "/admin/collections": "Search collections",
  "/admin/journal": "Search essays",
  "/admin/seo": "Search paths",
};

const sectionTitles: { title: string; test: (pathname: string) => boolean }[] = [
  { title: "Customers", test: (pathname) => pathname.startsWith("/admin/customers") },
  { title: "Formulations", test: (pathname) => pathname.startsWith("/admin/products") },
  { title: "Orders", test: (pathname) => pathname.startsWith("/admin/orders") },
  { title: "Returns", test: (pathname) => pathname.startsWith("/admin/returns") },
  { title: "Delivery", test: (pathname) => pathname.startsWith("/admin/operations") },
  { title: "Email", test: (pathname) => pathname.startsWith("/admin/email") },
  { title: "Newsletter", test: (pathname) => pathname.startsWith("/admin/newsletter") },
  { title: "Inquiries", test: (pathname) => pathname.startsWith("/admin/inquiries") },
  { title: "Promos", test: (pathname) => pathname.startsWith("/admin/promos") },
  { title: "Reviews", test: (pathname) => pathname.startsWith("/admin/reviews") },
  { title: "Content", test: (pathname) => pathname.startsWith("/admin/content") },
  { title: "Collections", test: (pathname) => pathname.startsWith("/admin/collections") },
  { title: "Journal", test: (pathname) => pathname.startsWith("/admin/journal") },
  { title: "Search", test: (pathname) => pathname.startsWith("/admin/seo") },
  { title: "Settings", test: (pathname) => pathname.startsWith("/admin/settings") },
  { title: "Dashboard", test: (pathname) => pathname === "/admin" },
];

const searchClass =
  "w-full rounded-[0.125rem] border border-outline-variant bg-surface px-3 py-2 font-body text-body text-on-surface outline-none placeholder:text-outline focus:border-primary disabled:bg-surface-container disabled:text-outline";

function isActive(pathname: string, item: NavItem): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function sectionTitle(pathname: string): string {
  return sectionTitles.find((item) => item.test(pathname))?.title ?? "Desk";
}

export function DeskFrame({
  placedCount,
  lowStockCount,
  profile,
  children,
}: {
  placedCount: number;
  lowStockCount: number;
  profile: DeskProfile;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const title = sectionTitle(pathname);

  return (
    <div className="min-h-screen bg-surface text-on-surface lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] print:block">
      <aside className="desk-chrome-print-hide hidden border-r border-outline-variant/70 bg-surface-low print:hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto">
        <div className="px-5 pt-6 pb-4">
          <p className="font-display text-headline-sm text-primary">Earthhitta</p>
          <p className="mt-1 font-body text-label-sm uppercase tracking-wider text-secondary">Apothecary desk</p>
        </div>
        <nav className="flex flex-1 flex-col gap-6 px-3 pb-6" aria-label="Desk">
          {groups.map((group) => (
            <div key={group.label} className="flex flex-col gap-1">
              <p className="px-3 font-body text-label-sm uppercase tracking-wider text-outline">{group.label}</p>
              {group.items.map((item) => (
                <RailLink
                  key={item.href}
                  item={item}
                  active={isActive(pathname, item)}
                  placedCount={placedCount}
                  lowStockCount={lowStockCount}
                />
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="desk-chrome-print-hide sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-outline-variant/70 bg-surface/95 px-4 py-3 backdrop-blur print:hidden md:px-6">
          <div className="flex items-baseline gap-3">
            <p className="font-display text-title text-primary lg:hidden">Earthhitta</p>
            <h1 className="font-display text-headline-sm text-primary">{title}</h1>
          </div>
          <div className="w-full min-w-0 sm:max-w-md sm:flex-1">
            <Suspense fallback={<input disabled aria-label="Search" placeholder="Search" className={searchClass} />}>
              <DeskSearch />
            </Suspense>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <div className="text-right">
              <p className="font-body text-body text-primary">{profile.full_name || profile.email}</p>
              {profile.full_name ? (
                <p className="font-body text-label-sm text-on-surface-variant">{profile.email}</p>
              ) : null}
            </div>
            <form action={signOut}>
              <button type="submit" className={quietButton}>
                Sign out
              </button>
            </form>
          </div>
        </header>
        <nav className="desk-chrome-print-hide flex gap-2 overflow-x-auto border-b border-outline-variant/70 px-4 py-3 print:hidden lg:hidden" aria-label="Desk">
          {groups.flatMap((group) => group.items).map((item) => (
            <RailLink
              key={item.href}
              item={item}
              active={isActive(pathname, item)}
              placedCount={placedCount}
              lowStockCount={lowStockCount}
              compact
            />
          ))}
        </nav>
        <div className="px-4 py-6 md:px-6 print:px-0 print:py-0">{children}</div>
      </div>
    </div>
  );
}

function RailLink({
  item,
  active,
  placedCount,
  lowStockCount,
  compact = false,
}: {
  item: NavItem;
  active: boolean;
  placedCount: number;
  lowStockCount: number;
  compact?: boolean;
}) {
  const badgeValue =
    item.badge === "placed" ? placedCount : item.badge === "lowStock" && lowStockCount > 0 ? lowStockCount : null;

  return (
    <Link
      href={item.badge === "lowStock" && lowStockCount > 0 ? "/admin/products?stock=low" : item.href}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-2 rounded-[0.125rem] font-body text-body ${
        compact ? "shrink-0 px-3 py-2" : "px-3 py-2"
      } ${active ? "bg-primary text-on-primary" : "text-primary hover:bg-surface-container"}`}
    >
      <Icon name={item.icon} className="text-[1.25rem]" />
      <span>{item.label}</span>
      {badgeValue !== null ? (
        <span
          className={`ml-auto rounded-full px-2 py-0.5 font-body text-label-sm tabular-nums ${
            active ? "bg-surface text-primary" : "bg-primary text-on-primary"
          }`}
        >
          {badgeValue}
        </span>
      ) : null}
    </Link>
  );
}

function DeskSearch() {
  const pathname = usePathname();
  const params = useSearchParams();
  const placeholder = searchPlaceholders[pathname];

  if (!placeholder) {
    return <input disabled aria-label="Search" placeholder="Open a list to search" className={searchClass} />;
  }

  const hidden = [...params.entries()].filter(([key]) => key !== "q" && key !== "notice");
  return (
    <form
      key={`${pathname}?${params.toString()}`}
      action={pathname}
      method="get"
      role="search"
      className="flex w-full items-center gap-2"
    >
      {hidden.map(([key, value]) => (
        <input key={`${key}=${value}`} type="hidden" name={key} value={value} />
      ))}
      <label className="sr-only" htmlFor="desk-search">
        Search
      </label>
      <input
        id="desk-search"
        name="q"
        defaultValue={params.get("q") ?? ""}
        placeholder={placeholder}
        className={searchClass}
      />
      <button className={quietButton}>Search</button>
    </form>
  );
}
