"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseAdminOrderId } from "@/app/admin/orders/detail";
import { withQuery } from "@/app/admin/desk";
import { requireAdmin } from "@/lib/auth";
import { firstZodMessage } from "@/lib/desk-helpers";
import { rupeesToPaise } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { orderRefundNoteFormSchema } from "@/lib/validation";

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
