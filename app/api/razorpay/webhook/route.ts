import { NextResponse } from "next/server";
import { enqueueShipment } from "@/lib/ops/jobs";
import { verifyRazorpayWebhook } from "@/lib/payments/razorpay";
import { createServiceClient } from "@/lib/supabase/service";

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
      try {
        await enqueueShipment(data.id);
      } catch {
        return NextResponse.json({ error: "Payment captured but shipment queue failed", orderId: data.id }, { status: 500 });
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
  }

  return NextResponse.json({ ok: true });
}
