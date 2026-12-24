// feature: storefront-a11y
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, test } from "node:test";
import {
  MAIN_CONTENT_ID,
  addToBagLabel,
  addressEditLabel,
  addressRemoveLabel,
  addressSetDefaultLabel,
  cancelOrderLabel,
  cartQtyDecrementLabel,
  cartQtyIncrementLabel,
  cartRemoveItemLabel,
  closeNavMenuLabel,
  openNavMenuLabel,
  orderDetailLinkLabel,
  paginationNextLabel,
  paginationPageLabel,
  paginationPreviousLabel,
  payAgainLabel,
  productCardLinkLabel,
  promoApplyLabel,
  promoRemoveLabel,
  skipToContentLabel,
  wishlistRemoveLabel,
  wishlistToggleLabel,
} from "../../lib/storefront-a11y.ts";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestGlobal = {
  __featureStubControl?: FeatureStubControl;
};

function featureGlobal(): FeatureTestGlobal {
  return globalThis as FeatureTestGlobal;
}

async function disableStubs() {
  const control = featureGlobal().__featureStubControl;
  if (control) {
    await control.disable();
  }
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

afterEach(async () => {
  await disableStubs();
});

// --- 1. Constants + static labels --------------------------------------------

test("MAIN_CONTENT_ID and static nav/skip/promo labels are stable storefront strings", () => {
  assert.equal(MAIN_CONTENT_ID, "main-content");
  assert.equal(skipToContentLabel(), "Skip to main content");
  assert.equal(openNavMenuLabel(), "Open navigation menu");
  assert.equal(closeNavMenuLabel(), "Close navigation menu");
  assert.equal(promoApplyLabel(), "Apply promo code");
});

// --- 2. Cart quantity / remove labels ----------------------------------------

test("cart qty and remove labels name the product", () => {
  assert.equal(cartQtyDecrementLabel("Kumkumadi"), "Decrease quantity of Kumkumadi");
  assert.equal(cartQtyIncrementLabel("Night Oil"), "Increase quantity of Night Oil");
  assert.equal(cartRemoveItemLabel("Neem Soap"), "Remove Neem Soap from bag");
});

// --- 3. Wishlist toggle + remove (saved/unsaved, named/blank/whitespace) -----

test("wishlistToggleLabel covers saved and unsaved with named blank and whitespace names", () => {
  assert.equal(wishlistToggleLabel("Kumkumadi", false), "Save for later: Kumkumadi");
  assert.equal(wishlistToggleLabel("  Night Oil  ", false), "Save for later: Night Oil");
  assert.equal(wishlistToggleLabel("", false), "Save for later");
  assert.equal(wishlistToggleLabel("   ", false), "Save for later");

  assert.equal(wishlistToggleLabel("Kumkumadi", true), "Remove from saved items: Kumkumadi");
  assert.equal(wishlistToggleLabel("  Night Oil  ", true), "Remove from saved items: Night Oil");
  assert.equal(wishlistToggleLabel("", true), "Remove from saved items");
  assert.equal(wishlistToggleLabel("   ", true), "Remove from saved items");
});

test("wishlistRemoveLabel trims named products and falls back for blank or whitespace", () => {
  assert.equal(wishlistRemoveLabel("Kumkumadi"), "Remove from saved items: Kumkumadi");
  assert.equal(wishlistRemoveLabel("  Night Oil  "), "Remove from saved items: Night Oil");
  assert.equal(wishlistRemoveLabel(""), "Remove from saved items");
  assert.equal(wishlistRemoveLabel("   "), "Remove from saved items");
});

// --- 4. Product / bag / pagination labels ------------------------------------

test("product card and add-to-bag labels name the formulation", () => {
  assert.equal(productCardLinkLabel("Kumkumadi"), "View Kumkumadi");
  assert.equal(addToBagLabel("Night Oil"), "Add Night Oil to bag");
});

test("pagination labels encode page numbers", () => {
  assert.equal(paginationPageLabel(2, 5), "Page 2 of 5");
  assert.equal(paginationPreviousLabel(1), "Go to page 1");
  assert.equal(paginationNextLabel(3), "Go to page 3");
});

// --- 5. Address / order / promo / pay-again labels ---------------------------

test("address action labels name the address", () => {
  assert.equal(
    addressSetDefaultLabel("Home"),
    "Set Home as default delivery address",
  );
  assert.equal(addressEditLabel("Office"), "Edit address Office");
  assert.equal(addressRemoveLabel("Parents"), "Remove address Parents");
});

test("order cancel pay-again detail and promo remove labels include refs", () => {
  assert.equal(cancelOrderLabel("a1b2c3d4"), "Cancel order a1b2c3d4");
  assert.equal(payAgainLabel("deadbeef"), "Pay again for order deadbeef");
  assert.equal(orderDetailLinkLabel("cafe1234"), "View order cafe1234");
  assert.equal(promoRemoveLabel("WELCOME10"), "Remove promo code WELCOME10");
});

// --- 6. Skip link + main landmark --------------------------------------------

test("site chrome skip link targets MAIN_CONTENT_ID and store frame exposes main landmark", () => {
  const chrome = readRepo("components/storefront/site-chrome.tsx");
  const frame = readRepo("components/storefront/store-frame.tsx");
  const a11y = readRepo("lib/storefront-a11y.ts");

  assert.match(a11y, /export const MAIN_CONTENT_ID = ["']main-content["']/);
  assert.match(chrome, /from ["']@\/lib\/storefront-a11y["']/);
  assert.match(chrome, /MAIN_CONTENT_ID/);
  assert.match(chrome, /skipToContentLabel/);
  assert.match(chrome, /href=\{`#\$\{MAIN_CONTENT_ID\}`\}/);
  assert.match(chrome, /className=["']storefront-skip-link["']/);
  assert.match(chrome, /\{skipToContentLabel\(\)\}/);

  assert.match(frame, /from ["']@\/lib\/storefront-a11y["']/);
  assert.match(frame, /MAIN_CONTENT_ID/);
  assert.match(frame, /<main id=\{MAIN_CONTENT_ID\}/);
  assert.match(frame, /tabIndex=\{-1\}/);
});

// --- 7. Focus-visible rings in globals.css -----------------------------------

test("globals.css defines :focus-visible rings for storefront interactive controls", () => {
  const css = readRepo("app/globals.css");

  assert.match(css, /:focus-visible/);
  assert.match(css, /outline:\s*2px\s+solid\s+var\(--color-primary\)/);
  assert.match(css, /outline-offset:\s*2px/);
  assert.match(css, /:focus:not\(:focus-visible\)/);
  assert.match(css, /\.storefront-skip-link/);
  assert.match(css, /\.storefront-skip-link:focus/);
});

// --- 8. Nav drawer focus trap, Escape, return focus, aria labels -------------

test("nav drawer traps Tab focus, closes on Escape, restores opener focus, and wires open/close labels", () => {
  const chrome = readRepo("components/storefront/site-chrome.tsx");

  assert.match(chrome, /openNavMenuLabel/);
  assert.match(chrome, /closeNavMenuLabel/);
  assert.match(chrome, /aria-label=\{openNavMenuLabel\(\)\}/);
  assert.match(chrome, /aria-label=\{closeNavMenuLabel\(\)\}/);
  assert.match(chrome, /aria-expanded=\{open\}/);
  assert.match(chrome, /aria-controls=["']store-navigation["']/);
  assert.match(chrome, /role=["']dialog["']/);
  assert.match(chrome, /aria-modal=\{open\}/);

  assert.match(chrome, /event\.key === ["']Escape["']/);
  assert.match(chrome, /setOpen\(false\)/);
  assert.match(chrome, /event\.key !== ["']Tab["']/);
  assert.match(chrome, /focusableElements\(drawer\)/);
  assert.match(chrome, /event\.shiftKey && document\.activeElement === first/);
  assert.match(chrome, /!event\.shiftKey && document\.activeElement === last/);
  assert.match(chrome, /menuButtonRef/);
  assert.match(chrome, /closeButtonRef/);
  assert.match(chrome, /restore\?\.focus\?\.\(\)/);
  assert.match(chrome, /closeButtonRef\.current\?\.focus\(\)/);
});

// --- 9. useId on newsletter, inquiry, and review forms -----------------------

test("newsletter inquiry and review forms use useId for field ids without hardcoded duplicates", () => {
  const newsletter = readRepo("components/storefront/newsletter-form.tsx");
  const inquiry = readRepo("components/storefront/inquiry-form.tsx");
  const review = readRepo("components/storefront/review-form.tsx");

  assert.match(newsletter, /useId\(/);
  assert.match(newsletter, /const emailId = useId\(\)/);
  assert.match(newsletter, /const statusId = useId\(\)/);
  assert.match(newsletter, /htmlFor=\{emailId\}/);
  assert.match(newsletter, /id=\{emailId\}/);
  assert.match(newsletter, /id=\{statusId\}/);
  assert.equal(/id=["'][a-zA-Z0-9_-]+["']/.test(newsletter), false);

  assert.match(inquiry, /useId\(/);
  assert.match(inquiry, /const messageId = useId\(\)/);
  assert.match(inquiry, /const statusId = useId\(\)/);
  assert.match(inquiry, /htmlFor=\{messageId\}/);
  assert.match(inquiry, /id=\{messageId\}/);
  assert.match(inquiry, /id=\{statusId\}/);
  assert.equal(/id=["'][a-zA-Z0-9_-]+["']/.test(inquiry), false);

  assert.match(review, /useId\(/);
  assert.match(review, /const ratingId = useId\(\)/);
  assert.match(review, /const bodyId = useId\(\)/);
  assert.match(review, /const statusId = useId\(\)/);
  assert.match(review, /htmlFor=\{ratingId\}/);
  assert.match(review, /id=\{ratingId\}/);
  assert.match(review, /htmlFor=\{bodyId\}/);
  assert.match(review, /id=\{bodyId\}/);
  assert.match(review, /id=\{statusId\}/);
  assert.equal(/id=["'][a-zA-Z0-9_-]+["']/.test(review), false);
});

// --- 10. Wrapping mobile account nav + helper wiring -------------------------

test("account nav wraps on small screens instead of horizontal overflow clipping", () => {
  const nav = readRepo("components/account/account-nav.tsx");
  assert.match(nav, /flex flex-wrap gap-2/);
  assert.match(nav, /lg:flex-col/);
  assert.equal(nav.includes("overflow-x-auto"), false);
});

test("cart wishlist product pagination address order and promo controls wire storefront-a11y helpers", () => {
  const cart = readRepo("components/storefront/cart-editor.tsx");
  const wishlistButton = readRepo("components/storefront/wishlist-button.tsx");
  const wishlistPage = readRepo("app/account/wishlist/page.tsx");
  const addButton = readRepo("components/storefront/add-button.tsx");
  const productGrid = readRepo("components/storefront/product-grid.tsx");
  const shop = readRepo("app/shop/page.tsx");
  const addresses = readRepo("app/account/addresses/page.tsx");
  const cancelOrder = readRepo("components/storefront/cancel-order.tsx");
  const payAgain = readRepo("components/account/pay-again-button.tsx");
  const orderCard = readRepo("components/account/order-card.tsx");
  const checkout = readRepo("components/storefront/checkout-form.tsx");

  assert.match(cart, /from ["']@\/lib\/storefront-a11y["']/);
  assert.match(cart, /aria-label=\{cartQtyDecrementLabel\(line\.name\)\}/);
  assert.match(cart, /aria-label=\{cartQtyIncrementLabel\(line\.name\)\}/);
  assert.match(cart, /aria-label=\{cartRemoveItemLabel\(line\.name\)\}/);
  assert.match(cart, /aria-label=\{productCardLinkLabel\(line\.name\)\}/);

  assert.match(wishlistButton, /wishlistToggleLabel\(productName, saved\)/);
  assert.match(wishlistPage, /aria-label=\{wishlistRemoveLabel\(item\.name\)\}/);
  assert.match(wishlistPage, /aria-label=\{productCardLinkLabel\(item\.name\)\}/);

  assert.match(addButton, /aria-label=\{addToBagLabel\(named\)\}/);
  assert.match(addButton, /aria-label=\{cartQtyDecrementLabel\(named\)\}/);
  assert.match(addButton, /aria-label=\{cartQtyIncrementLabel\(named\)\}/);
  assert.match(productGrid, /aria-label=\{addToBagLabel\(product\.name\)\}/);
  assert.match(productGrid, /aria-label=\{productCardLinkLabel\(product\.name\)\}/);

  assert.match(shop, /aria-label=\{paginationPreviousLabel\(currentPage - 1\)\}/);
  assert.match(shop, /aria-label=\{paginationNextLabel\(currentPage \+ 1\)\}/);
  assert.match(shop, /paginationPageLabel\(currentPage, pages\)/);
  assert.match(shop, /aria-label=\{productCardLinkLabel\(product\.name\)\}/);

  assert.match(addresses, /aria-label=\{addressSetDefaultLabel\(address\.label\)\}/);
  assert.match(addresses, /aria-label=\{addressEditLabel\(address\.label\)\}/);
  assert.match(addresses, /aria-label=\{addressRemoveLabel\(address\.label\)\}/);

  assert.match(cancelOrder, /aria-label=\{cancelOrderLabel\(ref\)\}/);
  assert.match(payAgain, /aria-label=\{payAgainLabel\(/);
  assert.match(orderCard, /aria-label=\{orderDetailLinkLabel\(/);

  assert.match(checkout, /aria-label=\{promoApplyLabel\(\)\}/);
  assert.match(checkout, /aria-label=\{promoRemoveLabel\(liveQuote\.discountCode\)\}/);
});
