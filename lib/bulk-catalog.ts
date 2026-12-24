/**
 * Pure bulk-catalog helpers (Phase 3 Wave 3E PR 3E.2).
 * ID / action / stock validation and stock-delta math — unit-testable without DB.
 */

import { z } from "zod";
import { shouldRecordStockDelta } from "@/lib/stock-ledger";

/** Matches `productFormSchema.stock` desk cap. */
export const BULK_STOCK_MAX = 10_000;

/** Soft cap for one desk page / one bulk request (DESK_PAGE_SIZE is 100). */
export const BULK_PRODUCT_IDS_MAX = 100;

export const BULK_CATALOG_ACTIONS = ["publish", "archive", "set_stock"] as const;

export type BulkCatalogAction = (typeof BULK_CATALOG_ACTIONS)[number];

export const bulkCatalogActionSchema = z.enum(BULK_CATALOG_ACTIONS);

export const bulkStockValueSchema = z
  .number()
  .int("Stock must be a whole number.")
  .min(0, "Stock cannot be negative.")
  .max(BULK_STOCK_MAX, `Stock cannot exceed ${BULK_STOCK_MAX}.`);

export const bulkProductIdSchema = z.uuid();

export const bulkProductIdsSchema = z
  .array(bulkProductIdSchema)
  .min(1, "Select at least one formulation.")
  .max(BULK_PRODUCT_IDS_MAX, `Select at most ${BULK_PRODUCT_IDS_MAX} formulations.`);

export const bulkPublishArchiveSchema = z.object({
  action: z.enum(["publish", "archive"]),
  productIds: bulkProductIdsSchema,
});

export const bulkSetStockSchema = z.object({
  action: z.literal("set_stock"),
  productIds: bulkProductIdsSchema,
  stock: bulkStockValueSchema,
});

export const bulkCatalogMutationSchema = z.discriminatedUnion("action", [
  bulkPublishArchiveSchema,
  bulkSetStockSchema,
]);

export type BulkCatalogMutation = z.infer<typeof bulkCatalogMutationSchema>;

export type BulkStockDelta = {
  productId: string;
  previousStock: number;
  nextStock: number;
  delta: number;
};

/**
 * Normalize raw id values: trim strings, drop blanks, reject non-strings,
 * validate UUIDs, and dedupe (first occurrence wins).
 */
export function validateBulkProductIds(raw: unknown):
  | { ok: true; productIds: string[] }
  | { ok: false; error: string } {
  const list = Array.isArray(raw) ? raw : raw == null ? [] : [raw];
  const cleaned: string[] = [];
  const seen = new Set<string>();

  for (const item of list) {
    if (typeof item !== "string") {
      return { ok: false, error: "Choose valid formulations." };
    }
    const id = item.trim();
    if (!id) {
      continue;
    }
    const parsed = bulkProductIdSchema.safeParse(id);
    if (!parsed.success) {
      return { ok: false, error: "Choose valid formulations." };
    }
    if (seen.has(parsed.data)) {
      continue;
    }
    seen.add(parsed.data);
    cleaned.push(parsed.data);
  }

  const result = bulkProductIdsSchema.safeParse(cleaned);
  if (!result.success) {
    return {
      ok: false,
      error: result.error.issues[0]?.message ?? "Select at least one formulation.",
    };
  }
  return { ok: true, productIds: result.data };
}

/** Parse and validate a bulk action label. */
export function validateBulkCatalogAction(raw: unknown):
  | { ok: true; action: BulkCatalogAction }
  | { ok: false; error: string } {
  const value = typeof raw === "string" ? raw.trim() : raw;
  const parsed = bulkCatalogActionSchema.safeParse(value);
  if (!parsed.success) {
    return { ok: false, error: "Choose a bulk action." };
  }
  return { ok: true, action: parsed.data };
}

function rejectInvalidBulkStock(n: number): { ok: false; error: string } | null {
  if (!Number.isSafeInteger(n)) {
    return { ok: false, error: "Stock must be a whole number." };
  }
  if (n < 0) {
    return { ok: false, error: "Stock cannot be negative." };
  }
  if (n > BULK_STOCK_MAX) {
    return { ok: false, error: `Stock cannot exceed ${BULK_STOCK_MAX}.` };
  }
  return null;
}

/**
 * Validate a bulk stock target. Rejects missing values, non-number/non-string
 * inputs, hex/scientific strings, negative, NaN, float, and out-of-range values.
 * Accepts a safe integer number or a base-10 digit string (desk form fields).
 * Does not coerce `null` / booleans / arrays via `Number()`.
 */
export function validateBulkStockValue(raw: unknown):
  | { ok: true; stock: number }
  | { ok: false; error: string } {
  if (raw == null) {
    return { ok: false, error: "Enter a stock amount." };
  }
  if (typeof raw !== "number" && typeof raw !== "string") {
    return { ok: false, error: "Stock must be a whole number." };
  }

  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "") {
      return { ok: false, error: "Enter a stock amount." };
    }
    if (!/^-?\d+$/.test(trimmed)) {
      return { ok: false, error: "Stock must be a whole number." };
    }
    const n = Number.parseInt(trimmed, 10);
    const rejected = rejectInvalidBulkStock(n);
    if (rejected) {
      return rejected;
    }
    return { ok: true, stock: n };
  }

  const rejected = rejectInvalidBulkStock(raw);
  if (rejected) {
    return rejected;
  }
  return { ok: true, stock: raw };
}

/**
 * Full mutation parse for publish / archive / set_stock.
 * `stock` is required only for `set_stock`.
 */
export function validateBulkCatalogMutation(input: {
  action: unknown;
  productIds: unknown;
  stock?: unknown;
}): { ok: true; data: BulkCatalogMutation } | { ok: false; error: string } {
  const actionResult = validateBulkCatalogAction(input.action);
  if (!actionResult.ok) {
    return actionResult;
  }
  const idsResult = validateBulkProductIds(input.productIds);
  if (!idsResult.ok) {
    return idsResult;
  }

  if (actionResult.action === "set_stock") {
    const stockResult = validateBulkStockValue(input.stock);
    if (!stockResult.ok) {
      return stockResult;
    }
    return {
      ok: true,
      data: {
        action: "set_stock",
        productIds: idsResult.productIds,
        stock: stockResult.stock,
      },
    };
  }

  return {
    ok: true,
    data: {
      action: actionResult.action,
      productIds: idsResult.productIds,
    },
  };
}

/**
 * Per-product stock deltas for a bulk set. Only products whose stock actually
 * changes are returned (those that should write `stock_ledger` with reason `bulk`).
 */
export function computeBulkStockDeltas(
  products: ReadonlyArray<{ id: string; stock: unknown }>,
  nextStock: number,
): BulkStockDelta[] {
  if (!Number.isSafeInteger(nextStock) || nextStock < 0) {
    throw new Error("Stock must be a non-negative integer.");
  }

  const deltas: BulkStockDelta[] = [];
  const seen = new Set<string>();

  for (const product of products) {
    if (typeof product.id !== "string" || seen.has(product.id)) {
      continue;
    }
    seen.add(product.id);
    const previous = product.stock;
    if (typeof previous !== "number" || !Number.isSafeInteger(previous) || previous < 0) {
      continue;
    }
    if (!shouldRecordStockDelta(previous, nextStock)) {
      continue;
    }
    deltas.push({
      productId: product.id,
      previousStock: previous,
      nextStock,
      delta: nextStock - previous,
    });
  }

  return deltas;
}

export function bulkCatalogActionLabel(action: BulkCatalogAction): string {
  switch (action) {
    case "publish":
      return "Publish selected";
    case "archive":
      return "Archive selected";
    case "set_stock":
      return "Set stock";
    default:
      return action;
  }
}
