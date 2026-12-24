import { NextResponse } from "next/server";
import {
  enqueueOrderConfirmationEmail,
  enqueueOrderPaymentFailedEmail,
} from "@/lib/email/hooks";
import { enqueueShipment } from "@/lib/ops/jobs";
import { verifyRazorpayWebhook } from "@/lib/payments/razorpay";
import { createServiceClient } from "@/lib/supabase/service";

type OrderEmailRow = {
  id: string;
  email: string;
  full_name: string | null;
  id_text: string | null;
  payment_status: string;
  status: string;
};

async function loadOrderForEmail(
  supabase: ReturnType<typeof createServiceClient>,
  orderId: string,
): Promise<OrderEmailRow | null> {
  const { data, error } = await supabase
    .from("orders")
    .select("id, email, full_name, id_text, payment_status, status")
    .eq("id", orderId)
    .maybeSingle();
  if (error) {
    console.error("[Webhook] Failed to load order for email:", error.message);
    return null;
  }
  return (data as OrderEmailRow | null) ?? null;
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (!verifyRazorpayWebhook(raw, request.headers.get("x-razorpay-signature"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const event = JSON.parse(raw) as {
    event?: string;
    payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number; currency?: string } } };
  };
  const payment = event.payload?.payment?.entity;
  if (payment?.order_id && event.event === "payment.captured" && payment.id) {
    const supabase = createServiceClient();
    
    const { data: order, error: fetchError } = await supabase
      .from("orders")
      .select("id, total_cents, status")
      .eq("razorpay_order_id", payment.order_id)
      .neq("payment_status", "paid")
      .maybeSingle();
    
    if (fetchError) {
      console.error("[Webhook] Failed to fetch order for capture:", fetchError.message);
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }
    
    if (!order) {
      return NextResponse.json({ error: "Order not found or already paid" }, { status: 400 });
    }
    
    if (order.status === "cancelled") {
      return NextResponse.json({ error: "Cannot capture payment for cancelled order" }, { status: 400 });
    }
    
    if (order.status === "expired") {
      console.error(`[Webhook] Attempted to capture payment for expired order ${order.id}. Payment ID: ${payment.id}. REFUND REQUIRED.`);
      return NextResponse.json({ error: "Cannot capture payment for expired order - refund required", orderId: order.id, paymentId: payment.id }, { status: 400 });
    }
    
    if (payment.currency !== "INR") {
      return NextResponse.json({ error: "Invalid currency" }, { status: 400 });
    }
    
    if (payment.amount !== order.total_cents) {
      return NextResponse.json({ error: "Payment amount mismatch" }, { status: 400 });
    }
    
    const { data, error: updateError } = await supabase
      .from("orders")
      .update({ payment_status: "paid", razorpay_payment_id: payment.id })
      .eq("razorpay_order_id", payment.order_id)
      .neq("payment_status", "paid")
      .eq("status", "placed")
      .select("id")
      .maybeSingle();
      
    if (updateError) {
      console.error("[Webhook] Failed to update order after capture:", updateError.message);
      return NextResponse.json({ error: "Failed to update order" }, { status: 500 });
    }
    
    if (data?.id) {
      // Confirmation before shipment: must not depend on Shiprocket; best-effort never throws.
      const paidOrder = await loadOrderForEmail(supabase, data.id);
      if (paidOrder && paidOrder.payment_status === "paid") {
        await enqueueOrderConfirmationEmail(paidOrder);
      }

      try {
        await enqueueShipment(data.id);
      } catch (e) {
        console.error(
          "[Webhook] enqueueShipment failed:",
          e instanceof Error ? e.message : e,
        );
        return NextResponse.json({ error: "Payment captured but shipment queue failed", orderId: data.id }, { status: 500 });
      }
    } else {
      // Expiry/cancel may have committed between the fetch and the placed-only update.
      const { data: raced, error: raceError } = await supabase
        .from("orders")
        .select("id, status")
        .eq("razorpay_order_id", payment.order_id)
        .maybeSingle();
      if (raceError) {
        console.error("[Webhook] Failed to re-read order after empty capture update:", raceError.message);
        return NextResponse.json({ error: "Database error" }, { status: 500 });
      }
      if (raced?.status === "expired" || raced?.status === "cancelled") {
        console.error(
          `[Webhook] Attempted to capture payment for ${raced.status} order ${raced.id}. Payment ID: ${payment.id}. REFUND REQUIRED.`,
        );
        return NextResponse.json(
          {
            error: `Cannot capture payment for ${raced.status} order - refund required`,
            orderId: raced.id,
            paymentId: payment.id,
          },
          { status: 400 },
        );
      }
    }
  }
  if (payment?.order_id && event.event === "payment.failed") {
    const supabase = createServiceClient();
    const { error: failError } = await supabase
      .from("orders")
      .update({ payment_status: "failed" })
      .eq("razorpay_order_id", payment.order_id)
      .eq("payment_status", "unpaid");

    if (failError) {
      console.error("[Webhook] Failed to mark payment as failed:", failError.message);
      return NextResponse.json({ error: "Failed to mark payment as failed" }, { status: 500 });
    }

    // Best-effort failed mail after the status write. Never send for paid orders.
    // Duplicate payment.failed webhooks enqueue at most once (order:{id}:failed).
    const { data: failedOrder, error: failedLoadError } = await supabase
      .from("orders")
      .select("id, email, full_name, id_text, payment_status, status")
      .eq("razorpay_order_id", payment.order_id)
      .maybeSingle();
    if (failedLoadError) {
      console.error("[Webhook] Failed to load order for payment-failed email:", failedLoadError.message);
    } else if (failedOrder) {
      const row = failedOrder as OrderEmailRow;
      // Only a still-open placed+failed order gets payment-failed mail.
      // Delayed webhooks on cancelled/expired/paid rows stay silent.
      if (row.payment_status === "failed" && row.status === "placed") {
        await enqueueOrderPaymentFailedEmail(row);
      }
    }
  }

  return NextResponse.json({ ok: true });
}
