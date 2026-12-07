import { razorpayConfigured } from "@/lib/payments/razorpay";
import { createClient } from "@/lib/supabase/server";

export async function checkoutChargesCard(): Promise<boolean> {
  if (!razorpayConfigured()) {
    return false;
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("store_settings").select("currency").eq("id", 1).maybeSingle();
  if (error || !data) {
    return false;
  }
  return (data as { currency?: string }).currency === "INR";
}
