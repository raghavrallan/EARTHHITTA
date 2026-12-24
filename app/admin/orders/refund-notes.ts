import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const orderIdSchema = z.string().uuid();

export interface AdminOrderRefundNote {
  id: string;
  amountPaise: number;
  note: string;
  createdAt: string;
  createdBy: string | null;
}

interface RawRefundNote {
  id: string;
  amount_paise: number;
  note: string;
  created_at: string;
  created_by: string | null;
}

/**
 * Load manual refund notes for an order (newest first).
 * Caller must have already run requireAdmin(). Uses the cookie-session client
 * so is_admin() RLS still applies. Does not touch Razorpay.
 */
export async function getAdminOrderRefundNotes(orderId: string): Promise<AdminOrderRefundNote[]> {
  const parsed = orderIdSchema.safeParse(orderId);
  if (!parsed.success) {
    return [];
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("order_refund_notes")
    .select("id, amount_paise, note, created_at, created_by")
    .eq("order_id", parsed.data)
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    throw new Error("The refund notes could not load.");
  }

  return ((data ?? []) as RawRefundNote[]).map((row) => ({
    id: row.id,
    amountPaise: row.amount_paise,
    note: row.note,
    createdAt: row.created_at,
    createdBy: row.created_by,
  }));
}
