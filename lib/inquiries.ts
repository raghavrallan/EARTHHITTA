/**
 * Pure inquiry helpers (Phase 3 Wave 3D PR 3D.5).
 * Validation, status filters, rate-limit key, and error detection — unit-testable without DB.
 */

import { z } from "zod";
import { emailSchema } from "@/lib/validation";

export const INQUIRY_STATUSES = ["open", "resolved"] as const;

export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export type InquiryStatusFilter = "all" | InquiryStatus;

export const inquiryStatusFilterSchema = z.enum(["all", "open", "resolved"]);

/** Name, email, optional order reference, message — matches submit_inquiry SQL caps. */
export const inquiryInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Enter your name.")
    .max(80, "Keep the name under 80 characters."),
  email: emailSchema,
  orderNumber: z
    .string()
    .trim()
    .max(64, "Keep the order reference under 64 characters.")
    .transform((value) => (value.length > 0 ? value : undefined)),
  message: z
    .string()
    .trim()
    .min(10, "Share a little more in your message.")
    .max(2000, "Keep the message under 2000 characters."),
});

export type InquiryInput = z.infer<typeof inquiryInputSchema>;

/** Parse `?status=` for `/admin/inquiries`. Unknown / blank → `all`. */
export function parseInquiryStatusFilter(
  value: string | null | undefined,
): InquiryStatusFilter {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  const parsed = inquiryStatusFilterSchema.safeParse(raw);
  return parsed.success ? parsed.data : "all";
}

/** Map UI filter to DB status, or null when `all`. */
export function inquiryStatusFilterToDb(
  filter: InquiryStatusFilter,
): InquiryStatus | null {
  return filter === "all" ? null : filter;
}

export function inquiryStatusLabel(status: string): string {
  switch (status) {
    case "open":
      return "Open";
    case "resolved":
      return "Resolved";
    default:
      return status;
  }
}

/** True when a Postgres / PostgREST error is the inquiry rate-limit raise. */
export function isInquiryRateLimitError(message: string | null | undefined): boolean {
  if (!message) {
    return false;
  }
  return /too many inquiries/i.test(message);
}

/**
 * Normalize a client IP from common proxy headers.
 * Returns null when missing or clearly unusable.
 */
export function normalizeInquiryClientIp(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  // x-forwarded-for may be a comma-separated list; take the first hop.
  const first = value.split(",")[0]?.trim() ?? "";
  if (!first || first.length > 64) {
    return null;
  }
  // Reject characters that would make a messy rate key.
  if (!/^[0-9a-fA-F:.]+$/.test(first)) {
    return null;
  }
  return first.toLowerCase();
}

/**
 * Build a rate-limit key for `submit_inquiry`.
 * SQL ignores `p_rate_key` and derives keys from request IP / email; this helper
 * stays exported so the test monitor can unit-test IP vs email fallback.
 */
export function buildInquiryRateKey(input: {
  ip?: string | null;
  email: string;
}): string {
  const email = input.email.trim().toLowerCase();
  const ip = normalizeInquiryClientIp(input.ip);
  if (ip) {
    return `ip:${ip}`;
  }
  return `email:${email.slice(0, 180)}`;
}

/** True when a string looks like an order UUID (for admin deep-links). */
export function inquiryOrderNumberLooksLikeUuid(value: string | null | undefined): boolean {
  if (!value) {
    return false;
  }
  return z.uuid().safeParse(value.trim()).success;
}
