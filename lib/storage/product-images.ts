export const PRODUCT_IMAGES_BUCKET = "product-images";

export const PRODUCT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** Multipart Server Action ceiling. Must stay above PRODUCT_IMAGE_MAX_BYTES for form overhead. */
export const SERVER_ACTIONS_BODY_SIZE_LIMIT = "6mb";

export const SERVER_ACTIONS_BODY_SIZE_LIMIT_BYTES = 6 * 1024 * 1024;

export const PRODUCT_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;

export type ProductImageMime = (typeof PRODUCT_IMAGE_MIME_TYPES)[number];

export type CatalogImageFolder = "products" | "journal";

const MIME_TO_EXT: Record<ProductImageMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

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
