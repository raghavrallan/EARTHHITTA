import type { NavLink } from "@/lib/types";

export const storeNavigation: NavLink[] = [
  { label: "Home", href: "/", tone: "display" },
  { label: "Shop All", href: "/shop", tone: "display" },
  { label: "Herbal Teas", href: "/shop/teas", tone: "display" },
  { label: "Face Oils & Ubtans", href: "/shop/face-oils-ubtans", tone: "display" },
  { label: "Hair & Lip Care", href: "/shop/hair-lip", tone: "display" },
  { label: "Our Story", href: "/story", tone: "quiet" },
  { label: "Ingredients", href: "/ingredients", tone: "quiet" },
  { label: "Journal", href: "/journal", tone: "quiet" },
  { label: "Contact", href: "/#sanctuary", tone: "quiet" },
];

export const wisdomLinks = [
  { label: "Our Story", href: "/story" },
  { label: "Ingredients", href: "/ingredients" },
  { label: "Journal", href: "/journal" },
  { label: "Shipping & Returns", href: "/pages/shipping" },
];

export const policyLinks = [
  { label: "Shipping & Returns", href: "/pages/shipping" },
  { label: "Questions", href: "/pages/faq" },
  { label: "Privacy", href: "/pages/privacy" },
  { label: "Terms of Ritual", href: "/pages/terms" },
];

export function safeNext(value: unknown, fallback = "/account"): string {
  if (typeof value !== "string") {
    return fallback;
  }
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  return value;
}
