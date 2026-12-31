"use server";

import { revalidatePath } from "next/cache";
import {
  CACHE_TAG_HOME,
  CACHE_TAG_PRODUCTS,
  reviewsCacheTag,
  updatePublicCatalogTags,
} from "@/lib/cache/public-catalog";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { discountCodeFormSchema, mapDiscountError, normalizeDiscountCode } from "@/lib/discounts";
import { dbMessage } from "@/lib/errors";
import { checkoutChargesCard } from "@/lib/payments/checkout";
import {
  evaluatePayAgainEligibility,
  payAgainRefusalMessage,
  type PayAgainRefusalReason,
} from "@/lib/payments/pay-again";
import { createRazorpayOrder } from "@/lib/payments/razorpay";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { CheckoutState, SubscribeState } from "@/lib/types";
import { addressSchema, reviewSchema } from "@/lib/validation";

/**
 * Live quote amounts from `quote_amounts` (4-arg) for checkout promo UX.
 * Camel field names avoid implying client-forged SQL discount/total columns.
 */
export interface CheckoutQuotePreview {
  subtotalPaise: number;
  discountPaise: number;
  appliedCode: string | null;
  shippingPaise: number;
  taxPaise: number;
  totalPaise: number;
}

export type PreviewCheckoutQuoteResult =
  | { ok: true; quote: CheckoutQuotePreview }
  | { ok: false; error: string };

interface PlacedOrderRow {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  phone: string | null;
  total_cents: number;
  payment_status: string;
}

interface ResumeOrderRow {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  phone: string | null;
  total_cents: number;
  payment_status: string;
  status: string;
  created_at: string;
  expired_at: string | null;
  razorpay_order_id: string | null;
}

const resumeOrderSelect =
  "id, user_id, email, full_name, phone, total_cents, payment_status, status, created_at, expired_at, razorpay_order_id";

function payAgainNotFound(): CheckoutState {
  return { status: "error", message: "That order was not found." };
}

function payAgainRefused(reason: PayAgainRefusalReason, orderId?: string): CheckoutState {
  return { status: "error", message: payAgainRefusalMessage(reason), orderId };
}

function razorpayStartError(caught: unknown): string {
  const message = caught instanceof Error ? caught.message : "Razorpay did not start.";
  if (message.length > 180 || /secret|password|key_secret/i.test(message)) {
    return "Razorpay did not start.";
  }
  return message;
}

function recordedWithoutCharge(orderId: string, detail = "Razorpay did not start."): CheckoutState {
  return {
    status: "error",
    message: `The order was recorded and stock is reserved. ${detail} No card was charged.`,
    orderId,
  };
}

function textField(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Live promo quote for the signed-in cart via `quote_amounts` (4-arg).
 * Uses the service client because execute on `quote_amounts` is revoked from
 * authenticated (internal SECURITY DEFINER). Passes the current user id/email
 * for per-user limit checks — never trusts client-supplied identity or totals.
 */
export async function previewCheckoutQuote(rawCode: string): Promise<PreviewCheckoutQuoteResult> {
  const profile = await requireProfile("/checkout");

  let normalized: string | null;
  try {
    normalized = normalizeDiscountCode(rawCode);
  } catch (caught) {
    return {
      ok: false,
      error: caught instanceof Error ? caught.message : "Enter a valid discount code.",
    };
  }
  if (!normalized) {
    return { ok: false, error: "Enter a discount code." };
  }

  const supabase = await createClient();
  const { data: currentQuote, error: cartError } = await supabase.rpc("cart_quote");
  if (cartError) {
    return { ok: false, error: dbMessage(cartError) };
  }
  const bag = currentQuote?.[0] as
    | {
        subtotal_cents: number;
        item_count: number;
      }
    | undefined;
  if (!bag || bag.item_count === 0) {
    return { ok: false, error: "Your bag is empty." };
  }
  if (!Number.isInteger(bag.subtotal_cents) || bag.subtotal_cents <= 0) {
    return { ok: false, error: "Your bag is empty." };
  }

  let service;
  try {
    service = createServiceClient();
  } catch {
    return { ok: false, error: "That discount code could not be applied." };
  }

  const { data, error } = await service.rpc("quote_amounts", {
    p_subtotal: bag.subtotal_cents,
    p_discount_code: normalized,
    p_user_id: profile.id,
    p_customer_email: profile.email,
  });

  if (error) {
    const mapped = mapDiscountError(error.message);
    return {
      ok: false,
      error: mapped ?? "That discount code could not be applied.",
    };
  }

  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null | undefined;
  const shippingPaise = Number(row?.shipping_cents);
  const taxPaise = Number(row?.tax_cents);
  const discountPaise = Number(row?.["discount_cents"]);
  const totalPaise = Number(row?.total_cents);
  const appliedRaw = row?.discount_code;
  const appliedCode =
    typeof appliedRaw === "string" && appliedRaw.length > 0 ? appliedRaw : normalized;
  if (
    !row ||
    !Number.isInteger(shippingPaise) ||
    !Number.isInteger(taxPaise) ||
    !Number.isInteger(discountPaise) ||
    !Number.isInteger(totalPaise)
  ) {
    return { ok: false, error: "That discount code could not be applied." };
  }

  return {
    ok: true,
    quote: {
      subtotalPaise: bag.subtotal_cents,
      discountPaise,
      appliedCode,
      shippingPaise,
      taxPaise,
      totalPaise,
    },
  };
}

export async function placeOrder(_state: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const profile = await requireProfile("/checkout");
  const parsed = addressSchema.safeParse({
    fullName: textField(formData, "fullName"),
    line1: textField(formData, "line1"),
    city: textField(formData, "city"),
    region: textField(formData, "region"),
    postalCode: textField(formData, "postalCode"),
    country: textField(formData, "country"),
    phone: textField(formData, "phone"),
  });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Complete the address." };
  }

  const supabase = await createClient();
  
  const { data: currentQuote } = await supabase.rpc("cart_quote");
  if (!currentQuote?.[0] || currentQuote[0].item_count === 0) {
    return { status: "error", message: "Your bag is empty." };
  }

  // Get or generate idempotency key from form (client-generated)
  const idempotencyKey = textField(formData, "idempotencyKey");
  if (!idempotencyKey || idempotencyKey.trim().length === 0) {
    return { status: "error", message: "Invalid checkout session. Please refresh and try again." };
  }

  // Optional single promo code — amount/total always come from SQL, never from the client.
  const discountParsed = discountCodeFormSchema.safeParse(textField(formData, "discountCode"));
  if (!discountParsed.success) {
    return {
      status: "error",
      message: discountParsed.error.issues[0]?.message ?? "Enter a valid discount code.",
    };
  }
  const discountCode = discountParsed.data;

  const placeArgs: {
    p_full_name: string;
    p_line1: string;
    p_city: string;
    p_region: string;
    p_postal_code: string;
    p_country: string;
    p_phone: string;
    p_idempotency_key: string;
    p_discount_code?: string;
  } = {
    p_full_name: parsed.data.fullName,
    p_line1: parsed.data.line1,
    p_city: parsed.data.city,
    p_region: parsed.data.region,
    p_postal_code: parsed.data.postalCode,
    p_country: parsed.data.country,
    p_phone: parsed.data.phone,
    p_idempotency_key: idempotencyKey,
  };
  if (discountCode) {
    placeArgs.p_discount_code = discountCode;
  }

  const { data, error } = await supabase.rpc("place_order", placeArgs);

  if (error || !data) {
    if (error) {
      const discountMessage = discountCode ? mapDiscountError(error.message) : null;
      return { status: "error", message: discountMessage ?? dbMessage(error) };
    }
    return { status: "error", message: "The order was not placed." };
  }

  const orderId = String(data);
  let charges = false;
  try {
    charges = await checkoutChargesCard();
  } catch {
    charges = false;
  }
  if (!charges) {
    revalidatePath("/", "layout");
    redirect(`/account/orders/${orderId}`);
  }

  const { data: order, error: readError } = await supabase
    .from("orders")
    .select("id, user_id, email, full_name, phone, total_cents, payment_status")
    .eq("id", orderId)
    .single();
  const row = order as PlacedOrderRow | null;
  const keyId = process.env.RAZORPAY_KEY_ID;
  if (readError || !row || row.user_id !== profile.id || row.payment_status !== "unpaid" || !keyId || !Number.isInteger(row.total_cents)) {
    return recordedWithoutCharge(orderId);
  }

  let service;
  try {
    service = createServiceClient();
  } catch {
    return recordedWithoutCharge(orderId, "Payment could not be prepared.");
  }

  // Razorpay amount is always orders.total_cents from place_order (post-discount SQL total).
  let razorpayOrderId: string;
  try {
    razorpayOrderId = await createRazorpayOrder(row.total_cents, row.id);
  } catch (caught) {
    return recordedWithoutCharge(orderId, razorpayStartError(caught));
  }

  const stamped = await service
    .from("orders")
    .update({ razorpay_order_id: razorpayOrderId })
    .eq("id", row.id)
    .eq("user_id", profile.id)
    .eq("payment_status", "unpaid")
    .is("razorpay_order_id", null)
    .select("id")
    .maybeSingle();
  if (stamped.error || !stamped.data) {
    return recordedWithoutCharge(orderId);
  }

  return {
    status: "pay",
    message: "",
    orderId,
    payment: {
      orderId,
      keyId,
      amount: row.total_cents,
      currency: "INR",
      razorpayOrderId,
      name: row.full_name,
      email: row.email,
      contact: String(row.phone ?? parsed.data.phone).replace(/\D/g, ""),
    },
  };
}

/**
 * Resume Razorpay Checkout for an own placed unpaid/failed order under the 30-min window.
 * Never calls place_order or changes stock. Reuses an existing razorpay_order_id when present
 * (Owner decision 6); otherwise creates and stamps atomically.
 */
export async function resumeOrderPayment(orderId: string): Promise<CheckoutState> {
  const parsedId = z.uuid().safeParse(orderId);
  if (!parsedId.success) {
    return payAgainNotFound();
  }

  const profile = await requireProfile(`/account/orders/${parsedId.data}`);

  let charges = false;
  try {
    charges = await checkoutChargesCard();
  } catch {
    charges = false;
  }
  const keyId = process.env.RAZORPAY_KEY_ID;
  if (!charges || !keyId) {
    return { status: "error", message: "Payment could not be prepared." };
  }

  let service;
  try {
    service = createServiceClient();
  } catch {
    return { status: "error", message: "Payment could not be prepared." };
  }

  const { data, error } = await service
    .from("orders")
    .select(resumeOrderSelect)
    .eq("id", parsedId.data)
    .maybeSingle();
  const row = data as ResumeOrderRow | null;
  if (error || !row || row.user_id !== profile.id) {
    return payAgainNotFound();
  }

  const eligibility = evaluatePayAgainEligibility(
    {
      status: row.status,
      paymentStatus: row.payment_status,
      expiredAt: row.expired_at,
      createdAt: row.created_at,
    },
    new Date(),
  );
  if (!eligibility.eligible) {
    return payAgainRefused(eligibility.reason, row.id);
  }

  if (!Number.isInteger(row.total_cents) || row.total_cents < 100) {
    return { status: "error", message: "Payment could not be prepared.", orderId: row.id };
  }

  let razorpayOrderId = row.razorpay_order_id?.trim() || "";

  if (!razorpayOrderId) {
    try {
      razorpayOrderId = await createRazorpayOrder(row.total_cents, row.id);
    } catch (caught) {
      return {
        status: "error",
        message: razorpayStartError(caught),
        orderId: row.id,
      };
    }

    const stamped = await service
      .from("orders")
      .update({ razorpay_order_id: razorpayOrderId })
      .eq("id", row.id)
      .eq("user_id", profile.id)
      .is("razorpay_order_id", null)
      .eq("status", "placed")
      .in("payment_status", ["unpaid", "failed"])
      .is("expired_at", null)
      .select("id")
      .maybeSingle();

    if (stamped.error) {
      return { status: "error", message: "Payment could not be prepared.", orderId: row.id };
    }

    if (!stamped.data) {
      // Concurrent double-click: another request stamped first — re-read and reuse.
      const { data: again, error: againError } = await service
        .from("orders")
        .select(resumeOrderSelect)
        .eq("id", parsedId.data)
        .maybeSingle();
      const raced = again as ResumeOrderRow | null;
      if (againError || !raced || raced.user_id !== profile.id) {
        return payAgainNotFound();
      }
      const racedEligibility = evaluatePayAgainEligibility(
        {
          status: raced.status,
          paymentStatus: raced.payment_status,
          expiredAt: raced.expired_at,
          createdAt: raced.created_at,
        },
        new Date(),
      );
      if (!racedEligibility.eligible) {
        return payAgainRefused(racedEligibility.reason, raced.id);
      }
      const existing = raced.razorpay_order_id?.trim() || "";
      if (!existing) {
        return { status: "error", message: "Payment could not be prepared.", orderId: raced.id };
      }
      razorpayOrderId = existing;
      return {
        status: "pay",
        message: "",
        orderId: raced.id,
        payment: {
          orderId: raced.id,
          keyId,
          amount: raced.total_cents,
          currency: "INR",
          razorpayOrderId,
          name: raced.full_name,
          email: raced.email,
          contact: String(raced.phone ?? "").replace(/\D/g, ""),
        },
      };
    }
  }

  return {
    status: "pay",
    message: "",
    orderId: row.id,
    payment: {
      orderId: row.id,
      keyId,
      amount: row.total_cents,
      currency: "INR",
      razorpayOrderId,
      name: row.full_name,
      email: row.email,
      contact: String(row.phone ?? "").replace(/\D/g, ""),
    },
  };
}

export async function markPaymentFailed(orderId: string): Promise<CheckoutState> {
  const profile = await requireProfile("/checkout");
  if (!z.uuid().safeParse(orderId).success) {
    return { status: "error", message: "That order was not found." };
  }

  let service;
  try {
    service = createServiceClient();
  } catch {
    return { status: "error", message: "The payment status could not be saved." };
  }
  const { data, error } = await service
    .from("orders")
    .select("id, user_id, payment_status, razorpay_order_id")
    .eq("id", orderId)
    .maybeSingle();
  const row = data as { id: string; user_id: string; payment_status: string; razorpay_order_id: string | null } | null;
  if (error || !row || row.user_id !== profile.id) {
    return { status: "error", message: "That order was not found." };
  }
  if (row.payment_status === "failed") {
    return { status: "error", message: "The payment did not go through. No courier was booked.", orderId };
  }
  if (row.payment_status !== "unpaid" || !row.razorpay_order_id) {
    return { status: "error", message: "This order is not waiting on a payment." };
  }

  const updated = await service
    .from("orders")
    .update({ payment_status: "failed" })
    .eq("id", orderId)
    .eq("user_id", profile.id)
    .eq("payment_status", "unpaid");
  if (updated.error) {
    return { status: "error", message: "The payment status was not saved." };
  }

  return { status: "error", message: "The payment did not go through. No courier was booked.", orderId };
}

export async function refreshAfterCheckout(): Promise<void> {
  await requireProfile("/checkout");
  revalidatePath("/", "layout");
}

export async function submitReview(
  _state: SubscribeState,
  formData: FormData,
): Promise<SubscribeState> {
  const parsed = reviewSchema.safeParse({
    productId: formData.get("productId"),
    rating: formData.get("rating"),
    body: formData.get("body"),
    location: formData.get("location") ?? "",
  });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Check the review." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_review", {
    p_product: parsed.data.productId,
    p_rating: parsed.data.rating,
    p_body: parsed.data.body,
    p_location: parsed.data.location,
  });
  if (error) {
    return { status: "error", message: dbMessage(error) };
  }

  revalidatePath("/", "layout");
  updatePublicCatalogTags(
    CACHE_TAG_PRODUCTS,
    CACHE_TAG_HOME,
    reviewsCacheTag(parsed.data.productId),
  );
  return { status: "success", message: "The review is on the formulation." };
}
