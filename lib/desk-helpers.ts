import type { ZodError } from "zod";

export const DESK_PAGE_SIZE = 100;

export const PRODUCT_DRAFT_COOKIE = "eh_product_draft";
export const JOURNAL_DRAFT_COOKIE = "eh_journal_draft";

export function firstZodMessage(error: ZodError, fallback: string): string {
  return error.issues[0]?.message ?? fallback;
}

export function isUniqueViolation(error: { code?: string } | null | undefined): boolean {
  return error?.code === "23505";
}

const FORMULATION_SLUG_SAVE_MESSAGE = "The formulation could not be saved. The slug may already exist.";
const FORMULATION_GENERIC_SAVE_MESSAGE = "The formulation could not be saved.";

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
