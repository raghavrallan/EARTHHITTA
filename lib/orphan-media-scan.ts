import {
  extractProductImagesPath,
  filterDeletableOrphanPaths,
  findOrphanMediaPaths,
  isManagedOrphanPrefix,
} from "@/lib/orphan-media";
import { PRODUCT_IMAGES_BUCKET } from "@/lib/storage/product-images";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { SupabaseClient } from "@supabase/supabase-js";

export type OrphanMediaRow = {
  path: string;
  size: number | null;
  updatedAt: string | null;
};

type StorageListItem = {
  name: string;
  id: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  last_accessed_at?: string | null;
  metadata?: { size?: number | null } | null;
};

const LIST_PAGE = 100;
const DB_PAGE = 500;

const IMAGE_URL_SOURCES: { table: string; column: string }[] = [
  { table: "products", column: "image_url" },
  { table: "product_images", column: "url" },
  { table: "journal_posts", column: "image_url" },
  { table: "editorial_pages", column: "image_url" },
  { table: "collections", column: "image_url" },
];

export type OrphanMediaScanResult =
  | { ok: true; orphans: OrphanMediaRow[] }
  | { ok: false; notice: string };

/** Prefer service role for Storage list/remove; fall back to the admin cookie session. */
export function storageClientForOrphanMedia(
  sessionClient: SupabaseClient,
): { client: SupabaseClient; mode: "service" | "session" } | { error: string } {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      return { client: createServiceClient(), mode: "service" };
    } catch {
      return {
        error: "Orphan media cleanup could not open storage. Check the service role configuration.",
      };
    }
  }
  return { client: sessionClient, mode: "session" };
}

async function selectAllImageUrls(
  supabase: SupabaseClient,
  table: (typeof IMAGE_URL_SOURCES)[number]["table"],
  column: (typeof IMAGE_URL_SOURCES)[number]["column"],
): Promise<string[]> {
  const values: string[] = [];
  let from = 0;
  for (;;) {
    const { data, error } = await supabase.from(table).select(column).range(from, from + DB_PAGE - 1);
    if (error) {
      throw new Error(error.message);
    }
    const rows = (data ?? []) as unknown as Array<Record<string, string | null>>;
    for (const row of rows) {
      const value = row[column];
      if (typeof value === "string" && value.trim()) {
        values.push(value);
      }
    }
    if (rows.length < DB_PAGE) {
      break;
    }
    from += DB_PAGE;
  }
  return values;
}

export async function collectReferencedImageUrls(supabase: SupabaseClient): Promise<string[]> {
  const chunks = await Promise.all(
    IMAGE_URL_SOURCES.map(({ table, column }) => selectAllImageUrls(supabase, table, column)),
  );
  return chunks.flat();
}

async function listFolderRecursive(
  storage: SupabaseClient,
  folder: string,
): Promise<OrphanMediaRow[]> {
  const out: OrphanMediaRow[] = [];
  let offset = 0;
  for (;;) {
    const { data, error } = await storage.storage.from(PRODUCT_IMAGES_BUCKET).list(folder, {
      limit: LIST_PAGE,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) {
      throw new Error(error.message);
    }
    const items = (data ?? []) as StorageListItem[];
    if (items.length === 0) {
      break;
    }
    for (const item of items) {
      if (
        !item.name ||
        item.name === ".emptyFolderPlaceholder" ||
        item.name.includes("\0") ||
        item.name.includes("..")
      ) {
        continue;
      }
      const path = `${folder}/${item.name}`;
      const isFolder = item.id == null && (item.metadata == null || item.metadata.size == null);
      if (isFolder) {
        if (isManagedOrphanPrefix(`${path}/x`)) {
          const nested = await listFolderRecursive(storage, path);
          out.push(...nested);
        }
        continue;
      }
      if (!isManagedOrphanPrefix(path)) {
        continue;
      }
      out.push({
        path,
        size: typeof item.metadata?.size === "number" ? item.metadata.size : null,
        updatedAt: item.updated_at ?? item.created_at ?? null,
      });
    }
    if (items.length < LIST_PAGE) {
      break;
    }
    offset += LIST_PAGE;
  }
  return out;
}

export async function listManagedProductImageObjects(
  storage: SupabaseClient,
): Promise<OrphanMediaRow[]> {
  const [products, journal] = await Promise.all([
    listFolderRecursive(storage, "products"),
    listFolderRecursive(storage, "journal"),
  ]);
  return [...products, ...journal];
}

export async function loadOrphanMediaScan(): Promise<OrphanMediaScanResult> {
  const supabase = await createClient();
  const storage = storageClientForOrphanMedia(supabase);
  if ("error" in storage) {
    return { ok: false, notice: storage.error };
  }

  try {
    const [referenced, objects] = await Promise.all([
      collectReferencedImageUrls(supabase),
      listManagedProductImageObjects(storage.client),
    ]);
    const orphanPaths = findOrphanMediaPaths(
      objects.map((row) => row.path),
      referenced,
    );
    const byPath = new Map(objects.map((row) => [row.path, row]));
    const orphans = orphanPaths
      .map((path) => byPath.get(path))
      .filter((row): row is OrphanMediaRow => Boolean(row));
    return { ok: true, orphans };
  } catch (error) {
    console.error("[orphan-media]", error instanceof Error ? error.message : error);
    return { ok: false, notice: "Orphan media could not be scanned right now." };
  }
}

export async function resolveDeletableOrphanPaths(
  requestedPaths: string[],
): Promise<{ ok: true; paths: string[]; storage: SupabaseClient } | { ok: false; notice: string }> {
  const supabase = await createClient();
  const storage = storageClientForOrphanMedia(supabase);
  if ("error" in storage) {
    return { ok: false, notice: storage.error };
  }

  try {
    const [referenced, objects] = await Promise.all([
      collectReferencedImageUrls(supabase),
      listManagedProductImageObjects(storage.client),
    ]);
    const currentOrphans = findOrphanMediaPaths(
      objects.map((row) => row.path),
      referenced,
    );
    const normalizedRequested = requestedPaths
      .map((value) => extractProductImagesPath(value) ?? value.trim())
      .filter(Boolean);
    const paths = filterDeletableOrphanPaths(normalizedRequested, currentOrphans);
    return { ok: true, paths, storage: storage.client };
  } catch (error) {
    console.error("[orphan-media]", error instanceof Error ? error.message : error);
    return { ok: false, notice: "Orphan media could not be verified before delete." };
  }
}

export function formatOrphanBytes(size: number | null): string {
  if (size == null || !Number.isFinite(size) || size < 0) {
    return "—";
  }
  if (size < 1024) {
    return `${size} B`;
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}
