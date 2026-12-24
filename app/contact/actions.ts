"use server";

import {
  buildInquiryRateKey,
  inquiryInputSchema,
  isInquiryRateLimitError,
} from "@/lib/inquiries";
import { createClient } from "@/lib/supabase/server";
import type { SubscribeState } from "@/lib/types";

function firstZodMessage(error: { issues: { message: string }[] }, fallback: string): string {
  return error.issues[0]?.message ?? fallback;
}

/**
 * Public contact / apothecary inquiry submit.
 * Validates with inquiryInputSchema, rate-limits via submit_inquiry RPC.
 * SQL derives the throttle key from request IP / email; p_rate_key is ignored.
 * No acknowledgement email in this PR (no inquiry template in the 3B outbox set).
 */
export async function submitInquiryAction(
  _state: SubscribeState,
  formData: FormData,
): Promise<SubscribeState> {
  const parsed = inquiryInputSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    orderNumber: String(formData.get("orderNumber") ?? ""),
    message: String(formData.get("message") ?? ""),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: firstZodMessage(parsed.error, "Check the form and try again."),
    };
  }

  // Signature still takes p_rate_key; SQL ignores it and derives IP/email keys itself.
  const rateKey = buildInquiryRateKey({ email: parsed.data.email });
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("submit_inquiry", {
    p_name: parsed.data.name,
    p_email: parsed.data.email,
    p_order_number: parsed.data.orderNumber ?? null,
    p_message: parsed.data.message,
    p_rate_key: rateKey,
  });

  if (error) {
    if (isInquiryRateLimitError(error.message)) {
      return {
        status: "error",
        message: "Too many inquiries. Please wait before trying again.",
      };
    }
    // Surface clear validation raises from the RPC; hide everything else.
    const known =
      /enter your name|keep the name|valid email|email address is too long|order reference|share a little more|keep the message/i.test(
        error.message,
      );
    console.error("[contact] submit_inquiry failed");
    return {
      status: "error",
      message: known
        ? error.message
        : "Your message could not be sent. Please try again shortly.",
    };
  }

  if (typeof data !== "string" || !data) {
    return {
      status: "error",
      message: "Your message could not be sent. Please try again shortly.",
    };
  }

  return {
    status: "success",
    message: "Thank you. The apothecary has your note and will reply by email.",
  };
}
