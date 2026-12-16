import { z } from "zod";

export const PRODUCT_IMAGES_BUCKET = "product-images";

export const PRODUCT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export const PRODUCT_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;

export type ProductImageMime = (typeof PRODUCT_IMAGE_MIME_TYPES)[number];

export type CatalogImageFolder = "products" | "journal";

const MIME_TO_EXT: Record<ProductImageMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

const EXT_TO_MIME: Record<string, ProductImageMime> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
};

const SAFE_FILE_NAME = /^[^\\/]+$/;
const CATALOG_OBJECT_PATH = /^(products|journal)\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp|avif)$/i;

/** Pure zod schema for browser-direct upload metadata (no file bytes). */
export const catalogImageUploadMetaSchema = z.object({
  folder: z.enum(["products", "journal"]),
  fileName: z
    .string()
    .trim()
    .min(1, "Choose an image to upload.")
    .max(200, "That file name is too long.")
    .regex(SAFE_FILE_NAME, "That file name is not allowed."),
  type: z.enum(PRODUCT_IMAGE_MIME_TYPES),
  size: z.number().int().positive().max(PRODUCT_IMAGE_MAX_BYTES),
});

export type CatalogImageUploadMeta = z.infer<typeof catalogImageUploadMetaSchema>;

export function isProductImageMime(value: string): value is ProductImageMime {
  return (PRODUCT_IMAGE_MIME_TYPES as readonly string[]).includes(value);
}

export function catalogImageFolder(value: FormDataEntryValue | null): CatalogImageFolder | null {
  if (value === "products" || value === "journal") {
    return value;
  }
  return null;
}

export function catalogImageObjectPath(folder: CatalogImageFolder, mime: ProductImageMime, id: string): string {
  return `${folder}/${id}.${MIME_TO_EXT[mime]}`;
}

export function publicObjectUrl(supabaseUrl: string, bucket: string, objectPath: string): string {
  const base = supabaseUrl.replace(/\/$/, "");
  return `${base}/storage/v1/object/public/${bucket}/${objectPath}`;
}

/** True when path is under the folder with a UUID object name and an allow-listed extension. */
export function isCatalogImagePathForFolder(folder: CatalogImageFolder, objectPath: string): boolean {
  if (!CATALOG_OBJECT_PATH.test(objectPath)) {
    return false;
  }
  if (!objectPath.startsWith(`${folder}/`)) {
    return false;
  }
  const ext = objectPath.split(".").pop()?.toLowerCase();
  return Boolean(ext && EXT_TO_MIME[ext]);
}

export function catalogObjectPathFromPublicUrl(supabaseBaseUrl: string, url: string): string | null {
  const base = supabaseBaseUrl.replace(/\/$/, "");
  const prefix = `${base}/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/`;
  if (!url.startsWith(prefix)) {
    return null;
  }
  const objectPath = decodeURIComponent(url.slice(prefix.length));
  if (!CATALOG_OBJECT_PATH.test(objectPath)) {
    return null;
  }
  return objectPath;
}

export function uploadImageRejection(file: { size: number; type: string } | null | undefined): string | null {
  if (!file) {
    return "Choose an image to upload.";
  }
  if (!isProductImageMime(file.type)) {
    return "Use a JPEG, PNG, WebP, or AVIF image.";
  }
  if (file.size <= 0) {
    return "That file is empty.";
  }
  if (file.size > PRODUCT_IMAGE_MAX_BYTES) {
    return "Images must be 5 MB or smaller.";
  }
  return null;
}

/** Pure parse of upload metadata. Exported for the test monitor. */
export function parseCatalogImageUploadMeta(
  input: unknown,
): { ok: true; data: CatalogImageUploadMeta } | { ok: false; error: string } {
  const parsed = catalogImageUploadMetaSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (issue?.path[0] === "type") {
      return { ok: false, error: "Use a JPEG, PNG, WebP, or AVIF image." };
    }
    if (issue?.path[0] === "size") {
      if (typeof (input as { size?: number } | null)?.size === "number" && (input as { size: number }).size <= 0) {
        return { ok: false, error: "That file is empty." };
      }
      return { ok: false, error: "Images must be 5 MB or smaller." };
    }
    if (issue?.path[0] === "fileName") {
      return { ok: false, error: issue.message || "Choose an image to upload." };
    }
    if (issue?.path[0] === "folder") {
      return { ok: false, error: "Choose products or journal for the upload folder." };
    }
    return { ok: false, error: issue?.message ?? "Check the image fields." };
  }
  return { ok: true, data: parsed.data };
}
