"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseAdminOrderId } from "@/app/admin/orders/detail";
import { mapOrderActionError, withQuery } from "@/app/admin/desk";
import { requireAdmin } from "@/lib/auth";
import { firstZodMessage } from "@/lib/desk-helpers";
import { enqueueOrderReturnedEmail } from "@/lib/email/hooks";
import { rupeesToPaise } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { markOrderReturnedFormSchema, orderRefundNoteFormSchema } from "@/lib/validation";

function notice(orderId: string, message: string): never {
  redirect(withQuery(`/admin/orders/${orderId}`, { notice: message }));
}

/**
 * Append a manual / out-of-band refund note. Audit log only — never calls Razorpay.
 */
export async function appendOrderRefundNote(formData: FormData): Promise<void> {
  const admin = await requireAdmin();

  const parsed = orderRefundNoteFormSchema.safeParse({
    orderId: formData.get("orderId"),
    amount: formData.get("amount"),
    note: formData.get("note"),
  });

  const rawOrderId = String(formData.get("orderId") ?? "");
  const orderId = parseAdminOrderId(rawOrderId);

  if (!parsed.success) {
    const message = firstZodMessage(parsed.error, "Enter a valid refund note.");
    if (!orderId) {
      redirect(withQuery("/admin/orders", { notice: message }));
    }
    notice(orderId, message);
  }

  const amountPaise = rupeesToPaise(parsed.data.amount);
  if (amountPaise === null || !Number.isSafeInteger(amountPaise) || amountPaise > 2_147_483_647) {
    notice(parsed.data.orderId, "Enter a refund amount in rupees greater than zero.");
  }

  const supabase = await createClient();
  const { error } = await supabase.from("order_refund_notes").insert({
    order_id: parsed.data.orderId,
    amount_paise: amountPaise,
    note: parsed.data.note,
    created_by: admin.id,
  });

  if (error) {
    console.error(error);
    notice(parsed.data.orderId, "The refund note could not be saved.");
  }

  revalidatePath(`/admin/orders/${parsed.data.orderId}`);
  revalidatePath("/admin/orders");
  notice(parsed.data.orderId, "Refund note recorded.");
}

/**
 * Confirm a post-ship return and restore stock once via mark_order_returned.
 * Idempotent: a second call is a clean no-op in SQL.
 */
export async function markOrderReturnedAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const parsed = markOrderReturnedFormSchema.safeParse({
    orderId: formData.get("orderId"),
  });

  const rawOrderId = String(formData.get("orderId") ?? "");
  const orderId = parseAdminOrderId(rawOrderId);

  if (!parsed.success) {
    const message = firstZodMessage(parsed.error, "Choose an order.");
    if (!orderId) {
      redirect(withQuery("/admin/orders", { notice: message }));
    }
    notice(orderId, message);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("mark_order_returned", { p_order: parsed.data.orderId });

  if (error) {
    console.error(error);
    // Owner decision 5: never enqueue return mail when mark_order_returned fails.
    notice(parsed.data.orderId, mapOrderActionError(error.message));
  }

  const alreadyReturned =
    data != null &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    (data as { already_returned?: unknown }).already_returned === true;

  // Return notice only after mark_order_returned succeeds (including idempotent no-op).
  // Best-effort: load/enqueue failures must not fail the desk action.
  try {
    const { data: returnedOrder } = await supabase
      .from("orders")
      .select("id, email, full_name, id_text")
      .eq("id", parsed.data.orderId)
      .maybeSingle();
    if (returnedOrder?.email) {
      await enqueueOrderReturnedEmail(returnedOrder);
    }
  } catch {
    // Swallow — return confirm already succeeded.
  }

  revalidatePath(`/admin/orders/${parsed.data.orderId}`);
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  revalidatePath("/admin/customers");
  revalidatePath("/admin/products");
  notice(
    parsed.data.orderId,
    alreadyReturned ? "Order was already marked returned." : "Return confirmed. Stock restored.",
  );
}
