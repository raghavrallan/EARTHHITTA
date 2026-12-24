"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { firstZodMessage } from "@/lib/desk-helpers";
import { enqueueOrderReturnedEmail } from "@/lib/email/hooks";
import {
  parseReturnRequestStatusFilter,
  type ReturnRequestStatusFilter,
} from "@/lib/returns";
import { createClient } from "@/lib/supabase/server";
import { adminReturnRequestActionSchema } from "@/lib/validation";

function back(message: string, status?: string): never {
  const filter = parseReturnRequestStatusFilter(status);
  const params = new URLSearchParams({ notice: message });
  if (filter !== "all") {
    params.set("status", filter);
  }
  redirect(`/admin/returns?${params.toString()}`);
}

function mapReturnActionError(message: string): string {
  const text = message.trim();
  if (/only an administrator/i.test(text)) {
    return "Only an administrator can update return requests.";
  }
  if (/only an open return request can be approved/i.test(text)) {
    return "Only an open return request can be approved.";
  }
  if (/only an open or approved return request can be rejected/i.test(text)) {
    return "Only an open or approved return request can be rejected.";
  }
  if (/only an approved return request can be completed/i.test(text)) {
    return "Only an approved return request can be completed.";
  }
  if (/return request not found/i.test(text)) {
    return "That return request was not found.";
  }
  if (/only a paid order can be marked returned/i.test(text)) {
    return "Only a paid order can be marked returned.";
  }
  if (/only a shipped order can be marked returned/i.test(text)) {
    return "Only a shipped order can be marked returned.";
  }
  if (/admin note must be at most/i.test(text)) {
    return "Keep the admin note under 1000 characters.";
  }
  return "The return request could not be updated.";
}

function rpcAlready(data: unknown): boolean {
  return (
    data != null &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    (data as { already?: unknown }).already === true
  );
}

function rpcOrderId(data: unknown): string | null {
  if (data == null || typeof data !== "object" || Array.isArray(data)) {
    return null;
  }
  const orderId = (data as { order_id?: unknown }).order_id;
  return typeof orderId === "string" ? orderId : null;
}

async function parseAction(formData: FormData): Promise<{
  requestId: string;
  adminNote: string | undefined;
  statusFilter: ReturnRequestStatusFilter;
}> {
  const statusRaw = String(formData.get("status") ?? "");
  const parsed = adminReturnRequestActionSchema.safeParse({
    requestId: formData.get("requestId"),
    adminNote: formData.get("adminNote") ?? undefined,
  });
  if (!parsed.success) {
    back(firstZodMessage(parsed.error, "Choose a return request."), statusRaw);
  }
  return {
    requestId: parsed.data.requestId,
    adminNote: parsed.data.adminNote,
    statusFilter: parseReturnRequestStatusFilter(statusRaw),
  };
}

function revalidateReturnPaths(orderId?: string | null) {
  revalidatePath("/admin/returns");
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  if (orderId) {
    revalidatePath(`/admin/orders/${orderId}`);
    revalidatePath(`/account/orders/${orderId}`);
  }
  revalidatePath("/account/orders");
}

/** Admin: open → approved. */
export async function approveReturnRequestAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const { requestId, adminNote, statusFilter } = await parseAction(formData);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("approve_return_request", {
    p_request_id: requestId,
    p_admin_note: adminNote ?? null,
  });

  if (error) {
    console.error(error);
    back(mapReturnActionError(error.message), statusFilter);
  }

  revalidateReturnPaths();
  back(
    rpcAlready(data) ? "Return request was already approved." : "Return request approved.",
    statusFilter,
  );
}

/** Admin: open|approved → rejected. */
export async function rejectReturnRequestAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const { requestId, adminNote, statusFilter } = await parseAction(formData);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reject_return_request", {
    p_request_id: requestId,
    p_admin_note: adminNote ?? null,
  });

  if (error) {
    console.error(error);
    back(mapReturnActionError(error.message), statusFilter);
  }

  revalidateReturnPaths();
  back(
    rpcAlready(data) ? "Return request was already rejected." : "Return request rejected.",
    statusFilter,
  );
}

/**
 * Admin: approved → completed. Calls mark_order_returned once inside complete_return_request.
 * Best-effort return email only after success (including idempotent already-completed).
 */
export async function completeReturnRequestAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const { requestId, adminNote, statusFilter } = await parseAction(formData);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("complete_return_request", {
    p_request_id: requestId,
    p_admin_note: adminNote ?? null,
  });

  if (error) {
    console.error(error);
    // Owner decision 5: never enqueue return mail when mark_order_returned / complete fails.
    back(mapReturnActionError(error.message), statusFilter);
  }

  const orderId = rpcOrderId(data);
  const already = rpcAlready(data);

  // Return notice after complete succeeds. Best-effort: never fail the desk action.
  if (orderId && !already) {
    try {
      const { data: returnedOrder } = await supabase
        .from("orders")
        .select("id, email, full_name, id_text")
        .eq("id", orderId)
        .maybeSingle();
      if (returnedOrder?.email) {
        await enqueueOrderReturnedEmail(returnedOrder);
      }
    } catch {
      // Swallow — complete already succeeded.
    }
  }

  revalidateReturnPaths(orderId);
  revalidatePath("/admin/customers");
  revalidatePath("/admin/products");
  back(
    already
      ? "Return request was already completed."
      : "Return completed. Stock restored via mark_order_returned.",
    statusFilter,
  );
}
