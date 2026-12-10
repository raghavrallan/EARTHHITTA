"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { formulationRemoval, formulationReturn, publishedFlag } from "@/lib/errors";
import { parseMoneyCents, rupeesToPaise } from "@/lib/money";
import { assignedRole } from "@/lib/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  collectionFormSchema,
  journalFormSchema,
  productFormSchema,
  seoFormSchema,
  settingsFormSchema,
  settingsWrite,
} from "@/lib/validation";

function notice(path: string, message: string): never {
  redirect(`${path}?notice=${encodeURIComponent(message)}`);
}

function deskReturn(formData: FormData): "/admin/products" | "/admin/operations" {
  return formulationReturn(formData.get("returnTo"));
}

export async function saveProduct(formData: FormData): Promise<void> {
  await requireAdmin();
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
    imageUrl: formData.get("imageUrl"),
    imageAlt: formData.get("imageAlt"),
    published: formData.get("published") === "on",
    sortOrder: formData.get("sortOrder") || 0,
    weightGrams: formData.get("weightGrams") || 250,
  });
  const back = deskReturn(formData);
  if (!parsed.success) {
    notice(back, "Check the formulation fields.");
  }
  if (price === null) {
    notice(back, "Enter a price above zero.");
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
    notice(back, "The formulation could not be saved. The slug may already exist.");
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
  const parsed = journalFormSchema.safeParse({
    id: formData.get("id") || undefined,
    slug: formData.get("slug"),
    category: formData.get("category"),
    title: formData.get("title"),
    author: String(formData.get("author") ?? ""),
    excerpt: formData.get("excerpt"),
    body: formData.get("body"),
    readMinutes: formData.get("readMinutes"),
    imageUrl: formData.get("imageUrl"),
    imageAlt: formData.get("imageAlt"),
    published: formData.get("published") === "on",
  });
  if (!parsed.success) {
    notice("/admin/journal", "Check the essay fields.");
  }

  const row = {
    slug: parsed.data.slug,
    category: parsed.data.category,
    title: parsed.data.title,
    author: parsed.data.author,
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
    notice("/admin/journal", "The essay could not be saved.");
  }
  revalidatePath("/", "layout");
  notice("/admin/journal", "Essay saved.");
}

export async function saveCollection(formData: FormData): Promise<void> {
  await requireAdmin();
  const parsed = collectionFormSchema.safeParse({
    id: formData.get("id"),
    slug: formData.get("slug"),
    name: formData.get("name"),
    headline: String(formData.get("headline") ?? ""),
    eyebrow: formData.get("eyebrow"),
    description: formData.get("description"),
    imageUrl: formData.get("imageUrl"),
    imageAlt: formData.get("imageAlt"),
    sortOrder: formData.get("sortOrder"),
  });
  if (!parsed.success) {
    notice("/admin/collections", "Check the collection fields.");
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("collections")
    .update({
      slug: parsed.data.slug,
      name: parsed.data.name,
      headline: parsed.data.headline,
      eyebrow: parsed.data.eyebrow,
      description: parsed.data.description,
      image_url: parsed.data.imageUrl,
      image_alt: parsed.data.imageAlt,
      sort_order: parsed.data.sortOrder,
    })
    .eq("id", parsed.data.id);
  if (error) {
    notice("/admin/collections", "The collection could not be saved.");
  }
  revalidatePath("/", "layout");
  notice("/admin/collections", "Collection saved.");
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
