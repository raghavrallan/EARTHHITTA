"use server";

import { revalidatePath } from "next/cache";
import { dbMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { newsletterResult } from "@/lib/errors";
import { emailSchema, quantitySchema } from "@/lib/validation";
import type { SubscribeState } from "@/lib/types";

export type CartResult =
  | { ok: true }
  | { ok: false; error: string; code?: "auth" };

async function cartIdForUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { supabase, cartId: null as string | null };
  }
  const { data } = await supabase.from("carts").select("id").eq("user_id", user.id).maybeSingle();
  return { supabase, cartId: data?.id ?? null };
}

function refreshBag() {
  revalidatePath("/", "layout");
}

export async function addToCart(productId: string, quantity = 1): Promise<CartResult> {
  const parsed = quantitySchema.safeParse({ productId, quantity });
  if (!parsed.success) {
    return { ok: false, error: "Choose a formulation." };
  }

  const { supabase, cartId } = await cartIdForUser();
  if (!cartId) {
    return { ok: false, error: "Sign in to keep a bag.", code: "auth" };
  }

  const { error } = await supabase.rpc("upsert_cart_item", {
    p_cart_id: cartId,
    p_product_id: parsed.data.productId,
    p_add_quantity: parsed.data.quantity,
  });
  
  if (error) {
    return { ok: false, error: dbMessage(error) };
  }

  refreshBag();
  return { ok: true };
}

export async function setCartQuantity(itemId: string, quantity: number): Promise<CartResult> {
  const parsed = quantitySchema.pick({ quantity: true }).safeParse({ quantity });
  if (!parsed.success) {
    return { ok: false, error: "Quantity must be between 1 and 10." };
  }
  const id = quantitySchema.shape.productId.safeParse(itemId);
  if (!id.success) {
    return { ok: false, error: "That bag line was not found." };
  }

  const { supabase, cartId } = await cartIdForUser();
  if (!cartId) {
    return { ok: false, error: "Sign in to keep a bag.", code: "auth" };
  }

  const { error } = await supabase
    .from("cart_items")
    .update({ quantity: parsed.data.quantity })
    .eq("id", id.data)
    .eq("cart_id", cartId);

  if (error) {
    return { ok: false, error: dbMessage(error) };
  }

  refreshBag();
  return { ok: true };
}

export async function removeCartItem(itemId: string): Promise<CartResult> {
  const id = quantitySchema.shape.productId.safeParse(itemId);
  if (!id.success) {
    return { ok: false, error: "That bag line was not found." };
  }
  const { supabase, cartId } = await cartIdForUser();
  if (!cartId) {
    return { ok: false, error: "Sign in to keep a bag.", code: "auth" };
  }

  const { error } = await supabase.from("cart_items").delete().eq("id", id.data).eq("cart_id", cartId);
  if (error) {
    return { ok: false, error: dbMessage(error) };
  }
  refreshBag();
  return { ok: true };
}

export async function subscribeToSanctuary(
  _state: SubscribeState,
  formData: FormData,
): Promise<SubscribeState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) {
    return { status: "error", message: "Enter a valid email address." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("newsletter_subscribers").insert({ email: parsed.data });
  const outcome = newsletterResult(error?.code);
  if (outcome === "already") {
    return { status: "success", message: "You are already on the harvest list." };
  }
  if (outcome === "failed") {
    return { status: "error", message: "The harvest list could not be saved." };
  }

  return {
    status: "success",
    message: "Welcome to Earthhitta. A seasonal ritual note is on its way.",
  };
}
