"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import {
  buildResendEmailOutboxInput,
  parseEmailOutboxStatusFilter,
  resendEmailOutboxFormSchema,
  type ResendEmailOutboxSource,
} from "@/lib/email/admin-outbox";
import { enqueueEmailOutbox, sanitizeEmailOutboxError } from "@/lib/email/outbox";
import { createClient } from "@/lib/supabase/server";

function back(message: string, status?: string): never {
  const filter = parseEmailOutboxStatusFilter(status);
  const params = new URLSearchParams({ notice: message });
  if (filter !== "all") {
    params.set("status", filter);
  }
  redirect(`/admin/email?${params.toString()}`);
}

/**
 * Admin-only resend: inserts a NEW email_outbox row with a NEW idempotency key,
 * copying template / recipient / order_id / payload. Original row stays for audit.
 * Never weakens RLS — enqueue uses service-role; page load still requires is_admin().
 */
export async function resendEmailOutbox(formData: FormData): Promise<void> {
  await requireAdmin();

  const statusRaw = String(formData.get("status") ?? "");
  const parsed = resendEmailOutboxFormSchema.safeParse({
    outboxId: String(formData.get("outboxId") ?? ""),
  });
  if (!parsed.success) {
    back("Choose an outbox row to resend.", statusRaw);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("email_outbox")
    .select("id, template, to_email, order_id, payload")
    .eq("id", parsed.data.outboxId)
    .maybeSingle();

  if (error) {
    console.error("[admin/email] resend load failed", error.message);
    back("That outbox row could not be loaded.", statusRaw);
  }
  if (!data) {
    back("That outbox row was not found.", statusRaw);
  }

  const payloadRaw = data.payload;
  const payload =
    payloadRaw && typeof payloadRaw === "object" && !Array.isArray(payloadRaw)
      ? (payloadRaw as Record<string, unknown>)
      : {};

  const source: ResendEmailOutboxSource = {
    id: data.id,
    template: data.template,
    to_email: data.to_email,
    order_id: data.order_id,
    payload,
  };

  try {
    await enqueueEmailOutbox(buildResendEmailOutboxInput(source));
  } catch (caught) {
    console.error("[admin/email] resend enqueue failed", {
      template: source.template,
      orderId: source.order_id,
      error: sanitizeEmailOutboxError(caught),
    });
    back("The email could not be re-queued.", statusRaw);
  }

  revalidatePath("/admin/email");
  back("Email re-queued with a new outbox row.", statusRaw);
}
