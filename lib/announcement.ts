import { formatMoney } from "@/lib/money";

/** Placeholder in `store_settings.announcement` for the live minimum order. */
export const MINIMUM_ORDER_TOKEN = "{{minimum_order}}";

/**
 * Resolves announcement copy for the storefront chrome.
 * When the template includes `{{minimum_order}}`, the amount comes from
 * `store_settings.minimum_order_cents` — never a hardcoded rupee value.
 * Empty or missing settings leave the chrome readable.
 */
export function formatAnnouncement(
  announcement: string | null | undefined,
  minimumOrderCents: number | null | undefined,
): string {
  const text = (announcement ?? "").trim();
  if (!text) {
    return "";
  }
  if (!text.includes(MINIMUM_ORDER_TOKEN)) {
    return text;
  }
  if (
    minimumOrderCents == null ||
    !Number.isFinite(minimumOrderCents) ||
    minimumOrderCents < 0
  ) {
    return text
      .replaceAll(MINIMUM_ORDER_TOKEN, "")
      .replace(/\s{2,}/g, " ")
      .replace(/\s+([|—–-])/g, " $1")
      .trim();
  }
  return text.replaceAll(MINIMUM_ORDER_TOKEN, formatMoney(minimumOrderCents));
}
