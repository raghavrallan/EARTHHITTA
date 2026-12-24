import { PRODUCT_IMAGES_BUCKET } from "@/lib/storage/product-images";

const PRODUCT_IMAGES_OBJECT_MARKERS = [
  `/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/`,
  `/storage/v1/object/sign/${PRODUCT_IMAGES_BUCKET}/`,
  `/storage/v1/object/authenticated/${PRODUCT_IMAGES_BUCKET}/`,
] as const;

/** Normalize a storage URL or relative path to a `product-images` object path, or null. */
export function extractProductImagesPath(rawUrlOrPath: string): string | null {
  const raw = rawUrlOrPath.trim();
  if (!raw || raw.includes("\0")) {
    return null;
  }

  let candidate = raw;
  try {
    if (/^https?:\/\//i.test(raw)) {
      const url = new URL(raw);
      const pathname = url.pathname;
      const marker = PRODUCT_IMAGES_OBJECT_MARKERS.find((entry) => pathname.includes(entry));
      if (!marker) {
        return null;
      }
      const index = pathname.indexOf(marker);
      candidate = decodeURIComponent(pathname.slice(index + marker.length));
    } else if (raw.includes("://")) {
      return null;
    } else {
      candidate = raw.replace(/^\/+/, "");
      const bucketPrefix = `${PRODUCT_IMAGES_BUCKET}/`;
      if (candidate.startsWith(bucketPrefix)) {
        candidate = candidate.slice(bucketPrefix.length);
      }
    }
  } catch {
    return null;
  }

  const normalized = candidate.replace(/^\/+/, "").split("?")[0]?.split("#")[0] ?? "";
  if (!normalized || normalized.includes("\0") || normalized.includes("..")) {
    return null;
  }
  return normalized || null;
}

/** True only for normalized paths strictly under `products/` or `journal/` with a real filename. */
export function isManagedOrphanPrefix(path: string): boolean {
  if (!path || path.includes("\0") || path.startsWith("/") || path.includes("..")) {
    return false;
  }
  const segments = path.split("/");
  if (segments.length < 2) {
    return false;
  }
  if (segments[0] !== "products" && segments[0] !== "journal") {
    return false;
  }
  if (segments.some((segment) => !segment)) {
    return false;
  }
  const filename = segments[segments.length - 1];
  return Boolean(filename && filename !== "." && filename !== "..");
}

/** Sorted unique managed paths in the bucket that no referenced URL/path points at. */
export function findOrphanMediaPaths(
  bucketPaths: string[],
  referencedUrls: Array<string | null | undefined>,
): string[] {
  const referenced = new Set<string>();
  for (const value of referencedUrls) {
    if (value == null || value === "") {
      continue;
    }
    const path = extractProductImagesPath(value);
    if (path) {
      referenced.add(path);
    }
  }

  const orphans = new Set<string>();
  for (const path of bucketPaths) {
    if (!isManagedOrphanPrefix(path)) {
      continue;
    }
    if (referenced.has(path)) {
      continue;
    }
    orphans.add(path);
  }

  return [...orphans].sort((a, b) => a.localeCompare(b));
}

/**
 * Intersect user-requested deletes with a freshly recomputed orphan set.
 * A path that became referenced between scan and delete is never returned.
 */
export function filterDeletableOrphanPaths(requestedPaths: string[], currentOrphans: string[]): string[] {
  const allowed = new Set(currentOrphans.filter((path) => isManagedOrphanPrefix(path)));
  const out = new Set<string>();
  for (const raw of requestedPaths) {
    const path = extractProductImagesPath(raw) ?? raw.trim();
    if (!isManagedOrphanPrefix(path)) {
      continue;
    }
    if (allowed.has(path)) {
      out.add(path);
    }
  }
  return [...out].sort((a, b) => a.localeCompare(b));
}

export function productRowActionLabel(action: string, name: string): string {
  const trimmedAction = action.trim() || "Edit";
  const trimmedName = name.trim() || "formulation";
  return `${trimmedAction} ${trimmedName}`;
}

export function orderRowActionLabel(action: string, orderNumber: string): string {
  const trimmedAction = action.trim() || "Act on";
  const trimmedId = orderNumber.trim() || "order";
  return `${trimmedAction} order ${trimmedId}`;
}
