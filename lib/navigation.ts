import type { NavLink } from "@/lib/types";
import { sanitizeNextPath } from "@/lib/security-headers";

export const storeNavigation: NavLink[] = [
  { label: "Home", href: "/", tone: "display" },
  { label: "Shop All", href: "/shop", tone: "display" },
  { label: "Herbal Teas", href: "/shop/teas", tone: "display" },
  { label: "Face Oils & Ubtans", href: "/shop/face-oils-ubtans", tone: "display" },
  { label: "Hair & Lip Care", href: "/shop/hair-lip", tone: "display" },
  { label: "Our Story", href: "/story", tone: "quiet" },
  { label: "Ingredients", href: "/ingredients", tone: "quiet" },
  { label: "Journal", href: "/journal", tone: "quiet" },
  { label: "Contact", href: "/contact", tone: "quiet" },
];

export const wisdomLinks = [
  { label: "Our Story", href: "/story" },
  { label: "Ingredients", href: "/ingredients" },
  { label: "Journal", href: "/journal" },
  { label: "Contact", href: "/contact" },
  { label: "Shipping & Returns", href: "/pages/shipping" },
];

export const policyLinks = [
  { label: "Shipping & Returns", href: "/pages/shipping" },
  { label: "Questions", href: "/pages/faq" },
  { label: "Privacy", href: "/pages/privacy" },
  { label: "Terms of Ritual", href: "/pages/terms" },
];

/**
 * Post-login / post-auth redirect sanitizer. Delegates to
 * `sanitizeNextPath` in lib/security-headers.ts (canonical allow-list).
 */
export function safeNext(value: unknown, fallback = "/account"): string {
  return sanitizeNextPath(value, fallback);
}

const policySlugs = new Set(policyLinks.map((link) => link.href.slice("/pages/".length)));

export function isPolicySlug(slug: string): boolean {
  return policySlugs.has(slug);
}

export function requiresSession(pathname: string): boolean {
  return (
    pathname.startsWith("/account") ||
    pathname.startsWith("/checkout") ||
    pathname.startsWith("/cart") ||
    pathname.startsWith("/admin")
  );
}

export function adminPath(pathname: string): boolean {
  return pathname.startsWith("/admin");
}

export function loginPath(nextPath: string): string {
  return `/login?next=${encodeURIComponent(nextPath)}`;
}

export function profileEntry(profile: unknown, nextPath: string): string | null {
  if (!profile) {
    return loginPath(nextPath);
  }
  return null;
}

export function adminEntry(profile: { role: string } | null): string | null {
  if (!profile) {
    return "/login?next=/admin";
  }
  if (profile.role !== "admin") {
    return "/account";
  }
  return null;
}

export function roleMayEnterDesk(role: string | null | undefined): boolean {
  return role === "admin";
}

export function assignedRole(value: unknown): "admin" | "customer" {
  return value === "admin" ? "admin" : "customer";
}
