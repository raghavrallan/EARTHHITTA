/** Pure storefront accessibility label helpers (PR 3G.3). No I/O. */

export const MAIN_CONTENT_ID = "main-content";

export function skipToContentLabel(): string {
  return "Skip to main content";
}

export function openNavMenuLabel(): string {
  return "Open navigation menu";
}

export function closeNavMenuLabel(): string {
  return "Close navigation menu";
}

export function cartQtyDecrementLabel(productName: string): string {
  return `Decrease quantity of ${productName}`;
}

export function cartQtyIncrementLabel(productName: string): string {
  return `Increase quantity of ${productName}`;
}

export function cartRemoveItemLabel(productName: string): string {
  return `Remove ${productName} from bag`;
}

export function wishlistToggleLabel(productName: string, saved: boolean): string {
  const name = productName.trim();
  if (saved) {
    return name ? `Remove from saved items: ${name}` : "Remove from saved items";
  }
  return name ? `Save for later: ${name}` : "Save for later";
}

export function wishlistRemoveLabel(productName: string): string {
  const name = productName.trim();
  return name ? `Remove from saved items: ${name}` : "Remove from saved items";
}

export function productCardLinkLabel(productName: string): string {
  return `View ${productName}`;
}

export function addToBagLabel(productName: string): string {
  return `Add ${productName} to bag`;
}

export function paginationPageLabel(page: number, totalPages: number): string {
  return `Page ${page} of ${totalPages}`;
}

export function paginationPreviousLabel(page: number): string {
  return `Go to page ${page}`;
}

export function paginationNextLabel(page: number): string {
  return `Go to page ${page}`;
}

export function addressSetDefaultLabel(addressLabel: string): string {
  return `Set ${addressLabel} as default delivery address`;
}

export function addressEditLabel(addressLabel: string): string {
  return `Edit address ${addressLabel}`;
}

export function addressRemoveLabel(addressLabel: string): string {
  return `Remove address ${addressLabel}`;
}

export function cancelOrderLabel(orderRef: string): string {
  return `Cancel order ${orderRef}`;
}

export function payAgainLabel(orderRef: string): string {
  return `Pay again for order ${orderRef}`;
}

export function promoApplyLabel(): string {
  return "Apply promo code";
}

export function promoRemoveLabel(code: string): string {
  return `Remove promo code ${code}`;
}

export function orderDetailLinkLabel(orderRef: string): string {
  return `View order ${orderRef}`;
}
