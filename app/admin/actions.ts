"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import {
  CACHE_TAG_CATEGORIES,
  CACHE_TAG_HOME,
  CACHE_TAG_JOURNAL,
  CACHE_TAG_PRODUCTS,
  CACHE_TAG_SEO,
  journalPostCacheTag,
  productCacheTag,
  reviewsCacheTag,
  updatePublicCatalogTags,
  type PublicCatalogTag,
} from "@/lib/cache/public-catalog";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  journalPublishedAt,
  mapOrderActionError,
  orderActionNotice,
  ordersActionReturnQuery,
  withQuery,
} from "@/app/admin/desk";
import { requireAdmin } from "@/lib/auth";
import {
  deskDraftFitsCookie,
  firstZodMessage,
  formulationSaveMessage,
  JOURNAL_DRAFT_COOKIE,
  PRODUCT_DRAFT_COOKIE,
  seoSaveMessage,
} from "@/lib/desk-helpers";
import { enqueueOrderCancelledEmail } from "@/lib/email/hooks";
import { supabaseUrl } from "@/lib/env";
import { formulationRemoval, formulationReturn, publishedFlag } from "@/lib/errors";
import { parseMoneyCents, rupeesToPaise } from "@/lib/money";
import { assignedRole } from "@/lib/navigation";
import {
  computeBulkStockDeltas,
  validateBulkCatalogMutation,
} from "@/lib/bulk-catalog";
import { shouldRecordStockDelta } from "@/lib/stock-ledger";
import { resolveDeletableOrphanPaths } from "@/lib/orphan-media-scan";
import {
  PRODUCT_IMAGES_BUCKET,
  type CatalogImageFolder,
  catalogImageObjectPath,
  isCatalogImagePathForFolder,
  parseCatalogImageUploadMeta,
  publicObjectUrl,
} from "@/lib/storage/product-images";
import { createClient } from "@/lib/supabase/server";
import {
  journalFormSchema,
  productFormSchema,
  reviewDeleteSchema,
  seoFormSchema,
  settingsFormSchema,
  settingsWrite,
  adminOrderIdSchema,
  collectionFormSchema,
  validateImageUrl,
} from "@/lib/validation";

function notice(path: string, message: string, query: Record<string, string | undefined> = {}): never {
  redirect(withQuery(path, { ...query, notice: message }));
}

function deskReturn(formData: FormData): "/admin/products" | "/admin/operations" {
  return formulationReturn(formData.get("returnTo"));
}

function productDraftPayload(formData: FormData, options?: { clearImageUrl?: boolean }) {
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
    // After orphan cleanup the Storage object is gone — do not restore its public URL.
    imageUrl: options?.clearImageUrl ? "" : String(formData.get("imageUrl") ?? ""),
    imageAlt: String(formData.get("imageAlt") ?? ""),
    published: formData.get("published") === "on",
    sortOrder: String(formData.get("sortOrder") ?? "0"),
    weightGrams: String(formData.get("weightGrams") ?? "250"),
  };
}

function journalDraftPayload(formData: FormData, options?: { clearImageUrl?: boolean }) {
  return {
    id: String(formData.get("id") ?? ""),
    slug: String(formData.get("slug") ?? ""),
    category: String(formData.get("category") ?? ""),
    title: String(formData.get("title") ?? ""),
    author: String(formData.get("author") ?? ""),
    excerpt: String(formData.get("excerpt") ?? ""),
    body: String(formData.get("body") ?? ""),
    readMinutes: String(formData.get("readMinutes") ?? ""),
    imageUrl: options?.clearImageUrl ? "" : String(formData.get("imageUrl") ?? ""),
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
  const back = deskReturn(formData);
  const edit = String(formData.get("id") || "new");
  const image = await resolveImageUrlForSave(formData, "products");
  if ("error" in image) {
    // Do not delete the client-sent path: it failed validation or is missing.
    const stored = await storeDraft(PRODUCT_DRAFT_COOKIE, productDraftPayload(formData));
    notice(back, draftNotice(image.error, stored), { edit });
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
    const stored = await storeDraft(
      PRODUCT_DRAFT_COOKIE,
      productDraftPayload(formData, { clearImageUrl: Boolean(image.storagePath) }),
    );
    notice(back, draftNotice(cleanupError ?? formulationSaveMessage(parsed.error), stored), { edit });
  }
  if (price === null) {
    const cleanupError = await removeValidatedCatalogImage("products", image.storagePath);
    const stored = await storeDraft(
      PRODUCT_DRAFT_COOKIE,
      productDraftPayload(formData, { clearImageUrl: Boolean(image.storagePath) }),
    );
    notice(back, draftNotice(cleanupError ?? "Enter a price above zero.", stored), { edit });
  }

  const nextStock = parsed.data.stock;
  const row = {
    collection_id: parsed.data.collectionId,
    slug: parsed.data.slug,
    name: parsed.data.name,
    ritual: parsed.data.ritual,
    latin: parsed.data.latin,
    badge: parsed.data.badge,
    badge_tone: parsed.data.badgeTone,
    price_cents: price,
    stock: nextStock,
    summary: parsed.data.summary,
    description: parsed.data.description,
    image_url: parsed.data.imageUrl,
    image_alt: parsed.data.imageAlt,
    published: parsed.data.published,
    sort_order: parsed.data.sortOrder,
    weight_grams: parsed.data.weightGrams,
  };

  const supabase = await createClient();
  const imageStoragePath = image.storagePath;

  async function failFormulationSave(
    error: { message?: string; code?: string } | string | null | undefined,
    options?: { keepUploadedImage?: boolean },
  ): Promise<never> {
    const cleanupError = options?.keepUploadedImage
      ? null
      : await removeValidatedCatalogImage("products", imageStoragePath);
    const stored = await storeDraft(
      PRODUCT_DRAFT_COOKIE,
      productDraftPayload(formData, {
        clearImageUrl: Boolean(imageStoragePath) && !options?.keepUploadedImage,
      }),
    );
    const message =
      typeof error === "string"
        ? error
        : formulationSaveMessage(error ?? { code: undefined });
    notice(back, draftNotice(cleanupError ?? message, stored), { edit });
  }

  if (parsed.data.id) {
    const existing = await supabase
      .from("products")
      .select("stock")
      .eq("id", parsed.data.id)
      .maybeSingle();
    const existingRow = existing.data;
    if (existing.error || existingRow == null) {
      await failFormulationSave(existing.error ?? "The formulation could not be saved.");
    } else {
      const previousStock = existingRow.stock;
      const fieldsWithoutStock = {
        collection_id: row.collection_id,
        slug: row.slug,
        name: row.name,
        ritual: row.ritual,
        latin: row.latin,
        badge: row.badge,
        badge_tone: row.badge_tone,
        price_cents: row.price_cents,
        summary: row.summary,
        description: row.description,
        image_url: row.image_url,
        image_alt: row.image_alt,
        published: row.published,
        sort_order: row.sort_order,
        weight_grams: row.weight_grams,
      };
      const write = await supabase.from("products").update(fieldsWithoutStock).eq("id", parsed.data.id);
      if (write.error) {
        await failFormulationSave(write.error);
      }

      if (shouldRecordStockDelta(previousStock, nextStock)) {
        const { error: adjustError } = await supabase.rpc("admin_adjust_product_stock", {
          p_product_id: parsed.data.id,
          p_new_stock: nextStock,
          p_reason: "adjust",
        });
        if (adjustError) {
          // Product row already committed and points at the uploaded image.
          await failFormulationSave(adjustError, { keepUploadedImage: true });
        }
      }
    }
  } else {
    // Insert at stock 0, then adjust so the initial +stock ledger row is atomic with the stock set.
    const createRow = nextStock > 0 ? { ...row, stock: 0 } : row;
    const created = await supabase.from("products").insert(createRow).select("id").single();
    const createdId = created.data?.id;
    if (created.error || !createdId) {
      await failFormulationSave(created.error ?? "The formulation could not be saved.");
    } else if (nextStock > 0) {
      const { error: adjustError } = await supabase.rpc("admin_adjust_product_stock", {
        p_product_id: createdId,
        p_new_stock: nextStock,
        p_reason: "adjust",
      });
      if (adjustError) {
        // Product row already committed and points at the uploaded image.
        await failFormulationSave(adjustError, { keepUploadedImage: true });
      }
    }
  }

  const jar = await cookies();
  jar.delete(PRODUCT_DRAFT_COOKIE);
  revalidatePath("/", "layout");
  invalidateProductCatalog([
    CACHE_TAG_PRODUCTS,
    CACHE_TAG_HOME,
    CACHE_TAG_CATEGORIES,
    productCacheTag(parsed.data.slug),
  ]);
  notice(back, "Formulation saved.");
}

export async function deleteProduct(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const back = deskReturn(formData);
  const supabase = await createClient();
  const prior = await supabase.from("products").select("slug").eq("id", id).maybeSingle();
  const slug = prior.data?.slug;
  const { error } = await supabase.from("products").delete().eq("id", id);
  const removal = formulationRemoval(error?.code);
  if (removal === "archive") {
    const archived = await supabase.from("products").update({ published: false }).eq("id", id);
    if (archived.error) {
      notice(back, "This formulation is on an order and could not be archived.");
    }
    revalidatePath("/", "layout");
    invalidateProductCatalog([
      CACHE_TAG_PRODUCTS,
      CACHE_TAG_HOME,
      ...(slug ? [productCacheTag(slug)] : []),
    ]);
    notice(back, "This formulation is on an order, so it was archived instead of deleted.");
  }
  if (removal === "failed") {
    notice(back, "The formulation could not be deleted.");
  }
  revalidatePath("/", "layout");
  invalidateProductCatalog([
    CACHE_TAG_PRODUCTS,
    CACHE_TAG_HOME,
    ...(slug ? [productCacheTag(slug)] : []),
  ]);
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
  const prior = await supabase.from("products").select("slug").eq("id", id).maybeSingle();
  const { error } = await supabase.from("products").update({ published }).eq("id", id);
  if (error) {
    notice(back, "The formulation could not be updated.");
  }
  revalidatePath("/", "layout");
  invalidateProductCatalog([
    CACHE_TAG_PRODUCTS,
    CACHE_TAG_HOME,
    ...(prior.data?.slug ? [productCacheTag(prior.data.slug)] : []),
  ]);
  notice(back, published ? "Formulation is on the shop again." : "Formulation archived. It is hidden from the shop.");
}

function revalidateBulkCatalogPaths(): void {
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  revalidatePath("/", "layout");
  updatePublicCatalogTags(CACHE_TAG_PRODUCTS, CACHE_TAG_HOME);
}

function invalidateProductCatalog(tags: PublicCatalogTag[] = [CACHE_TAG_PRODUCTS, CACHE_TAG_HOME]): void {
  updatePublicCatalogTags(...tags);
}

/** Bulk publish selected formulations (selected ids only). */
export async function bulkPublishProducts(formData: FormData): Promise<void> {
  await requireAdmin();
  const back = "/admin/products" as const;
  const parsed = validateBulkCatalogMutation({
    action: "publish",
    productIds: formData.getAll("productIds"),
  });
  if (!parsed.ok) {
    notice(back, parsed.error);
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("products")
    .update({ published: true })
    .in("id", parsed.data.productIds);
  if (error) {
    notice(back, "The selected formulations could not be published.");
  }

  revalidateBulkCatalogPaths();
  const count = parsed.data.productIds.length;
  notice(
    back,
    count === 1
      ? "1 formulation is on the shop again."
      : `${count} formulations are on the shop again.`,
  );
}

/** Bulk archive selected formulations (selected ids only; no deletes). */
export async function bulkArchiveProducts(formData: FormData): Promise<void> {
  await requireAdmin();
  const back = "/admin/products" as const;
  const parsed = validateBulkCatalogMutation({
    action: "archive",
    productIds: formData.getAll("productIds"),
  });
  if (!parsed.ok) {
    notice(back, parsed.error);
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("products")
    .update({ published: false })
    .in("id", parsed.data.productIds);
  if (error) {
    notice(back, "The selected formulations could not be archived.");
  }

  revalidateBulkCatalogPaths();
  const count = parsed.data.productIds.length;
  notice(
    back,
    count === 1
      ? "1 formulation archived. It is hidden from the shop."
      : `${count} formulations archived. They are hidden from the shop.`,
  );
}

/**
 * Bulk set stock for selected formulations.
 * Ledger rows use `admin_adjust_product_stock` with reason `bulk` only when stock changes.
 */
export async function bulkSetProductStock(formData: FormData): Promise<void> {
  await requireAdmin();
  const back = "/admin/products" as const;
  const parsed = validateBulkCatalogMutation({
    action: "set_stock",
    productIds: formData.getAll("productIds"),
    stock: formData.get("stock"),
  });
  if (!parsed.ok) {
    notice(back, parsed.error);
  }
  if (parsed.data.action !== "set_stock") {
    notice(back, "Choose a bulk action.");
  }

  const nextStock = parsed.data.stock;
  const productIds = parsed.data.productIds;
  const supabase = await createClient();
  const existing = await supabase.from("products").select("id, stock").in("id", productIds);
  if (existing.error) {
    notice(back, "The selected formulations could not be updated.");
  }

  const rows = (existing.data ?? []) as { id: string; stock: number }[];
  if (rows.length !== productIds.length) {
    notice(back, "One or more selected formulations could not be found.");
  }

  const deltas = computeBulkStockDeltas(rows, nextStock);
  let adjusted = 0;
  for (const item of deltas) {
    const { error: adjustError } = await supabase.rpc("admin_adjust_product_stock", {
      p_product_id: item.productId,
      p_new_stock: item.nextStock,
      p_reason: "bulk",
    });
    if (adjustError) {
      if (adjusted > 0) {
        revalidateBulkCatalogPaths();
      }
      notice(back, "The selected stock levels could not be updated.");
    }
    adjusted += 1;
  }

  revalidateBulkCatalogPaths();
  if (deltas.length === 0) {
    notice(back, "Stock was already at that level for the selected formulations.");
  }
  const count = deltas.length;
  notice(
    back,
    count === 1
      ? `1 formulation stock set to ${nextStock}.`
      : `${count} formulation stock levels set to ${nextStock}.`,
  );
}

export async function saveJournal(formData: FormData): Promise<void> {
  await requireAdmin();
  const edit = String(formData.get("id") || "new");
  const image = await resolveImageUrlForSave(formData, "journal");
  if ("error" in image) {
    // Do not delete the client-sent path: it failed validation or is missing.
    const stored = await storeDraft(JOURNAL_DRAFT_COOKIE, journalDraftPayload(formData));
    notice("/admin/journal", draftNotice(image.error, stored), { edit });
  }

  const parsed = journalFormSchema.safeParse({
    id: formData.get("id") || undefined,
    slug: formData.get("slug"),
    category: formData.get("category"),
    title: formData.get("title"),
    author: String(formData.get("author") ?? ""),
    excerpt: formData.get("excerpt"),
    body: formData.get("body"),
    readMinutes: formData.get("readMinutes"),
    imageUrl: image.url,
    imageAlt: formData.get("imageAlt"),
    published: formData.get("published") === "on",
  });
  if (!parsed.success) {
    const cleanupError = await removeValidatedCatalogImage("journal", image.storagePath);
    const stored = await storeDraft(
      JOURNAL_DRAFT_COOKIE,
      journalDraftPayload(formData, { clearImageUrl: Boolean(image.storagePath) }),
    );
    notice(
      "/admin/journal",
      draftNotice(cleanupError ?? firstZodMessage(parsed.error, "Check the essay fields."), stored),
      { edit },
    );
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
    const cleanupError = await removeValidatedCatalogImage("journal", image.storagePath);
    const stored = await storeDraft(
      JOURNAL_DRAFT_COOKIE,
      journalDraftPayload(formData, { clearImageUrl: Boolean(image.storagePath) }),
    );
    notice("/admin/journal", draftNotice(cleanupError ?? "The essay could not be saved.", stored), { edit });
  }
  const jar = await cookies();
  jar.delete(JOURNAL_DRAFT_COOKIE);
  revalidatePath("/", "layout");
  updatePublicCatalogTags(CACHE_TAG_JOURNAL, CACHE_TAG_HOME, journalPostCacheTag(parsed.data.slug));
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
  updatePublicCatalogTags(CACHE_TAG_CATEGORIES, CACHE_TAG_HOME, CACHE_TAG_PRODUCTS);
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
  updatePublicCatalogTags(CACHE_TAG_SEO);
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
  updatePublicCatalogTags(CACHE_TAG_SEO);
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
    sanctuaryEyebrow: formData.get("sanctuaryEyebrow") ?? undefined,
    sanctuaryTitle: formData.get("sanctuaryTitle") ?? undefined,
    sanctuaryBody: formData.get("sanctuaryBody") ?? undefined,
    sanctuaryNote: formData.get("sanctuaryNote") ?? undefined,
    footerBlurb: formData.get("footerBlurb") ?? undefined,
    footerOriginLabel: formData.get("footerOriginLabel") ?? undefined,
    footerOrigin: formData.get("footerOrigin") ?? undefined,
    newsletterTitle: formData.get("newsletterTitle") ?? undefined,
    newsletterBody: formData.get("newsletterBody") ?? undefined,
  });
  if (!parsed.success) {
    notice(
      "/admin/settings",
      "Check the announcement, shipping, minimum order, tax, low-stock, and storefront copy fields.",
    );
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
        sanctuaryEyebrow: parsed.data.sanctuaryEyebrow,
        sanctuaryTitle: parsed.data.sanctuaryTitle,
        sanctuaryBody: parsed.data.sanctuaryBody,
        sanctuaryNote: parsed.data.sanctuaryNote,
        footerBlurb: parsed.data.footerBlurb,
        footerOriginLabel: parsed.data.footerOriginLabel,
        footerOrigin: parsed.data.footerOrigin,
        newsletterTitle: parsed.data.newsletterTitle,
        newsletterBody: parsed.data.newsletterBody,
      }),
    )
    .eq("id", 1)
    .select("id");
  if (error || !data?.length) {
    notice("/admin/settings", "Settings could not be saved.");
  }
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
  updatePublicCatalogTags(CACHE_TAG_HOME);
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
  const returnQuery = ordersActionReturnQuery(formData);
  const parsed = adminOrderIdSchema.safeParse({ orderId: formData.get("orderId") });
  if (!parsed.success) {
    notice("/admin/orders", "Choose an order.", returnQuery);
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("fulfill_order", { p_order: parsed.data.orderId });
  if (error) {
    notice("/admin/orders", mapOrderActionError(error.message), returnQuery);
  }
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
  redirect(orderActionNotice("/admin/orders", "Order fulfilled.", returnQuery));
}

export async function cancelOrderAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const returnQuery = ordersActionReturnQuery(formData);
  const parsed = adminOrderIdSchema.safeParse({ orderId: formData.get("orderId") });
  if (!parsed.success) {
    notice("/admin/orders", "Choose an order.", returnQuery);
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_order", { p_order: parsed.data.orderId });
  if (error) {
    notice("/admin/orders", mapOrderActionError(error.message), returnQuery);
  }
  // Best-effort cancel mail after cancel_order succeeds — never fails the desk action.
  try {
    const { data: cancelled } = await supabase
      .from("orders")
      .select("id, email, full_name, id_text")
      .eq("id", parsed.data.orderId)
      .maybeSingle();
    if (cancelled?.email) {
      await enqueueOrderCancelledEmail(cancelled);
    }
  } catch {
    // Swallow — cancel already succeeded.
  }
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
  redirect(orderActionNotice("/admin/orders", "Order cancelled.", returnQuery));
}

export async function deleteReviewAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const parsed = reviewDeleteSchema.safeParse({
    reviewId: formData.get("reviewId"),
  });
  if (!parsed.success) {
    notice("/admin/reviews", "Choose a review to remove.");
  }

  const supabase = await createClient();
  const prior = await supabase
    .from("product_reviews")
    .select("product_id")
    .eq("id", parsed.data.reviewId)
    .maybeSingle();
  const { error } = await supabase.rpc("delete_review", { p_review: parsed.data.reviewId });
  if (error) {
    notice("/admin/reviews", "The review could not be removed.");
  }
  revalidatePath("/", "layout");
  updatePublicCatalogTags(
    CACHE_TAG_PRODUCTS,
    CACHE_TAG_HOME,
    ...(prior.data?.product_id ? [reviewsCacheTag(prior.data.product_id)] : []),
  );
  notice("/admin/reviews", "Review removed.");
}

/**
 * Admin-only: delete Storage objects under products/ or journal/ that are still
 * unreferenced after a fresh DB re-check. Never deletes a referenced path.
 */
export async function deleteOrphanMedia(formData: FormData): Promise<void> {
  await requireAdmin();

  const requested = formData
    .getAll("path")
    .map((value) => String(value).trim())
    .filter(Boolean);
  if (requested.length === 0) {
    notice("/admin/operations", "Select at least one orphan image to delete.");
  }

  const resolved = await resolveDeletableOrphanPaths(requested);
  if (!resolved.ok) {
    notice("/admin/operations", resolved.notice);
  }

  if (resolved.paths.length === 0) {
    notice(
      "/admin/operations",
      "None of the selected files are deletable orphans anymore. Scan again.",
    );
  }

  const { error } = await resolved.storage.storage.from(PRODUCT_IMAGES_BUCKET).remove(resolved.paths);
  if (error) {
    console.error("[orphan-media-delete]", error.message);
    notice("/admin/operations", "Those orphan images could not be deleted.");
  }

  revalidatePath("/admin/operations");
  const count = resolved.paths.length;
  notice(
    "/admin/operations",
    count === 1 ? "Deleted 1 orphan image." : `Deleted ${count} orphan images.`,
  );
}
