import { awaitingPayment, orderFigures, type AccountShipmentTracking } from "@/lib/account";
import { createClient } from "@/lib/supabase/server";

export { awaitingPayment, orderFigures };
export type { AccountShipmentTracking };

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
  razorpay_order_id: string | null;
  order_items: RawItem[] | null;
}

const orderSelect =
  "id, status, total_cents, subtotal_cents, shipping_cents, tax_cents, created_at, full_name, line1, city, region, postal_code, country, phone, payment_status, razorpay_order_id, order_items(name, quantity, unit_price_cents, products(slug, image_url, image_alt, summary))";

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
  const row = data as { status: string; courier: string | null; awb: string | null };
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
