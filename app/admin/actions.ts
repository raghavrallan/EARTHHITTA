"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { journalPublishedAt, mapOrderActionError, orderActionNotice, withQuery } from "@/app/admin/desk";
import { requireAdmin } from "@/lib/auth";
import {
  deskDraftFitsCookie,
  firstZodMessage,
  formulationSaveMessage,
  JOURNAL_DRAFT_COOKIE,
  PRODUCT_DRAFT_COOKIE,
  seoSaveMessage,
} from "@/lib/desk-helpers";
import { formulationRemoval, formulationReturn, publishedFlag } from "@/lib/errors";
import { parseMoneyCents, rupeesToPaise } from "@/lib/money";
import { assignedRole } from "@/lib/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  adminOrderIdSchema,
  collectionFormSchema,
  journalFormSchema,
  productFormSchema,
  seoFormSchema,
  settingsFormSchema,
  settingsWrite,
} from "@/lib/validation";

function notice(path: string, message: string, query: Record<string, string | undefined> = {}): never {
  redirect(withQuery(path, { ...query, notice: message }));
}

function deskReturn(formData: FormData): "/admin/products" | "/admin/operations" {
  return formulationReturn(formData.get("returnTo"));
}

function productDraftPayload(formData: FormData) {
  return {
    id: String(formData.get("id") ?? ""),
    collectionId: String(formData.get("collectionId") ?? ""),
    slug: String(formData.get("slug") ?? ""),
    name: String(formData.get("name") ?? ""),
    ritual: String(formData.get("ritual") ?? ""),
    latin: String(formData.get("latin") ?? ""),
    badge: String(formData.get("badge") ?? ""),
    badgeTone: String(formData.get("badgeTone") ?? ""),
    price: String(formData.get("price") ?? ""),
    stock: String(formData.get("stock") ?? ""),
    summary: String(formData.get("summary") ?? ""),
    description: String(formData.get("description") ?? ""),
    imageUrl: String(formData.get("imageUrl") ?? ""),
    imageAlt: String(formData.get("imageAlt") ?? ""),
    published: formData.get("published") === "on",
    sortOrder: String(formData.get("sortOrder") ?? "0"),
    weightGrams: String(formData.get("weightGrams") ?? "250"),
  };
}

function journalDraftPayload(formData: FormData) {
  return {
    id: String(formData.get("id") ?? ""),
    slug: String(formData.get("slug") ?? ""),
    category: String(formData.get("category") ?? ""),
    title: String(formData.get("title") ?? ""),
    author: String(formData.get("author") ?? ""),
    excerpt: String(formData.get("excerpt") ?? ""),
    body: String(formData.get("body") ?? ""),
    readMinutes: String(formData.get("readMinutes") ?? ""),
    imageUrl: String(formData.get("imageUrl") ?? ""),
    imageAlt: String(formData.get("imageAlt") ?? ""),
    published: formData.get("published") === "on",
  };
}

async function storeDraft(name: string, value: unknown): Promise<boolean> {
  if (!deskDraftFitsCookie(value)) {
    return false;
  }
  const jar = await cookies();
  jar.set(name, JSON.stringify(value), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 30,
  });
  return true;
}

function draftNotice(message: string, stored: boolean): string {
  if (stored) {
    return message;
  }
  return `${message} The draft was too large to keep in the browser; re-enter long fields.`;
}

export async function clearProductDraft(): Promise<void> {
  await requireAdmin();
  const jar = await cookies();
  jar.delete(PRODUCT_DRAFT_COOKIE);
}

export async function clearJournalDraft(): Promise<void> {
  await requireAdmin();
  const jar = await cookies();
  jar.delete(JOURNAL_DRAFT_COOKIE);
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
  const edit = String(formData.get("id") || "new");
  if (!parsed.success) {
    const stored = await storeDraft(PRODUCT_DRAFT_COOKIE, productDraftPayload(formData));
    notice(back, draftNotice(formulationSaveMessage(parsed.error), stored), { edit });
  }
  if (price === null) {
    const stored = await storeDraft(PRODUCT_DRAFT_COOKIE, productDraftPayload(formData));
    notice(back, draftNotice("Enter a price above zero.", stored), { edit });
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
    const stored = await storeDraft(PRODUCT_DRAFT_COOKIE, productDraftPayload(formData));
    notice(back, draftNotice(formulationSaveMessage(write.error), stored), { edit });
  }

  const jar = await cookies();
  jar.delete(PRODUCT_DRAFT_COOKIE);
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
  const edit = String(formData.get("id") || "new");
  if (!parsed.success) {
    const stored = await storeDraft(JOURNAL_DRAFT_COOKIE, journalDraftPayload(formData));
    notice("/admin/journal", draftNotice(firstZodMessage(parsed.error, "Check the essay fields."), stored), { edit });
  }

  const supabase = await createClient();
  let wasPublished = false;
  let previousPublishedAt: string | null = null;
  if (parsed.data.id) {
    const existing = await supabase
      .from("journal_posts")
      .select("published, published_at")
      .eq("id", parsed.data.id)
      .maybeSingle();
    if (existing.error) {
      notice("/admin/journal", "The essay could not be saved.");
    }
    wasPublished = existing.data?.published === true;
    previousPublishedAt = existing.data?.published_at ?? null;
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
    published_at: journalPublishedAt({
      published: parsed.data.published,
      wasPublished,
      previousPublishedAt,
      nowIso: new Date().toISOString(),
    }),
  };

  const write = parsed.data.id
    ? await supabase.from("journal_posts").update(row).eq("id", parsed.data.id)
    : await supabase.from("journal_posts").insert(row);
  if (write.error) {
    const stored = await storeDraft(JOURNAL_DRAFT_COOKIE, journalDraftPayload(formData));
    notice("/admin/journal", draftNotice("The essay could not be saved.", stored), { edit });
  }
  const jar = await cookies();
  jar.delete(JOURNAL_DRAFT_COOKIE);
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
  const originalPath = String(formData.get("originalPath") ?? "").trim();
  const parsed = seoFormSchema.safeParse({
    path: formData.get("path"),
    title: formData.get("title"),
    description: formData.get("description"),
  });
  if (!parsed.success) {
    notice("/admin/seo", "Check the path, title, and description.", originalPath ? { edit: originalPath } : { edit: "new" });
  }

  const supabase = await createClient();
  const stamp = {
    path: parsed.data.path,
    title: parsed.data.title,
    description: parsed.data.description,
    updated_at: new Date().toISOString(),
  };

  if (originalPath && originalPath !== parsed.data.path) {
    const { data, error } = await supabase.from("seo_entries").update(stamp).eq("path", originalPath).select("path");
    if (error) {
      notice("/admin/seo", seoSaveMessage(error), {
        edit: originalPath,
      });
    }
    if (!data?.length) {
      notice("/admin/seo", "The search entry could not be saved.", { edit: originalPath });
    }
  } else if (originalPath) {
    const { data, error } = await supabase
      .from("seo_entries")
      .update({
        title: stamp.title,
        description: stamp.description,
        updated_at: stamp.updated_at,
      })
      .eq("path", originalPath)
      .select("path");
    if (error || !data?.length) {
      notice("/admin/seo", "The search entry could not be saved.", { edit: originalPath });
    }
  } else {
    const { error } = await supabase.from("seo_entries").insert(stamp);
    if (error) {
      notice("/admin/seo", seoSaveMessage(error), { edit: "new" });
    }
  }

  revalidatePath("/", "layout");
  notice("/admin/seo", "Search entry saved.");
}

export async function deleteSeo(formData: FormData): Promise<void> {
  await requireAdmin();
  const path = String(formData.get("path") ?? "").trim();
  if (!path.startsWith("/")) {
    notice("/admin/seo", "Choose a search path to delete.");
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("seo_entries").delete().eq("path", path).select("path");
  if (error) {
    notice("/admin/seo", "The search entry could not be deleted.", { edit: path });
  }
  if (!data?.length) {
    notice("/admin/seo", "That search entry was not found.", { edit: path });
  }
  revalidatePath("/", "layout");
  notice("/admin/seo", "Search entry deleted.");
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
  const parsed = adminOrderIdSchema.safeParse({ orderId: formData.get("orderId") });
  if (!parsed.success) {
    notice("/admin/orders", "Choose an order.");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("fulfill_order", { p_order: parsed.data.orderId });
  if (error) {
    notice("/admin/orders", mapOrderActionError(error.message));
  }
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
  redirect(orderActionNotice("/admin/orders", "Order fulfilled."));
}

export async function cancelOrderAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const parsed = adminOrderIdSchema.safeParse({ orderId: formData.get("orderId") });
  if (!parsed.success) {
    notice("/admin/orders", "Choose an order.");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_order", { p_order: parsed.data.orderId });
  if (error) {
    notice("/admin/orders", mapOrderActionError(error.message));
  }
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
  redirect(orderActionNotice("/admin/orders", "Order cancelled."));
}
