"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { withQuery } from "@/app/admin/desk";
import { requireAdmin } from "@/lib/auth";
import {
  mapPromoDeskError,
  parseActiveFlag,
  parsePromoId,
  validatePromoDeskInput,
} from "@/lib/promo-desk";
import { createClient } from "@/lib/supabase/server";

function notice(message: string, query: Record<string, string | undefined> = {}): never {
  redirect(withQuery("/admin/promos", { ...query, notice: message }));
}

function readPromoForm(formData: FormData) {
  return validatePromoDeskInput({
    code: formData.get("code"),
    discount_type: formData.get("discount_type"),
    discount_value: formData.get("discount_value"),
    active: formData.get("active"),
    max_uses: formData.get("max_uses"),
    per_user_limit: formData.get("per_user_limit"),
    min_subtotal: formData.get("min_subtotal"),
    starts_at: formData.get("starts_at"),
    ends_at: formData.get("ends_at"),
  });
}

/** Admin: insert a new `discount_codes` row. */
export async function createPromoCode(formData: FormData): Promise<void> {
  await requireAdmin();
  const parsed = readPromoForm(formData);
  if (!parsed.ok) {
    notice(parsed.error, { edit: "new" });
  }

  const supabase = await createClient();
  const { error } = await supabase.from("discount_codes").insert({
    code: parsed.data.code,
    discount_type: parsed.data.discount_type,
    discount_value: parsed.data.discount_value,
    active: parsed.data.active,
    max_uses: parsed.data.max_uses,
    per_user_limit: parsed.data.per_user_limit,
    min_subtotal_paise: parsed.data.min_subtotal_paise,
    starts_at: parsed.data.starts_at,
    ends_at: parsed.data.ends_at,
  });

  if (error) {
    console.error("[admin/promos] create failed");
    notice(mapPromoDeskError(error), { edit: "new" });
  }

  revalidatePath("/admin/promos");
  notice("Promo code created.");
}

/** Admin: update an existing `discount_codes` row. */
export async function updatePromoCode(formData: FormData): Promise<void> {
  await requireAdmin();
  const idResult = parsePromoId(formData.get("id"));
  if (!idResult.ok) {
    notice(idResult.error);
  }
  const parsed = readPromoForm(formData);
  if (!parsed.ok) {
    notice(parsed.error, { edit: idResult.id });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("discount_codes")
    .update({
      code: parsed.data.code,
      discount_type: parsed.data.discount_type,
      discount_value: parsed.data.discount_value,
      active: parsed.data.active,
      max_uses: parsed.data.max_uses,
      per_user_limit: parsed.data.per_user_limit,
      min_subtotal_paise: parsed.data.min_subtotal_paise,
      starts_at: parsed.data.starts_at,
      ends_at: parsed.data.ends_at,
      updated_at: new Date().toISOString(),
    })
    .eq("id", idResult.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[admin/promos] update failed");
    notice(mapPromoDeskError(error), { edit: idResult.id });
  }
  if (!data) {
    notice("That promo was not found.", { edit: idResult.id });
  }

  revalidatePath("/admin/promos");
  notice("Promo code updated.");
}

/** Admin: set `active` on a promo without editing other fields. */
export async function togglePromoCodeActive(formData: FormData): Promise<void> {
  await requireAdmin();
  const idResult = parsePromoId(formData.get("id"));
  if (!idResult.ok) {
    notice(idResult.error);
  }
  const active = parseActiveFlag(formData.get("active"));

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("discount_codes")
    .update({
      active,
      updated_at: new Date().toISOString(),
    })
    .eq("id", idResult.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[admin/promos] toggle failed");
    notice(mapPromoDeskError(error));
  }
  if (!data) {
    notice("That promo was not found.");
  }

  revalidatePath("/admin/promos");
  notice(active ? "Promo code activated." : "Promo code deactivated.");
}
