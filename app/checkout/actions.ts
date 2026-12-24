"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { enqueueOrderCancelledEmail } from "@/lib/email/hooks";
import { dbMessage } from "@/lib/errors";
import { checkoutChargesCard } from "@/lib/payments/checkout";
import { createRazorpayOrder } from "@/lib/payments/razorpay";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { CheckoutState, SubscribeState } from "@/lib/types";
import { addressSchema, reviewSchema } from "@/lib/validation";

interface PlacedOrderRow {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  phone: string | null;
  total_cents: number;
  payment_status: string;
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

  const { data, error } = await supabase.rpc("place_order", {
    p_full_name: parsed.data.fullName,
    p_line1: parsed.data.line1,
    p_city: parsed.data.city,
    p_region: parsed.data.region,
    p_postal_code: parsed.data.postalCode,
    p_country: parsed.data.country,
    p_phone: parsed.data.phone,
    p_idempotency_key: idempotencyKey,
  });

  if (error || !data) {
    return { status: "error", message: error ? dbMessage(error) : "The order was not placed." };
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

export async function cancelOrder(orderId: string): Promise<SubscribeState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_order", { p_order: orderId });
  if (error) {
    return { status: "error", message: dbMessage(error) };
  }
  // Best-effort cancel mail after cancel_order succeeds — never fails the cancel action.
  const { data: cancelled } = await supabase
    .from("orders")
    .select("id, email, full_name, id_text")
    .eq("id", orderId)
    .maybeSingle();
  if (cancelled?.email) {
    await enqueueOrderCancelledEmail(cancelled);
  }
  revalidatePath("/", "layout");
  return { status: "success", message: "The order was cancelled and the stock returned." };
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
  return { status: "success", message: "The review is on the formulation." };
}
