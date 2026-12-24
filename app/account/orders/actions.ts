"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { firstZodMessage } from "@/lib/desk-helpers";
import { dbMessage } from "@/lib/errors";
import {
  evaluateReturnRequestEligibility,
  returnIneligibilityMessage,
} from "@/lib/returns";
import { createClient } from "@/lib/supabase/server";
import { submitReturnRequestSchema } from "@/lib/validation";

function notice(orderId: string, message: string): never {
  redirect(`/account/orders/${orderId}?notice=${encodeURIComponent(message)}`);
}

/**
 * Customer return-request intake. Auth + ownership + eligibility checked in app;
 * INSERT RLS also enforces paid + delivered within 7 days + open-only insert.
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
    if (!rawOrderId) {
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

  const { data: shipmentRow, error: shipmentError } = await supabase
    .rpc("get_own_order_shipment", { p_order: parsed.data.orderId })
    .maybeSingle();
  if (shipmentError) {
    console.error(shipmentError);
    notice(parsed.data.orderId, "Shipment details could not be loaded.");
  }

  const shipment = shipmentRow as
    | { status: string; courier: string | null; awb: string | null; updated_at?: string | null }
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
    shipmentStatus: shipment?.status ?? null,
    deliveredAt: shipment?.updated_at ?? null,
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
    const code = (error as { code?: string }).code;
    if (code === "23505") {
      notice(parsed.data.orderId, "A return request is already open for this order.");
    }
    notice(parsed.data.orderId, dbMessage(error));
  }

  revalidatePath(`/account/orders/${parsed.data.orderId}`);
  revalidatePath("/account/orders");
  revalidatePath("/admin/returns");
  notice(parsed.data.orderId, "Return request submitted.");
}
