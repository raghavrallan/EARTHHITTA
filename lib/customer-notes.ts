/**
 * Pure customer-notes helpers (Phase 3 Wave 3F PR 3F.3).
 * UUID parse, note-body Zod schema, orders deep-link builder, and safe Postgres error map.
 */

import { z } from "zod";

/** UUID shape for desk ids (matches `z.uuid()` style). */
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Trimmed note body: 1–2000 chars (matches `customer_notes` CHECK). */
export const customerNoteBodySchema = z
  .string()
  .trim()
  .min(1, "Enter a note.")
  .max(2000, "Keep the note under 2000 characters.");

export const customerNoteAddSchema = z.object({
  customerId: z.uuid(),
  body: customerNoteBodySchema,
});

export const customerNoteDeleteSchema = z.object({
  customerId: z.uuid(),
  noteId: z.uuid(),
});

export type CustomerNoteAddInput = z.infer<typeof customerNoteAddSchema>;
export type CustomerNoteDeleteInput = z.infer<typeof customerNoteDeleteSchema>;

/**
 * Parse a customer (or note) UUID. Returns null when missing or not a UUID.
 * Does not coerce or invent ids.
 */
export function parseCustomerUuid(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!UUID_PATTERN.test(trimmed)) {
    return null;
  }
  const parsed = z.uuid().safeParse(trimmed);
  return parsed.success ? parsed.data : null;
}

/**
 * Deep-link to the orders desk filtered by customer email.
 * Empty / non-string email → `/admin/orders` with no `q`.
 */
export function ordersHrefForCustomer(email: unknown): string {
  if (typeof email !== "string") {
    return "/admin/orders";
  }
  const trimmed = email.trim();
  if (!trimmed) {
    return "/admin/orders";
  }
  return `/admin/orders?q=${encodeURIComponent(trimmed)}`;
}

/**
 * Map Postgres / PostgREST errors for the customer-notes desk.
 * Never returns raw SQL, codes, or stack traces.
 */
export function mapCustomerNotesError(
  error: { code?: string; message?: string } | null | undefined,
): string {
  const code = error?.code ?? "";
  const message = error?.message ?? "";

  if (code === "23514" || /check constraint|violates check/i.test(message)) {
    return "Enter a note between 1 and 2000 characters.";
  }
  if (code === "23503" || /foreign key|violates foreign key/i.test(message)) {
    return "That customer could not be found.";
  }
  if (code === "42501" || /permission denied|row-level security/i.test(message)) {
    return "You do not have permission to change customer notes.";
  }
  return "That note could not be saved. Try again.";
}
