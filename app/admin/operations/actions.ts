"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { validWeightGrams } from "@/lib/validation";
import { enqueueShipment } from "@/lib/ops/jobs";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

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
  if (error) back(error.message);
  revalidatePath("/admin/operations");
  back("Weight saved.");
}

export async function queueShipment(formData: FormData): Promise<void> {
  await requireAdmin();
  const orderId = String(formData.get("orderId") ?? "");
  const phone = String(formData.get("phone") ?? "");
  if (!orderId) back("Choose an order.");
  const service = createServiceClient();
  const { error } = await service.from("orders").update({ phone }).eq("id", orderId);
  if (error) back(error.message);
  try {
    await enqueueShipment(orderId);
  } catch (caught) {
    back(caught instanceof Error ? caught.message : "The shipment was not queued.");
  }
  revalidatePath("/admin/operations");
  back("Shipment queued. The job books it on the next run.");
}
