/**
 * Admin email outbox desk helpers (Phase 3 Wave 3B PR 3B.5).
 * Pure status filter + resend input builders — no secrets, no logging of recipients.
 */

import { z } from "zod";
import type { EnqueueEmailOutboxInput } from "@/lib/email/outbox";

/** UI filter values (sending maps to DB status `processing`). */
export const emailOutboxStatusFilterSchema = z.enum([
  "all",
  "queued",
  "sending",
  "sent",
  "failed",
]);

export type EmailOutboxStatusFilter = z.infer<typeof emailOutboxStatusFilterSchema>;

/** DB statuses stored on `email_outbox.status`. */
export type EmailOutboxDbStatus = "queued" | "processing" | "sent" | "failed";

export const resendEmailOutboxFormSchema = z.object({
  outboxId: z.uuid(),
});

export type ResendEmailOutboxSource = {
  id: string;
  template: string;
  to_email: string;
  order_id: string | null;
  payload: Record<string, unknown>;
};

/**
 * Parse `?status=` for the admin outbox list.
 * Unknown / blank values become `all`.
 */
export function parseEmailOutboxStatusFilter(
  raw: string | null | undefined,
): EmailOutboxStatusFilter {
  const parsed = emailOutboxStatusFilterSchema.safeParse(
    typeof raw === "string" ? raw.trim().toLowerCase() : raw,
  );
  return parsed.success ? parsed.data : "all";
}

/**
 * Map a UI filter to the DB status column, or null when no filter (`all`).
 * `sending` → `processing`.
 */
export function emailOutboxStatusFilterToDb(
  filter: EmailOutboxStatusFilter,
): EmailOutboxDbStatus | null {
  switch (filter) {
    case "all":
      return null;
    case "queued":
      return "queued";
    case "sending":
      return "processing";
    case "sent":
      return "sent";
    case "failed":
      return "failed";
  }
}

/** Human label for a DB status (processing shown as Sending). */
export function emailOutboxStatusLabel(status: string): string {
  if (status === "processing") return "Sending";
  if (status === "queued") return "Queued";
  if (status === "sent") return "Sent";
  if (status === "failed") return "Failed";
  return status;
}

/**
 * New idempotency key for an admin resend so the original outbox row stays intact.
 * Format: `resend:{sourceId}:{isoTimestamp}` (unique per click; never reuses the source key).
 */
export function resendEmailIdempotencyKey(
  sourceId: string,
  now: Date = new Date(),
): string {
  return `resend:${sourceId}:${now.toISOString()}`;
}

/**
 * Build enqueue input that copies template / recipient / order / payload from a
 * selected outbox row, with a fresh idempotency key for audit history.
 */
export function buildResendEmailOutboxInput(
  source: ResendEmailOutboxSource,
  now: Date = new Date(),
): EnqueueEmailOutboxInput {
  return {
    template: source.template,
    toEmail: source.to_email,
    idempotencyKey: resendEmailIdempotencyKey(source.id, now),
    orderId: source.order_id,
    payload: source.payload ?? {},
  };
}
