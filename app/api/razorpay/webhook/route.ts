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
    payload?: { payment?: { entity?: { id?: string; order_id?: string } } };
  };
  const payment = event.payload?.payment?.entity;
  if (payment?.order_id && event.event === "payment.captured" && payment.id) {
    const supabase = createServiceClient();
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
