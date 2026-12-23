"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { canQueueShipment, mapQueueShipmentError } from "@/app/admin/desk";
import { requireAdmin } from "@/lib/auth";
import { enqueueShipment } from "@/lib/ops/jobs";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { queueShipmentSchema, validWeightGrams } from "@/lib/validation";

function back(message: string): never {
  redirect(`/admin/operations?notice=${encodeURIComponent(message)}`);
}

export async function saveWeight(formData: FormData): Promise<void> {
  await requireAdmin();
  const productId = String(formData.get("productId") ?? "");
  const grams = Number(formData.get("weightGrams"));
  if (!productId || !validWeightGrams(grams)) {
    back("Enter a weight from 1 to 20000 grams.");
  }
  const supabase = await createClient();
  const { error } = await supabase.from("products").update({ weight_grams: grams }).eq("id", productId);
  if (error) back("The weight could not be saved.");
  revalidatePath("/admin/operations");
  back("Weight saved.");
}

export async function queueShipment(formData: FormData): Promise<void> {
  await requireAdmin();
  const parsed = queueShipmentSchema.safeParse({
    orderId: formData.get("orderId"),
    phone: formData.get("phone") ?? "",
  });
  if (!parsed.success) {
    const phoneIssue = parsed.error.issues.find((issue) => issue.path[0] === "phone");
    back(phoneIssue ? phoneIssue.message : "Choose an order.");
  }

  const supabase = await createClient();
  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id, status, payment_status")
    .eq("id", parsed.data.orderId)
    .maybeSingle();
  if (orderError) {
    back("The order could not be loaded.");
  }
  if (!order || !canQueueShipment(order)) {
    back("Queue shipment only for placed, paid orders.");
  }

  let service;
  try {
    service = createServiceClient();
  } catch {
    back("The shipment could not be queued.");
  }
  const phone = parsed.data.phone.trim();
  if (phone) {
    const { error } = await service.from("orders").update({ phone }).eq("id", parsed.data.orderId);
    if (error) back(mapQueueShipmentError(error.message));
  }
  try {
    await enqueueShipment(parsed.data.orderId);
  } catch (caught) {
    back(caught instanceof Error ? mapQueueShipmentError(caught.message) : "The shipment could not be queued.");
  }
  revalidatePath("/admin/operations");
  revalidatePath("/admin/orders");
  back("Shipment queued. The job books it on the next run.");
}
