import type { ZodError } from "zod";

export const DESK_PAGE_SIZE = 100;

export const PRODUCT_DRAFT_COOKIE = "eh_product_draft";
export const JOURNAL_DRAFT_COOKIE = "eh_journal_draft";
export const PRODUCT_DRAFT_STORAGE = "eh_product_draft_v1";
export const JOURNAL_DRAFT_STORAGE = "eh_journal_draft_v1";
export const CONTENT_DRAFT_STORAGE = "eh_content_draft_v1";

export function firstZodMessage(error: ZodError, fallback: string): string {
  return error.issues[0]?.message ?? fallback;
}

export function isUniqueViolation(error: { code?: string } | null | undefined): boolean {
  return error?.code === "23505";
}

const FORMULATION_SLUG_SAVE_MESSAGE = "The formulation could not be saved. The slug may already exist.";
const FORMULATION_GENERIC_SAVE_MESSAGE = "The formulation could not be saved.";
const SEO_PATH_EXISTS_MESSAGE = "That path already exists.";
const SEO_GENERIC_SAVE_MESSAGE = "The search entry could not be saved.";

/** Desk copy for a failed formulation save: first Zod issue, slug unique-violation, or generic DB failure. */
export function formulationSaveMessage(error: ZodError | { code?: string } | null | undefined): string {
  if (error && typeof error === "object" && "issues" in error) {
    return firstZodMessage(error, "Check the formulation fields.");
  }
  if (isUniqueViolation(error)) {
    return FORMULATION_SLUG_SAVE_MESSAGE;
  }
  return FORMULATION_GENERIC_SAVE_MESSAGE;
}

/** Desk copy for a failed SEO save: unique path violation or generic DB failure. */
export function seoSaveMessage(error: { code?: string } | null | undefined): string {
  if (isUniqueViolation(error)) {
    return SEO_PATH_EXISTS_MESSAGE;
  }
  return SEO_GENERIC_SAVE_MESSAGE;
}

export function deskPage(value: string | undefined): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return 1;
  }
  return parsed;
}

export function pageRange(page: number, pageSize = DESK_PAGE_SIZE): { from: number; to: number } {
  const from = (page - 1) * pageSize;
  return { from, to: from + pageSize - 1 };
}

export function listIsIncomplete(count: number | null | undefined, loaded: number, page: number, pageSize = DESK_PAGE_SIZE): boolean {
  if (typeof count === "number") {
    return count > loaded || (page - 1) * pageSize + loaded < count;
  }
  return loaded >= pageSize;
}

export function ilikeContains(value: string): string {
  return `%${value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;
}

/** PostgREST `.or()` fragment value, double-quoted so `%` and commas stay literal. */
export function orIlike(column: string, value: string): string {
  const pattern = ilikeContains(value).replace(/"/g, '\\"');
  return `${column}.ilike."${pattern}"`;
}

export function orderSearchFields(order: {
  id: string;
  full_name: string;
  email: string;
  city: string;
  phone: string | null;
}, items: Array<{ name: string }>): Array<string | null> {
  return [order.id, order.full_name, order.email, order.city, order.phone, ...items.map((item) => item.name)];
}

/** PostgREST `.or()` for the orders desk: id_text + packing address fields + optional item-name hits. */
export function orderDeskSearchOr(query: string, itemOrderIds: string[]): string {
  const parts = [
    orIlike("id_text", query),
    orIlike("full_name", query),
    orIlike("email", query),
    orIlike("line1", query),
    orIlike("city", query),
    orIlike("region", query),
    orIlike("postal_code", query),
    orIlike("phone", query),
  ];
  const uniqueIds = [...new Set(itemOrderIds.filter(Boolean))];
  if (uniqueIds.length > 0) {
    parts.push(`id.in.(${uniqueIds.join(",")})`);
  }
  return parts.join(",");
}

/** Max serialized draft size that still fits in a browser cookie with room for attributes. */
export const DESK_DRAFT_COOKIE_MAX = 3500;

export function deskDraftFitsCookie(payload: unknown): boolean {
  try {
    return JSON.stringify(payload).length <= DESK_DRAFT_COOKIE_MAX;
  } catch {
    return false;
  }
}

export function draftMatchesEdit(
  draftId: string | undefined | null,
  editKey: string,
): boolean {
  if (editKey === "new") {
    return !draftId;
  }
  return Boolean(draftId && draftId === editKey);
}
