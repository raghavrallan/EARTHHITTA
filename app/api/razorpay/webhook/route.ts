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
    
    const { data: order } = await supabase
      .from("orders")
      .select("id, total_cents")
      .eq("razorpay_order_id", payment.order_id)
      .neq("payment_status", "paid")
      .maybeSingle();
    
    if (!order) {
      return NextResponse.json({ error: "Order not found or already paid" }, { status: 400 });
    }
    
    if (payment.currency !== "INR") {
      return NextResponse.json({ error: "Invalid currency" }, { status: 400 });
    }
    
    if (payment.amount !== order.total_cents) {
      return NextResponse.json({ error: "Payment amount mismatch" }, { status: 400 });
    }
    
    const { data } = await supabase
      .from("orders")
      .update({ payment_status: "paid", razorpay_payment_id: payment.id })
      .eq("razorpay_order_id", payment.order_id)
      .neq("payment_status", "paid")
      .select("id")
      .maybeSingle();
    if (data?.id) {
      await enqueueShipment(data.id);
    }
  }
  if (payment?.order_id && event.event === "payment.failed") {
    const supabase = createServiceClient();
    await supabase
      .from("orders")
      .update({ payment_status: "failed" })
      .eq("razorpay_order_id", payment.order_id)
      .eq("payment_status", "unpaid");
  }

  return NextResponse.json({ ok: true });
}
