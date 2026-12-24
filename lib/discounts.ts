/**
 * Pure discount helpers (Phase 3 Wave 3E PR 3E.3).
 * Normalize codes, mirror SQL discount math, and map SQL errors for checkout.
 */

import { z } from "zod";

export const DISCOUNT_TYPES = ["percent", "fixed"] as const;

export type DiscountType = (typeof DISCOUNT_TYPES)[number];

/** Single promo code: 2..64 chars, A–Z / 0–9 / _ / -, no stacking separators. */
const DISCOUNT_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,63}$/;

/**
 * Trim + uppercase a raw code.
 * Returns null for blank input.
 * Throws when the string looks like stacked/multi codes or fails charset/length.
 */
export function normalizeDiscountCode(raw: string | null | undefined): string | null {
  if (raw == null) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  // Reject stacked / multi-code strings (comma, whitespace, slash, semicolon, pipe).
  if (/[\s,;/|]+/.test(trimmed)) {
    throw new Error("Enter one discount code only.");
  }
  const normalized = trimmed.toUpperCase();
  if (normalized.length < 2 || normalized.length > 64) {
    throw new Error("Enter a valid discount code.");
  }
  if (!DISCOUNT_CODE_PATTERN.test(normalized)) {
    throw new Error("Enter a valid discount code.");
  }
  return normalized;
}

/**
 * Optional form field → normalized code or undefined.
 * Blank / missing → undefined. Invalid format → Zod issue.
 */
export const discountCodeFormSchema = z
  .string()
  .optional()
  .transform((value, ctx) => {
    if (value == null || value.trim().length === 0) {
      return undefined;
    }
    try {
      return normalizeDiscountCode(value) ?? undefined;
    } catch (caught) {
      ctx.addIssue({
        code: "custom",
        message: caught instanceof Error ? caught.message : "Enter a valid discount code.",
      });
      return z.NEVER;
    }
  });

/**
 * Pure mirror of SQL discount math in quote_amounts / place_order:
 * percent = least(round((subtotal * value) / 100), subtotal)
 * fixed   = least(value, subtotal)
 */
export function computeDiscountPaise(
  subtotalPaise: number,
  discountType: DiscountType,
  discountValue: number,
): number {
  if (!Number.isSafeInteger(subtotalPaise) || subtotalPaise < 0) {
    throw new Error("Subtotal must be a non-negative integer.");
  }
  if (!Number.isSafeInteger(discountValue) || discountValue <= 0) {
    throw new Error("Discount value must be a positive integer.");
  }
  if (discountType === "percent") {
    if (discountValue > 100) {
      throw new Error("Percent discount cannot exceed 100.");
    }
    return Math.min(Math.round((subtotalPaise * discountValue) / 100), subtotalPaise);
  }
  if (discountType === "fixed") {
    return Math.min(discountValue, subtotalPaise);
  }
  throw new Error("Discount type must be percent or fixed.");
}

const DISCOUNT_SQL_MESSAGES: ReadonlyArray<{ match: RegExp; message: string }> = [
  {
    match: /discount code is not valid yet/i,
    message: "That discount code is not valid yet.",
  },
  {
    match: /discount code has expired/i,
    message: "That discount code has expired.",
  },
  {
    match: /discount code is not active/i,
    message: "That discount code is not available.",
  },
  {
    match: /discount code is not valid/i,
    message: "That discount code is not valid.",
  },
  {
    match: /discount code needs a higher subtotal/i,
    message: "That discount code needs a higher bag total.",
  },
  {
    match: /discount code has been fully used/i,
    message: "That discount code has been fully used.",
  },
  {
    match: /discount code has reached its limit/i,
    message: "That discount code has reached its limit for your account.",
  },
  {
    match: /order total after discount is below the minimum/i,
    message: "The order total after discount is below the minimum.",
  },
  {
    match: /enter one discount code only/i,
    message: "Enter one discount code only.",
  },
];

/**
 * Map SQL / helper discount errors to clean checkout copy.
 * Returns null when the message is not a known discount error.
 */
export function mapDiscountError(message: string | null | undefined): string | null {
  if (!message) {
    return null;
  }
  // Never surface stack traces or SQL internals.
  if (/stack|relation |column |permission denied|sqlstate/i.test(message)) {
    return "That discount code could not be applied.";
  }
  for (const entry of DISCOUNT_SQL_MESSAGES) {
    if (entry.match.test(message)) {
      return entry.message;
    }
  }
  if (/discount code/i.test(message)) {
    return "That discount code could not be applied.";
  }
  return null;
}
