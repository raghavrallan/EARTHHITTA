"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { supabaseUrl } from "@/lib/env";
import { formulationRemoval, formulationReturn, publishedFlag } from "@/lib/errors";
import { parseMoneyCents, rupeesToPaise } from "@/lib/money";
import { assignedRole } from "@/lib/navigation";
import {
  PRODUCT_IMAGES_BUCKET,
  type CatalogImageFolder,
  catalogImageObjectPath,
  isCatalogImagePathForFolder,
  parseCatalogImageUploadMeta,
  publicObjectUrl,
} from "@/lib/storage/product-images";
import { createClient } from "@/lib/supabase/server";
import { journalFormSchema, productFormSchema, seoFormSchema, settingsFormSchema, settingsWrite, validateImageUrl } from "@/lib/validation";

function notice(path: string, message: string): never {
  redirect(`${path}?notice=${encodeURIComponent(message)}`);
}

function deskReturn(formData: FormData): "/admin/products" | "/admin/operations" {
  return formulationReturn(formData.get("returnTo"));
}

async function catalogImageObjectExists(publicUrl: string): Promise<boolean> {
  try {
    const signal = AbortSignal.timeout(5000);
    const head = await fetch(publicUrl, { method: "HEAD", signal });
    if (head.ok) {
      return true;
    }
    if (head.status === 405 || head.status === 501) {
      const ranged = await fetch(publicUrl, {
        method: "GET",
        headers: { Range: "bytes=0-0" },
        signal,
      });
      return ranged.ok || ranged.status === 206;
    }
    return false;
  } catch {
    return false;
  }
}

/** Remove only paths that already passed folder validation. Never delete a raw client path. */
async function removeValidatedCatalogImage(
  folder: CatalogImageFolder,
  objectPath: string | undefined,
): Promise<string | null> {
  if (!objectPath) {
    return null;
  }
  if (!isCatalogImagePathForFolder(folder, objectPath)) {
    return null;
  }
  const supabase = await createClient();
  const { error } = await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([objectPath]);
  if (error) {
    return "The uploaded image could not be cleaned up.";
  }
  return null;
}

/**
 * Browser-direct upload: validate metadata only, return a signed upload URL.
 * Bytes never enter the Server Action body (avoids the 1 MB / Vercel 4.5 MB caps).
 */
export async function createCatalogImageUpload(input: {
  folder: string;
  fileName: string;
  type: string;
  size: number;
}): Promise<{ path: string; token: string; publicUrl: string } | { error: string }> {
  await requireAdmin();

  const parsed = parseCatalogImageUploadMeta(input);
  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const objectPath = catalogImageObjectPath(parsed.data.folder, parsed.data.type, randomUUID());
  const publicUrl = publicObjectUrl(supabaseUrl(), PRODUCT_IMAGES_BUCKET, objectPath);
  if (!validateImageUrl(publicUrl)) {
    return {
      error: "The public storage URL is not https from an allowed host. Check NEXT_PUBLIC_SUPABASE_URL.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .createSignedUploadUrl(objectPath);
  if (error || !data?.token || !data.path) {
    return { error: "The upload could not be prepared." };
  }

  return { path: data.path, token: data.token, publicUrl };
}

async function resolveImageUrlForSave(
  formData: FormData,
  folder: CatalogImageFolder,
): Promise<{ url: string; storagePath?: string } | { error: string }> {
  const storagePath = String(formData.get("imageStoragePath") ?? "").trim();
  if (!storagePath) {
    return { url: String(formData.get("imageUrl") ?? "") };
  }

  if (!isCatalogImagePathForFolder(folder, storagePath)) {
    return { error: "That image path is not allowed." };
  }

  const url = publicObjectUrl(supabaseUrl(), PRODUCT_IMAGES_BUCKET, storagePath);
  if (!validateImageUrl(url)) {
    return { error: "The public storage URL is not https from an allowed host." };
  }

  if (!(await catalogImageObjectExists(url))) {
    return { error: "That image is missing from storage." };
  }

  return { url, storagePath };
}

export async function saveProduct(formData: FormData): Promise<void> {
  await requireAdmin();
  const back = deskReturn(formData);
  const image = await resolveImageUrlForSave(formData, "products");
  if ("error" in image) {
    // Do not delete the client-sent path: it failed validation or is missing.
    notice(back, image.error);
  }

  const price = rupeesToPaise(String(formData.get("price") ?? ""));
  const parsed = productFormSchema.safeParse({
    id: formData.get("id") || undefined,
    collectionId: formData.get("collectionId"),
    slug: formData.get("slug"),
    name: formData.get("name"),
    ritual: formData.get("ritual"),
    latin: formData.get("latin"),
    badge: formData.get("badge"),
    badgeTone: formData.get("badgeTone"),
    price: String(formData.get("price") ?? ""),
    stock: formData.get("stock"),
    summary: formData.get("summary"),
    description: formData.get("description"),
    imageUrl: image.url,
    imageAlt: formData.get("imageAlt"),
    published: formData.get("published") === "on",
    sortOrder: formData.get("sortOrder") || 0,
    weightGrams: formData.get("weightGrams") || 250,
  });
  if (!parsed.success) {
    const cleanupError = await removeValidatedCatalogImage("products", image.storagePath);
    notice(back, cleanupError ?? "Check the formulation fields.");
  }
  if (price === null) {
    const cleanupError = await removeValidatedCatalogImage("products", image.storagePath);
    notice(back, cleanupError ?? "Enter a price above zero.");
  }

  const row = {
    collection_id: parsed.data.collectionId,
    slug: parsed.data.slug,
    name: parsed.data.name,
    ritual: parsed.data.ritual,
    latin: parsed.data.latin,
    badge: parsed.data.badge,
    badge_tone: parsed.data.badgeTone,
    price_cents: price,
    stock: parsed.data.stock,
    summary: parsed.data.summary,
    description: parsed.data.description,
    image_url: parsed.data.imageUrl,
    image_alt: parsed.data.imageAlt,
    published: parsed.data.published,
    sort_order: parsed.data.sortOrder,
    weight_grams: parsed.data.weightGrams,
  };

  const supabase = await createClient();
  const write = parsed.data.id
    ? await supabase.from("products").update(row).eq("id", parsed.data.id)
    : await supabase.from("products").insert(row);

  if (write.error) {
    const cleanupError = await removeValidatedCatalogImage("products", image.storagePath);
    notice(back, cleanupError ?? "The formulation could not be saved. The slug may already exist.");
  }

  revalidatePath("/", "layout");
  notice(back, "Formulation saved.");
}

export async function deleteProduct(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const back = deskReturn(formData);
  const supabase = await createClient();
  const { error } = await supabase.from("products").delete().eq("id", id);
  const removal = formulationRemoval(error?.code);
  if (removal === "archive") {
    const archived = await supabase.from("products").update({ published: false }).eq("id", id);
    if (archived.error) {
      notice(back, "This formulation is on an order and could not be archived.");
    }
    revalidatePath("/", "layout");
    notice(back, "This formulation is on an order, so it was archived instead of deleted.");
  }
  if (removal === "failed") {
    notice(back, "The formulation could not be deleted.");
  }
  revalidatePath("/", "layout");
  notice(back, "Formulation deleted.");
}

export async function setProductListed(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const published = publishedFlag(formData.get("published"));
  const back = deskReturn(formData);
  if (!id) {
    notice(back, "Choose a formulation.");
  }
  const supabase = await createClient();
  const { error } = await supabase.from("products").update({ published }).eq("id", id);
  if (error) {
    notice(back, "The formulation could not be updated.");
  }
  revalidatePath("/", "layout");
  notice(back, published ? "Formulation is on the shop again." : "Formulation archived. It is hidden from the shop.");
}

export async function saveJournal(formData: FormData): Promise<void> {
  await requireAdmin();
  const image = await resolveImageUrlForSave(formData, "journal");
  if ("error" in image) {
    // Do not delete the client-sent path: it failed validation or is missing.
    notice("/admin/journal", image.error);
  }

  const parsed = journalFormSchema.safeParse({
    id: formData.get("id") || undefined,
    slug: formData.get("slug"),
    category: formData.get("category"),
    title: formData.get("title"),
    excerpt: formData.get("excerpt"),
    body: formData.get("body"),
    readMinutes: formData.get("readMinutes"),
    imageUrl: image.url,
    imageAlt: formData.get("imageAlt"),
    published: formData.get("published") === "on",
  });
  if (!parsed.success) {
    const cleanupError = await removeValidatedCatalogImage("journal", image.storagePath);
    notice("/admin/journal", cleanupError ?? "Check the essay fields.");
  }

  const row = {
    slug: parsed.data.slug,
    category: parsed.data.category,
    title: parsed.data.title,
    excerpt: parsed.data.excerpt,
    body: parsed.data.body,
    read_minutes: parsed.data.readMinutes,
    image_url: parsed.data.imageUrl,
    image_alt: parsed.data.imageAlt,
    published: parsed.data.published,
    published_at: parsed.data.published ? new Date().toISOString() : null,
  };

  const supabase = await createClient();
  const write = parsed.data.id
    ? await supabase.from("journal_posts").update(row).eq("id", parsed.data.id)
    : await supabase.from("journal_posts").insert(row);
  if (write.error) {
    const cleanupError = await removeValidatedCatalogImage("journal", image.storagePath);
    notice("/admin/journal", cleanupError ?? "The essay could not be saved.");
  }
  revalidatePath("/", "layout");
  notice("/admin/journal", "Essay saved.");
}

export async function saveSeo(formData: FormData): Promise<void> {
  await requireAdmin();
  const parsed = seoFormSchema.safeParse({
    path: formData.get("path"),
    title: formData.get("title"),
    description: formData.get("description"),
  });
  if (!parsed.success) {
    notice("/admin/seo", "Check the path, title, and description.");
  }

  const supabase = await createClient();
  const { error } = await supabase.from("seo_entries").upsert({
    path: parsed.data.path,
    title: parsed.data.title,
    description: parsed.data.description,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    notice("/admin/seo", "The search entry could not be saved.");
  }
  revalidatePath("/", "layout");
  notice("/admin/seo", "Search entry saved.");
}

export async function saveSettings(formData: FormData): Promise<void> {
  await requireAdmin();
  const parsed = settingsFormSchema.safeParse({
    announcement: formData.get("announcement"),
    freeShipping: formData.get("freeShipping"),
    shipping: formData.get("shipping"),
    minimumOrder: formData.get("minimumOrder"),
    taxRateBps: formData.get("taxRateBps"),
    lowStockThreshold: formData.get("lowStockThreshold"),
  });
  if (!parsed.success) {
    notice("/admin/settings", "Check the announcement, shipping, minimum order, tax, and low-stock fields.");
  }
  const freeShipping = parseMoneyCents(parsed.data.freeShipping);
  const shipping = parseMoneyCents(parsed.data.shipping);
  const minimumOrder = parseMoneyCents(parsed.data.minimumOrder);
  if (freeShipping === null || shipping === null || minimumOrder === null) {
    notice("/admin/settings", "Enter amounts in rupees.");
  }
  if (minimumOrder < 0) {
    notice("/admin/settings", "Minimum order must be at least zero.");
  }

  const supabase = await createClient();
  // Currency is omitted on purpose. This save must not change store_settings.currency.
  const { data, error } = await supabase
    .from("store_settings")
    .update(
      settingsWrite({
        announcement: parsed.data.announcement,
        freeShippingCents: freeShipping,
        shippingCents: shipping,
        minimumOrderCents: minimumOrder,
        taxRateBps: parsed.data.taxRateBps,
        lowStockThreshold: parsed.data.lowStockThreshold,
      }),
    )
    .eq("id", 1)
    .select("id");
  if (error || !data?.length) {
    notice("/admin/settings", "Settings could not be saved.");
  }
  revalidatePath("/", "layout");
  notice("/admin/settings", "Settings saved.");
}

export async function setRole(formData: FormData): Promise<void> {
  await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const role = assignedRole(formData.get("role"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_customer_role", { p_user: userId, p_role: role });
  if (error) {
    notice("/admin/customers", error.message);
  }
  notice("/admin/customers", "Role updated.");
}

export async function fulfillOrderAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const orderId = String(formData.get("orderId") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("fulfill_order", { p_order: orderId });
  if (error) {
    notice("/admin/orders", error.message);
  }
  revalidatePath("/", "layout");
  notice("/admin/orders", "Order fulfilled.");
}

export async function cancelOrderAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const orderId = String(formData.get("orderId") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_order", { p_order: orderId });
  if (error) {
    notice("/admin/orders", error.message);
  }
  revalidatePath("/", "layout");
  notice("/admin/orders", "Order cancelled.");
}
