"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { firstZodMessage } from "@/lib/desk-helpers";
import {
  evaluateReturnRequestEligibility,
  returnIneligibilityMessage,
} from "@/lib/returns";
import { createClient } from "@/lib/supabase/server";
import { submitReturnRequestSchema } from "@/lib/validation";

function notice(orderId: string, message: string): never {
  redirect(`/account/orders/${orderId}?notice=${encodeURIComponent(message)}`);
}

/** User-safe insert failure copy — never leak Postgres / RLS strings. */
function mapReturnInsertError(error: { code?: string; message?: string }): string {
  const code = error.code ?? "";
  const text = error.message ?? "";
  if (code === "23505") {
    return "A return request is already open for this order.";
  }
  if (code === "23514" || /return_requests_reason_len/i.test(text)) {
    return "Enter a reason between 1 and 1000 characters.";
  }
  if (code === "42501" || /row-level security|violates row-level/i.test(text)) {
    return "This order is not eligible for a return request.";
  }
  return "The return request could not be submitted.";
}

/**
 * Customer return-request intake. Auth + ownership + eligibility checked in app;
 * INSERT RLS calls is_order_return_eligible (paid + delivered within 7 days).
 */
export async function submitReturnRequest(formData: FormData): Promise<void> {
  const profile = await requireProfile("/account/orders");

  const parsed = submitReturnRequestSchema.safeParse({
    orderId: formData.get("orderId"),
    reason: formData.get("reason"),
  });
  const rawOrderId = String(formData.get("orderId") ?? "").trim();

  if (!parsed.success) {
    const message = firstZodMessage(parsed.error, "Enter a valid return reason.");
    if (!z.uuid().safeParse(rawOrderId).success) {
      redirect(`/account/orders?notice=${encodeURIComponent(message)}`);
    }
    notice(rawOrderId, message);
  }

  const supabase = await createClient();
  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id, payment_status, returned_at, user_id")
    .eq("id", parsed.data.orderId)
    .eq("user_id", profile.id)
    .maybeSingle();

  if (orderError) {
    console.error(orderError);
    notice(parsed.data.orderId, "That order could not be loaded.");
  }
  if (!order) {
    notice(parsed.data.orderId, "That order was not found.");
  }

  const { data: windowRow, error: windowError } = await supabase
    .rpc("get_own_order_return_window", { p_order_id: parsed.data.orderId })
    .maybeSingle();
  if (windowError) {
    console.error(windowError);
    notice(parsed.data.orderId, "Shipment details could not be loaded.");
  }

  const returnWindow = windowRow as
    | { shipment_status: string | null; delivered_at: string | null }
    | null;

  const { data: existingRows, error: existingError } = await supabase
    .from("return_requests")
    .select("status")
    .eq("user_id", profile.id)
    .eq("order_id", parsed.data.orderId);
  if (existingError) {
    console.error(existingError);
    notice(parsed.data.orderId, "Existing return requests could not be loaded.");
  }

  const eligibility = evaluateReturnRequestEligibility({
    paymentStatus: order.payment_status,
    returnedAt: order.returned_at,
    shipmentStatus: returnWindow?.shipment_status ?? null,
    deliveredAt: returnWindow?.delivered_at ?? null,
    existingStatuses: (existingRows ?? []).map((row) => row.status),
  });

  if (!eligibility.eligible) {
    notice(parsed.data.orderId, returnIneligibilityMessage(eligibility.reason));
  }

  const { error } = await supabase.from("return_requests").insert({
    order_id: parsed.data.orderId,
    user_id: profile.id,
    reason: parsed.data.reason,
    status: "open",
    admin_note: null,
    resolved_at: null,
  });

  if (error) {
    console.error(error);
    notice(parsed.data.orderId, mapReturnInsertError(error));
  }

  revalidatePath(`/account/orders/${parsed.data.orderId}`);
  revalidatePath("/account/orders");
  revalidatePath("/admin/returns");
  notice(parsed.data.orderId, "Return request submitted.");
}
