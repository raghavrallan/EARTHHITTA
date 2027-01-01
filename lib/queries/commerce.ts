import { cache } from "react";
import { getAuthUser, getSessionUserId } from "@/lib/auth";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";

export interface Quote {
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  itemCount: number;
}

export interface CartLine {
  id: string;
  quantity: number;
  productId: string;
  slug: string;
  name: string;
  priceCents: number;
  /** True when the product is still published for sale. */
  published: boolean;
  /** Live shelf units (not zeroed for unpublished — callers use `published`). */
  stock: number;
  image: string;
  imageAlt: string;
}

export interface ShippingRule {
  thresholdCents: number;
  flatCents: number;
}

const emptyQuote: Quote = {
  subtotalCents: 0,
  shippingCents: 0,
  taxCents: 0,
  totalCents: 0,
  itemCount: 0,
};

export const getCartCount = cache(async (): Promise<number> => {
  const user = await getAuthUser();
  if (!user) {
    return 0;
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("carts")
    .select("cart_items(quantity)")
    .eq("user_id", user.id)
    .maybeSingle();

  const items = (data?.cart_items ?? []) as { quantity: number }[];
  return items.reduce((sum, item) => sum + item.quantity, 0);
});

/** Bag count via session id + RLS — no auth.getUser(). */
export async function getCartCountFromSession(): Promise<number> {
  const userId = await getSessionUserId();
  if (!userId) {
    return 0;
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("carts")
    .select("cart_items(quantity)")
    .eq("user_id", userId)
    .maybeSingle();
  const items = (data?.cart_items ?? []) as { quantity: number }[];
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export const getCart = cache(async (): Promise<{ lines: CartLine[]; quote: Quote }> => {
  const user = await getAuthUser();
  if (!user) {
    return { lines: [], quote: emptyQuote };
  }

  const supabase = await createClient();
  const { data: cart } = await supabase
    .from("carts")
    .select("id, cart_items(id, quantity, products(id, slug, name, price_cents, stock, image_url, image_alt, published))")
    .eq("user_id", user.id)
    .maybeSingle();

  return quoteCart(supabase, cart);
});

/**
 * Cart via cookie session id + RLS. No auth.getUser() — for page segments that
 * cannot share the chrome React cache() scope. Empty bag when signed out.
 */
export async function getCartFromSession(): Promise<{ lines: CartLine[]; quote: Quote }> {
  const userId = await getSessionUserId();
  if (!userId) {
    return { lines: [], quote: emptyQuote };
  }

  const supabase = await createClient();
  const { data: cart } = await supabase
    .from("carts")
    .select("id, cart_items(id, quantity, products(id, slug, name, price_cents, stock, image_url, image_alt, published))")
    .eq("user_id", userId)
    .maybeSingle();

  return quoteCart(supabase, cart);
}

type CartProduct = {
  id: string;
  slug: string;
  name: string;
  price_cents: number;
  stock: number;
  image_url: string;
  image_alt: string;
  published: boolean;
};

function mapCartRows(cart: { cart_items?: unknown } | null): CartLine[] {
  const rawItems = (cart?.cart_items ?? []) as {
    id: string;
    quantity: number;
    products: CartProduct | CartProduct[] | null;
  }[];

  return rawItems.map((item) => {
    const product = Array.isArray(item.products) ? item.products[0] : item.products;
    if (!product) {
      return {
        id: item.id,
        quantity: item.quantity,
        productId: "",
        slug: "",
        name: "Unknown product",
        priceCents: 0,
        published: false,
        stock: 0,
        image: "",
        imageAlt: "",
      };
    }
    return {
      id: item.id,
      quantity: item.quantity,
      productId: product.id,
      slug: product.slug,
      name: product.name,
      priceCents: product.price_cents,
      published: product.published === true,
      stock: product.stock,
      image: product.image_url,
      imageAlt: product.image_alt,
    };
  });
}

async function quoteCart(
  supabase: Awaited<ReturnType<typeof createClient>>,
  cart: { cart_items?: unknown } | null,
): Promise<{ lines: CartLine[]; quote: Quote }> {
  const lines = mapCartRows(cart);
  const { data: quoteRows, error } = await supabase.rpc("cart_quote");
  if (error || !quoteRows?.[0]) {
    return { lines, quote: emptyQuote };
  }

  const quote = quoteRows[0];
  return {
    lines,
    quote: {
      subtotalCents: quote.subtotal_cents,
      shippingCents: quote.shipping_cents,
      taxCents: quote.tax_cents,
      totalCents: quote.total_cents,
      itemCount: quote.item_count,
    },
  };
}

/**
 * Public shipping thresholds for bag chrome.
 * Kept uncached (same module as session cart). Checkout totals still come from
 * live `quote_amounts` / `place_order` — never treat this as money authority.
 */
export async function getShippingRule(): Promise<ShippingRule> {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("store_settings")
    .select("free_shipping_threshold_cents, shipping_cents")
    .eq("id", 1)
    .single();
  if (error || !data) {
    throw new Error(error?.message ?? "Shop settings are missing.");
  }
  const row = data as { free_shipping_threshold_cents: number; shipping_cents: number };
  return {
    thresholdCents: row.free_shipping_threshold_cents,
    flatCents: row.shipping_cents,
  };
}
