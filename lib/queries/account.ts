import {
  awaitingPayment,
  orderFigures,
  type AccountOrderReturnWindow,
  type AccountShipmentTracking,
} from "@/lib/account";
import { createClient } from "@/lib/supabase/server";

export { awaitingPayment, orderFigures };
export type { AccountOrderReturnWindow, AccountShipmentTracking };

export interface AccountOrderItem {
  name: string;
  quantity: number;
  unitPriceCents: number;
  slug: string | null;
  image: string | null;
  imageAlt: string | null;
  summary: string | null;
}

export interface AccountOrder {
  id: string;
  status: "placed" | "fulfilled" | "cancelled" | "expired";
  totalCents: number;
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  createdAt: string;
  fullName: string;
  line1: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
  phone: string | null;
  paymentStatus: "unpaid" | "paid" | "failed";
  /** Set when expire_stale_orders releases unpaid/failed stock. */
  expiredAt: string | null;
  /** Razorpay order id when checkout stamped one (may be null before first open). */
  razorpayOrderId: string | null;
  /** Set when an admin confirms a post-ship return via mark_order_returned. */
  returnedAt: string | null;
  awaitingRazorpay: boolean;
  items: AccountOrderItem[];
  /** Status, courier, awb only — from get_own_order_shipment (never last_error / label_url). */
  shipment: AccountShipmentTracking | null;
}

interface RawProduct {
  slug: string;
  image_url: string;
  image_alt: string;
  summary: string;
}

interface RawItem {
  name: string;
  quantity: number;
  unit_price_cents: number;
  products: RawProduct | RawProduct[] | null;
}

interface RawOrder {
  id: string;
  status: AccountOrder["status"];
  total_cents: number;
  subtotal_cents: number;
  shipping_cents: number;
  tax_cents: number;
  created_at: string;
  full_name: string;
  line1: string;
  city: string;
  region: string;
  postal_code: string;
  country: string;
  phone: string | null;
  payment_status: AccountOrder["paymentStatus"];
  expired_at: string | null;
  returned_at: string | null;
  razorpay_order_id: string | null;
  order_items: RawItem[] | null;
}

const orderSelect =
  "id, status, total_cents, subtotal_cents, shipping_cents, tax_cents, created_at, full_name, line1, city, region, postal_code, country, phone, payment_status, expired_at, returned_at, razorpay_order_id, order_items(name, quantity, unit_price_cents, products(slug, image_url, image_alt, summary))";

function firstProduct(value: RawItem["products"]): RawProduct | null {
  if (!value) {
    return null;
  }
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function mapOrder(row: RawOrder, shipment: AccountShipmentTracking | null = null): AccountOrder {
  return {
    id: row.id,
    status: row.status,
    totalCents: row.total_cents,
    subtotalCents: row.subtotal_cents,
    shippingCents: row.shipping_cents,
    taxCents: row.tax_cents,
    createdAt: row.created_at,
    fullName: row.full_name,
    line1: row.line1,
    city: row.city,
    region: row.region,
    postalCode: row.postal_code,
    country: row.country,
    phone: row.phone,
    paymentStatus: row.payment_status,
    expiredAt: row.expired_at ?? null,
    razorpayOrderId: row.razorpay_order_id ?? null,
    returnedAt: row.returned_at ?? null,
    awaitingRazorpay: awaitingPayment(row.payment_status, row.razorpay_order_id),
    items: (row.order_items ?? []).map((item) => {
      const product = firstProduct(item.products);
      return {
        name: item.name,
        quantity: item.quantity,
        unitPriceCents: item.unit_price_cents,
        slug: product?.slug ?? null,
        image: product?.image_url ?? null,
        imageAlt: product?.image_alt ?? null,
        summary: product?.summary ?? null,
      };
    }),
    shipment,
  };
}

async function fetchOwnOrderShipment(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orderId: string,
): Promise<AccountShipmentTracking | null> {
  const { data, error } = await supabase.rpc("get_own_order_shipment", { p_order: orderId }).maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  if (!data) {
    return null;
  }
  const row = data as {
    status: string;
    courier: string | null;
    awb: string | null;
  };
  return {
    status: row.status,
    courier: row.courier ?? null,
    awb: row.awb ?? null,
  };
}

export async function listAccountOrders(userId: string): Promise<AccountOrder[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select(orderSelect)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  const rows = (data ?? []) as RawOrder[];
  // Parallel batch of per-order get_own_order_shipment RPCs on the caller's
  // session client (never service role). No new RPC.
  const shipments = await Promise.all(rows.map((row) => fetchOwnOrderShipment(supabase, row.id)));
  return rows.map((row, index) => mapOrder(row, shipments[index] ?? null));
}

/**
 * Owner orders via the cookie session only (RLS). No auth.getUser() — for page
 * segments under a layout that already called requireProfile(), so React cache()
 * scopes under Cache Components do not pay a second getUser.
 */
export async function listAccountOrdersFromSession(): Promise<AccountOrder[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select(orderSelect)
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  const rows = (data ?? []) as RawOrder[];
  const shipments = await Promise.all(rows.map((row) => fetchOwnOrderShipment(supabase, row.id)));
  return rows.map((row, index) => mapOrder(row, shipments[index] ?? null));
}

export async function getAccountOrder(userId: string, orderId: string): Promise<AccountOrder | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select(orderSelect)
    .eq("user_id", userId)
    .eq("id", orderId)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  if (!data) {
    return null;
  }
  const shipment = await fetchOwnOrderShipment(supabase, orderId);
  return mapOrder(data as RawOrder, shipment);
}

/** Single order via session RLS — no auth.getUser(). */
export async function getAccountOrderFromSession(orderId: string): Promise<AccountOrder | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select(orderSelect)
    .eq("id", orderId)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  if (!data) {
    return null;
  }
  const shipment = await fetchOwnOrderShipment(supabase, orderId);
  return mapOrder(data as RawOrder, shipment);
}

export interface AccountReview {
  id: string;
  rating: number;
  body: string;
  createdAt: string;
  productName: string;
  productSlug: string | null;
}

export async function listAccountReviews(userId: string): Promise<AccountReview[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("product_reviews")
    .select("id, rating, body, created_at, products(name, slug)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []).map((row) => {
    const product = Array.isArray(row.products) ? row.products[0] : row.products;
    return {
      id: row.id,
      rating: row.rating,
      body: row.body,
      createdAt: row.created_at,
      productName: product?.name ?? "Formulation",
      productSlug: product?.slug ?? null,
    };
  });
}

/** Own reviews via session RLS — no auth.getUser(). */
export async function listAccountReviewsFromSession(): Promise<AccountReview[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("product_reviews")
    .select("id, rating, body, created_at, products(name, slug)")
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []).map((row) => {
    const product = Array.isArray(row.products) ? row.products[0] : row.products;
    return {
      id: row.id,
      rating: row.rating,
      body: row.body,
      createdAt: row.created_at,
      productName: product?.name ?? "Formulation",
      productSlug: product?.slug ?? null,
    };
  });
}

export interface CustomerAddress {
  id: string;
  label: string;
  fullName: string;
  line1: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
  phone: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

interface RawCustomerAddress {
  id: string;
  label: string;
  full_name: string;
  line1: string;
  city: string;
  region: string;
  postal_code: string;
  country: string;
  phone: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

function mapCustomerAddress(row: RawCustomerAddress): CustomerAddress {
  return {
    id: row.id,
    label: row.label,
    fullName: row.full_name,
    line1: row.line1,
    city: row.city,
    region: row.region,
    postalCode: row.postal_code,
    country: row.country,
    phone: row.phone,
    isDefault: row.is_default,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Owner-only via RLS; defaults first, then newest. */
export async function listCustomerAddresses(userId: string): Promise<CustomerAddress[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customer_addresses")
    .select(
      "id, label, full_name, line1, city, region, postal_code, country, phone, is_default, created_at, updated_at",
    )
    .eq("user_id", userId)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  return ((data ?? []) as RawCustomerAddress[]).map(mapCustomerAddress);
}

/** Own addresses via session RLS — no auth.getUser(). */
export async function listCustomerAddressesFromSession(): Promise<CustomerAddress[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customer_addresses")
    .select(
      "id, label, full_name, line1, city, region, postal_code, country, phone, is_default, created_at, updated_at",
    )
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  return ((data ?? []) as RawCustomerAddress[]).map(mapCustomerAddress);
}

export interface WishlistItem {
  id: string;
  productId: string;
  createdAt: string;
  name: string;
  slug: string;
  priceCents: number;
  image: string;
  imageAlt: string;
  stock: number;
}

interface RawWishlistProduct {
  id: string;
  name: string;
  slug: string;
  price_cents: number;
  image_url: string;
  image_alt: string;
  stock: number;
  published: boolean;
}

interface RawWishlistItem {
  id: string;
  product_id: string;
  created_at: string;
  products: RawWishlistProduct | RawWishlistProduct[] | null;
}

function firstWishlistProduct(value: RawWishlistItem["products"]): RawWishlistProduct | null {
  if (!value) {
    return null;
  }
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

/**
 * Owner saved wishlist rows joined to products.
 * Unpublished products are excluded on read. Does not touch stock.
 */
export async function listWishlistItems(userId: string): Promise<WishlistItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("wishlist_items")
    .select(
      "id, product_id, created_at, products(id, name, slug, price_cents, image_url, image_alt, stock, published)",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }

  const items: WishlistItem[] = [];
  for (const row of (data ?? []) as RawWishlistItem[]) {
    const product = firstWishlistProduct(row.products);
    if (!product || !product.published) {
      continue;
    }
    items.push({
      id: row.id,
      productId: row.product_id,
      createdAt: row.created_at,
      name: product.name,
      slug: product.slug,
      priceCents: product.price_cents,
      image: product.image_url,
      imageAlt: product.image_alt,
      stock: product.stock,
    });
  }
  return items;
}

/** Own wishlist via session RLS — no auth.getUser(). */
export async function listWishlistItemsFromSession(): Promise<WishlistItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("wishlist_items")
    .select(
      "id, product_id, created_at, products(id, name, slug, price_cents, image_url, image_alt, stock, published)",
    )
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }

  const items: WishlistItem[] = [];
  for (const row of (data ?? []) as RawWishlistItem[]) {
    const product = firstWishlistProduct(row.products);
    if (!product || !product.published) {
      continue;
    }
    items.push({
      id: row.id,
      productId: row.product_id,
      createdAt: row.created_at,
      name: product.name,
      slug: product.slug,
      priceCents: product.price_cents,
      image: product.image_url,
      imageAlt: product.image_alt,
      stock: product.stock,
    });
  }
  return items;
}

/**
 * Owner product id set for heart state on shop / PDP.
 * Empty when signed out or on load failure (never throws into shop/PDP).
 */
export async function listWishlistProductIds(userId: string | null | undefined): Promise<Set<string>> {
  if (!userId) {
    return new Set();
  }
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("wishlist_items")
      .select("product_id")
      .eq("user_id", userId);
    if (error) {
      return new Set();
    }
    return new Set(((data ?? []) as { product_id: string }[]).map((row) => row.product_id));
  } catch {
    return new Set();
  }
}

/** Wishlist product ids via session RLS — no auth.getUser(). Empty when signed out. */
export async function listWishlistProductIdsFromSession(): Promise<Set<string>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("wishlist_items").select("product_id");
    if (error) {
      return new Set();
    }
    return new Set(((data ?? []) as { product_id: string }[]).map((row) => row.product_id));
  } catch {
    return new Set();
  }
}

export interface AccountReturnRequest {
  id: string;
  orderId: string;
  reason: string;
  status: "open" | "approved" | "rejected" | "completed";
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

interface RawReturnRequest {
  id: string;
  order_id: string;
  reason: string;
  status: AccountReturnRequest["status"];
  admin_note: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

function mapReturnRequest(row: RawReturnRequest): AccountReturnRequest {
  return {
    id: row.id,
    orderId: row.order_id,
    reason: row.reason,
    status: row.status,
    adminNote: row.admin_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    resolvedAt: row.resolved_at,
  };
}

/** Owner return requests for one order (newest first). RLS enforces user_id. */
export async function listAccountReturnRequestsForOrder(
  userId: string,
  orderId: string,
): Promise<AccountReturnRequest[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("return_requests")
    .select("id, order_id, reason, status, admin_note, created_at, updated_at, resolved_at")
    .eq("user_id", userId)
    .eq("order_id", orderId)
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  return ((data ?? []) as RawReturnRequest[]).map(mapReturnRequest);
}

/** Own return requests for one order via session RLS — no auth.getUser(). */
export async function listAccountReturnRequestsFromSession(
  orderId: string,
): Promise<AccountReturnRequest[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("return_requests")
    .select("id, order_id, reason, status, admin_note, created_at, updated_at, resolved_at")
    .eq("order_id", orderId)
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  return ((data ?? []) as RawReturnRequest[]).map(mapReturnRequest);
}

/**
 * Owner-only delivery status + delivered_at for the 7-day return window.
 * Uses get_own_order_return_window (never last_error / label_url).
 * Does not change get_own_order_shipment.
 */
export async function getAccountOrderReturnWindow(
  userId: string,
  orderId: string,
): Promise<AccountOrderReturnWindow> {
  void userId;
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("get_own_order_return_window", { p_order_id: orderId })
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  if (!data) {
    return { shipmentStatus: null, deliveredAt: null };
  }
  const row = data as { shipment_status: string | null; delivered_at: string | null };
  return {
    shipmentStatus: row.shipment_status ?? null,
    deliveredAt: row.delivered_at ?? null,
  };
}
