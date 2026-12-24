"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { dbMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { wishlistToggleSchema } from "@/lib/validation";

export type WishlistToggleResult =
  | { ok: true; saved: boolean }
  | { ok: false; error: string; code?: "auth" };

function revalidateWishlist(productSlug?: string | null) {
  revalidatePath("/account/wishlist");
  revalidatePath("/shop");
  if (productSlug) {
    revalidatePath(`/products/${productSlug}`);
  }
}

async function productSlugForId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  productId: string,
): Promise<string | null> {
  const { data } = await supabase.from("products").select("slug").eq("id", productId).maybeSingle();
  return data?.slug ?? null;
}

/**
 * Insert or delete a wishlist row for the signed-in owner.
 * Never reserves or decrements stock.
 */
export async function toggleWishlistItem(productId: string): Promise<WishlistToggleResult> {
  const parsed = wishlistToggleSchema.safeParse({ productId });
  if (!parsed.success) {
    return { ok: false, error: "Choose a formulation." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Sign in to save formulations.", code: "auth" };
  }

  const slug = await productSlugForId(supabase, parsed.data.productId);

  const { data: existing, error: existingError } = await supabase
    .from("wishlist_items")
    .select("id")
    .eq("user_id", user.id)
    .eq("product_id", parsed.data.productId)
    .maybeSingle();
  if (existingError) {
    return { ok: false, error: dbMessage(existingError) };
  }

  if (existing) {
    const { error } = await supabase
      .from("wishlist_items")
      .delete()
      .eq("id", existing.id)
      .eq("user_id", user.id);
    if (error) {
      return { ok: false, error: dbMessage(error) };
    }
    revalidateWishlist(slug);
    return { ok: true, saved: false };
  }

  const { error } = await supabase.from("wishlist_items").insert({
    user_id: user.id,
    product_id: parsed.data.productId,
  });
  if (error) {
    return { ok: false, error: dbMessage(error) };
  }

  revalidateWishlist(slug);
  return { ok: true, saved: true };
}

/** Form-friendly remove from `/account/wishlist` (requires session). */
export async function removeWishlistItem(formData: FormData): Promise<void> {
  const profile = await requireProfile("/account/wishlist");
  const parsed = wishlistToggleSchema.safeParse({
    productId: formData.get("productId"),
  });
  if (!parsed.success) {
    redirect(`/account/wishlist?notice=${encodeURIComponent("Choose a formulation to remove.")}`);
  }

  const supabase = await createClient();
  const slug = await productSlugForId(supabase, parsed.data.productId);
  const { data, error } = await supabase
    .from("wishlist_items")
    .delete()
    .eq("user_id", profile.id)
    .eq("product_id", parsed.data.productId)
    .select("id")
    .maybeSingle();
  if (error) {
    redirect(`/account/wishlist?notice=${encodeURIComponent(dbMessage(error))}`);
  }
  if (!data) {
    redirect(`/account/wishlist?notice=${encodeURIComponent("That saved item was not found.")}`);
  }

  revalidateWishlist(slug);
  redirect(`/account/wishlist?notice=${encodeURIComponent("Removed from saved items.")}`);
}
