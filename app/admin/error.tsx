"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { primaryButton, quietButton } from "@/components/ui/forms";

const sectionTitles: { title: string; test: (pathname: string) => boolean }[] = [
  { title: "Customers", test: (pathname) => pathname.startsWith("/admin/customers") },
  { title: "Formulations", test: (pathname) => pathname.startsWith("/admin/products") },
  { title: "Orders", test: (pathname) => pathname.startsWith("/admin/orders") },
  { title: "Delivery", test: (pathname) => pathname.startsWith("/admin/operations") },
  { title: "Reviews", test: (pathname) => pathname.startsWith("/admin/reviews") },
  { title: "Collections", test: (pathname) => pathname.startsWith("/admin/collections") },
  { title: "Journal", test: (pathname) => pathname.startsWith("/admin/journal") },
  { title: "Search", test: (pathname) => pathname.startsWith("/admin/seo") },
  { title: "Settings", test: (pathname) => pathname.startsWith("/admin/settings") },
  { title: "Dashboard", test: (pathname) => pathname === "/admin" || pathname === "/admin/" },
];

function deskSection(pathname: string): string {
  return sectionTitles.find((item) => item.test(pathname))?.title ?? "Desk";
}

interface AdminErrorProps {
  error: unknown;
  retry: () => void;
  reset?: () => void;
}

export default function AdminError({ error, retry, reset }: AdminErrorProps) {
  const pathname = usePathname() ?? "/admin";
  const section = deskSection(pathname);
  const recover = typeof retry === "function" ? retry : reset;

  useEffect(() => {
    const digest =
      error instanceof Error && "digest" in error
        ? String((error as Error & { digest?: string }).digest ?? "")
        : "";
    console.error("[admin]", digest || "desk error");
  }, [error]);

  return (
    <div className="flex flex-col gap-4 py-6" role="alert">
      <p className="font-body text-label-sm uppercase tracking-wider text-secondary">Apothecary desk</p>
      <h2 className="font-display text-headline-sm text-primary">{section} could not load</h2>
      <p className="max-w-xl font-body text-body text-on-surface-variant">
        This desk section hit a problem. Try again, or return to the dashboard. No internal details are shown
        here.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {recover ? (
          <button type="button" onClick={recover} className={primaryButton}>
            Try again
          </button>
        ) : null}
        <Link href="/admin" className={quietButton}>
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
