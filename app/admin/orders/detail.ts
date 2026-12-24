import { z } from "zod";
import { awaitingPayment, paymentLabel, shownPhone } from "@/lib/account";
import { createClient } from "@/lib/supabase/server";

const orderIdSchema = z.string().uuid();

export type AdminOrderStatus = "placed" | "fulfilled" | "cancelled" | "expired";
export type AdminPaymentStatus = "unpaid" | "paid" | "failed";

export interface AdminOrderItem {
  id: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  slug: string | null;
  image: string | null;
  imageAlt: string | null;
  summary: string | null;
}

export interface AdminOrderShipment {
  status: string;
  awb: string | null;
  courier: string | null;
}

export interface AdminOrderDetail {
  id: string;
  status: AdminOrderStatus;
  paymentStatus: AdminPaymentStatus;
  awaitingRazorpay: boolean;
  totalCents: number;
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  createdAt: string;
  returnedAt: string | null;
  email: string;
  fullName: string;
  line1: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
  phone: string | null;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  items: AdminOrderItem[];
  shipment: AdminOrderShipment | null;
}

interface RawProduct {
  slug: string;
  image_url: string;
  image_alt: string;
  summary: string;
}

interface RawItem {
  id: string;
  name: string;
  quantity: number;
  unit_price_cents: number;
  products: RawProduct | RawProduct[] | null;
}

interface RawShipment {
  status: string;
  awb: string | null;
  courier: string | null;
  created_at: string;
}

interface RawOrder {
  id: string;
  status: string;
  total_cents: number;
  subtotal_cents: number;
  shipping_cents: number;
  tax_cents: number;
  created_at: string;
  returned_at: string | null;
  email: string;
  full_name: string;
  line1: string;
  city: string;
  region: string;
  postal_code: string;
  country: string;
  phone: string | null;
  payment_status: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  order_items: RawItem[] | null;
  shipments: RawShipment[] | null;
}

const orderSelect =
  "id, status, total_cents, subtotal_cents, shipping_cents, tax_cents, created_at, returned_at, email, full_name, line1, city, region, postal_code, country, phone, payment_status, razorpay_order_id, razorpay_payment_id, order_items(id, name, quantity, unit_price_cents, products(slug, image_url, image_alt, summary)), shipments(status, awb, courier, created_at)";

const statusLabelMap: Record<string, string> = {
  placed: "Placed",
  fulfilled: "Fulfilled",
  cancelled: "Cancelled",
  expired: "Expired",
};

/** Returns a UUID string, or null when the path segment is not a UUID. */
export function parseAdminOrderId(value: string): string | null {
  const parsed = orderIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function adminOrderStatusLabel(status: string): string {
  return statusLabelMap[status] ?? (status ? status.charAt(0).toUpperCase() + status.slice(1) : "");
}

export function adminOrderPaymentLabel(order: {
  paymentStatus: string;
  awaitingRazorpay: boolean;
}): string {
  return paymentLabel(order);
}

export function adminOrderPhoneLabel(phone: string | null | undefined): string {
  return shownPhone(phone);
}

export function adminShipmentStatusLabel(status: string | null | undefined): string {
  const value = (status ?? "").trim();
  if (!value) {
    return "None";
  }
  const spaced = value.replaceAll("_", " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function firstProduct(value: RawItem["products"]): RawProduct | null {
  if (!value) {
    return null;
  }
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function latestShipment(rows: RawShipment[] | null | undefined): AdminOrderShipment | null {
  if (!rows || rows.length === 0) {
    return null;
  }
  const sorted = [...rows].sort((left, right) => right.created_at.localeCompare(left.created_at));
  const row = sorted[0];
  return {
    status: row.status,
    awb: row.awb,
    courier: row.courier,
  };
}

function mapOrder(row: RawOrder): AdminOrderDetail {
  return {
    id: row.id,
    status: row.status as AdminOrderStatus,
    paymentStatus: row.payment_status as AdminPaymentStatus,
    awaitingRazorpay: awaitingPayment(row.payment_status, row.razorpay_order_id),
    totalCents: row.total_cents,
    subtotalCents: row.subtotal_cents,
    shippingCents: row.shipping_cents,
    taxCents: row.tax_cents,
    createdAt: row.created_at,
    returnedAt: row.returned_at,
    email: row.email,
    fullName: row.full_name,
    line1: row.line1,
    city: row.city,
    region: row.region,
    postalCode: row.postal_code,
    country: row.country,
    phone: row.phone,
    razorpayOrderId: row.razorpay_order_id,
    razorpayPaymentId: row.razorpay_payment_id,
    items: (row.order_items ?? []).map((item) => {
      const product = firstProduct(item.products);
      return {
        id: item.id,
        name: item.name,
        quantity: item.quantity,
        unitPriceCents: item.unit_price_cents,
        slug: product?.slug ?? null,
        image: product?.image_url ?? null,
        imageAlt: product?.image_alt ?? null,
        summary: product?.summary ?? null,
      };
    }),
    shipment: latestShipment(row.shipments),
  };
}

/**
 * Load one order for the admin pack slip. Caller must have already run requireAdmin().
 * Uses the cookie-session client so is_admin() RLS still applies.
 */
export async function getAdminOrderDetail(orderId: string): Promise<AdminOrderDetail | null> {
  const id = parseAdminOrderId(orderId);
  if (!id) {
    return null;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("orders").select(orderSelect).eq("id", id).maybeSingle();
  if (error) {
    console.error(error);
    throw new Error("The order could not load.");
  }
  return data ? mapOrder(data as RawOrder) : null;
}
