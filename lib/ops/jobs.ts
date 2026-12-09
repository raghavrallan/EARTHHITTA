import { createShiprocketOrder, shiprocketConfigured, shiprocketTrack } from "@/lib/delivery/shiprocket";
import { createServiceClient } from "@/lib/supabase/service";

interface OpsJob {
  id: string;
  kind: "book_shipment" | "sync_tracking";
  payload: { orderId?: string };
  attempts: number;
}

function splitName(fullName: string): { name: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  return { name: parts[0] ?? "Customer", lastName: parts.slice(1).join(" ") || "Order" };
}

function shipmentStatus(raw: string): "in_transit" | "delivered" | "returned" | "cancelled" | "booked" {
  const value = raw.toLowerCase();
  if (value.includes("deliver")) return "delivered";
  if (value.includes("rto") || value.includes("return")) return "returned";
  if (value.includes("cancel")) return "cancelled";
  if (value.includes("transit") || value.includes("out for") || value.includes("picked")) return "in_transit";
  return "booked";
}

async function bookShipment(orderId: string): Promise<void> {
  const supabase = createServiceClient();
  const { data: settings, error: settingsError } = await supabase
    .from("store_settings")
    .select("currency")
    .eq("id", 1)
    .single();
  if (settingsError) throw new Error(settingsError.message);
  if (settings.currency !== "INR") {
    throw new Error("The catalog currency must be INR before a courier is booked.");
  }
  if (!shiprocketConfigured()) {
    throw new Error("Set SHIPROCKET_EMAIL, SHIPROCKET_PASSWORD, and SHIPROCKET_PICKUP_LOCATION.");
  }

  const { data: order, error } = await supabase
    .from("orders")
    .select("id, email, full_name, line1, city, region, postal_code, country, phone, payment_status, status, subtotal_cents, created_at, order_items(name, quantity, unit_price_cents, product_id, products(weight_grams))")
    .eq("id", orderId)
    .single();
  if (error || !order) throw new Error(error?.message ?? "Order not found.");
  if (order.status !== "placed") {
    throw new Error("The order is not in placed status. Only placed orders can be shipped.");
  }
  if (order.payment_status !== "paid") {
    throw new Error("The order is not paid. Razorpay has to capture it before a courier is booked.");
  }
  const digits = String(order.phone ?? "").replace(/\D/g, "");
  if (digits.length < 10) {
    throw new Error("The order needs a 10-digit phone before Shiprocket will book it.");
  }

  const items = (order.order_items ?? []) as {
    name: string;
    quantity: number;
    unit_price_cents: number;
    product_id: string | null;
    products: { weight_grams: number } | { weight_grams: number }[] | null;
  }[];
  const grams = items.reduce((sum, item) => {
    const product = Array.isArray(item.products) ? item.products[0] : item.products;
    return sum + (product?.weight_grams ?? 250) * item.quantity;
  }, 0);
  const names = splitName(order.full_name);
  const booked = await createShiprocketOrder({
    orderId: order.id.replace(/-/g, "").slice(0, 20),
    orderDate: order.created_at.slice(0, 16).replace("T", " "),
    name: names.name,
    lastName: names.lastName,
    address: order.line1,
    city: order.city,
    state: order.region,
    pincode: order.postal_code,
    country: order.country,
    email: order.email,
    phone: digits,
    subtotalRupees: order.subtotal_cents / 100,
    weightKg: Math.max(grams / 1000, 0.05),
    lines: items.map((item) => ({
      name: item.name,
      sku: (item.product_id ?? item.name).replace(/-/g, "").slice(0, 20),
      units: item.quantity,
      sellingPriceRupees: item.unit_price_cents / 100,
    })),
  });

  const { error: shipmentError } = await supabase.from("shipments").upsert(
    {
      order_id: order.id,
      provider: "shiprocket",
      provider_order_id: booked.providerOrderId,
      awb: booked.awb,
      courier: booked.courier,
      status: booked.awb ? "booked" : "queued",
      last_error: null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "order_id" },
  );
  if (shipmentError) throw new Error(shipmentError.message);

  if (booked.awb) {
    await supabase.rpc("enqueue_ops_job", {
      p_kind: "sync_tracking",
      p_payload: { orderId: order.id },
      p_run_after: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    });
  }
}

async function syncTracking(orderId: string): Promise<void> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("shipments").select("awb, status").eq("order_id", orderId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.awb || data.status === "delivered" || data.status === "cancelled") return;
  const raw = await shiprocketTrack(data.awb);
  const next = shipmentStatus(raw);
  const { error: updateError } = await supabase
    .from("shipments")
    .update({ status: next, courier_status: raw, updated_at: new Date().toISOString(), last_error: null })
    .eq("order_id", orderId);
  if (updateError) throw new Error(updateError.message);
  if (next !== "delivered" && next !== "cancelled" && next !== "returned") {
    await supabase.rpc("enqueue_ops_job", {
      p_kind: "sync_tracking",
      p_payload: { orderId },
      p_run_after: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    });
  }
}

async function handle(job: OpsJob): Promise<void> {
  const orderId = job.payload.orderId;
  if (!orderId) throw new Error("The job has no order.");
  if (job.kind === "book_shipment") {
    await bookShipment(orderId);
    return;
  }
  await syncTracking(orderId);
}

export async function runOpsJobs(limit = 10): Promise<{ claimed: number; done: number; retried: number }> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("claim_ops_jobs", { p_limit: limit });
  if (error) throw new Error(error.message);
  const jobs = (data ?? []) as OpsJob[];
  let done = 0;
  let retried = 0;
  for (const job of jobs) {
    try {
      await handle(job);
      await supabase.from("ops_jobs").update({ status: "done", last_error: null }).eq("id", job.id);
      done += 1;
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Job failed.";
      const failed = job.attempts >= 5;
      await supabase
        .from("ops_jobs")
        .update({
          status: failed ? "failed" : "queued",
          last_error: message,
          run_after: new Date(Date.now() + 60_000).toISOString(),
        })
        .eq("id", job.id);
      if (failed) {
        await supabase
          .from("shipments")
          .update({ status: "failed", last_error: message, updated_at: new Date().toISOString() })
          .eq("order_id", job.payload.orderId ?? "");
      }
      retried += 1;
    }
  }
  return { claimed: jobs.length, done, retried };
}

export async function enqueueShipment(orderId: string): Promise<void> {
  const supabase = createServiceClient();
  const { error: shipmentError } = await supabase.from("shipments").upsert(
    { order_id: orderId, provider: "shiprocket", status: "queued", updated_at: new Date().toISOString() },
    { onConflict: "order_id" },
  );
  if (shipmentError) throw new Error(shipmentError.message);
  const { error } = await supabase.rpc("enqueue_ops_job", {
    p_kind: "book_shipment",
    p_payload: { orderId },
  });
  if (error) throw new Error(error.message);
}
