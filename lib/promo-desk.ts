/**
 * Pure promo-desk helpers (Phase 3 Wave 3E PR 3E.4).
 * Validate create/edit form inputs without z.coerce.number(); map Postgres errors for the desk.
 */

import { DISCOUNT_TYPES, type DiscountType } from "@/lib/discounts";
import { formatMoney, parseMoneyCents, rupeesToPaise } from "@/lib/money";

/** Matches `discount_codes_code_charset_chk` / `normalizeDiscountCode`. */
const PROMO_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,63}$/;

/** Positive base-10 integer string (no sign, hex, or scientific). */
const POSITIVE_INT_PATTERN = /^\d+$/;

/** UUID shape for desk ids (matches `z.uuid()` style). */
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Postgres `integer` / `int4` upper bound (matches `parseMoneyCents`). */
const INT4_MAX = 2_147_483_647;

export type PromoDeskFields = {
  code: string;
  discount_type: DiscountType;
  discount_value: number;
  active: boolean;
  max_uses: number | null;
  per_user_limit: number | null;
  min_subtotal_paise: number;
  starts_at: string | null;
  ends_at: string | null;
};

export type PromoDeskValidation =
  | { ok: true; data: PromoDeskFields }
  | { ok: false; error: string };

function isBlankString(raw: unknown): boolean {
  return typeof raw === "string" && raw.trim() === "";
}

/**
 * Parse a required positive integer (1..).
 * Accepts a safe integer number or a base-10 digit string.
 * Rejects null, booleans, arrays, floats, hex, scientific, and empty strings.
 */
export function parsePositiveInt(
  raw: unknown,
  emptyMessage: string,
  invalidMessage: string,
): { ok: true; value: number } | { ok: false; error: string } {
  if (raw == null || isBlankString(raw)) {
    return { ok: false, error: emptyMessage };
  }
  if (typeof raw !== "number" && typeof raw !== "string") {
    return { ok: false, error: invalidMessage };
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!POSITIVE_INT_PATTERN.test(trimmed)) {
      return { ok: false, error: invalidMessage };
    }
    const n = Number.parseInt(trimmed, 10);
    if (!Number.isSafeInteger(n) || n < 1 || n > INT4_MAX) {
      return { ok: false, error: invalidMessage };
    }
    return { ok: true, value: n };
  }
  if (!Number.isSafeInteger(raw) || raw < 1 || raw > INT4_MAX) {
    return { ok: false, error: invalidMessage };
  }
  return { ok: true, value: raw };
}

/**
 * Optional positive integer: blank / null / undefined → null (unlimited).
 * Present values must be a positive whole number.
 */
export function parseOptionalPositiveInt(
  raw: unknown,
  invalidMessage: string,
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (raw == null || isBlankString(raw)) {
    return { ok: true, value: null };
  }
  return parsePositiveInt(raw, invalidMessage, invalidMessage);
}

/** Trim + uppercase promo code; must match discount_codes charset. */
export function parsePromoCode(
  raw: unknown,
): { ok: true; code: string } | { ok: false; error: string } {
  if (raw == null || typeof raw !== "string") {
    return { ok: false, error: "Enter a promo code." };
  }
  const code = raw.trim().toUpperCase();
  if (code.length < 2 || code.length > 64) {
    return { ok: false, error: "Enter a promo code between 2 and 64 characters." };
  }
  if (!PROMO_CODE_PATTERN.test(code)) {
    return {
      ok: false,
      error: "Use letters, numbers, underscore, or hyphen (start with a letter or number).",
    };
  }
  return { ok: true, code };
}

export function parseDiscountType(
  raw: unknown,
): { ok: true; discount_type: DiscountType } | { ok: false; error: string } {
  if (typeof raw !== "string") {
    return { ok: false, error: "Choose percent or fixed." };
  }
  const value = raw.trim().toLowerCase();
  if ((DISCOUNT_TYPES as readonly string[]).includes(value)) {
    return { ok: true, discount_type: value as DiscountType };
  }
  return { ok: false, error: "Choose percent or fixed." };
}

/**
 * Discount value from the desk form.
 * Percent: whole number 1..100 (digit string or integer).
 * Fixed: rupees string (same as formulations — `rupeesToPaise`), stored as positive paise.
 */
export function parseDiscountValue(
  raw: unknown,
  discountType: DiscountType,
): { ok: true; discount_value: number } | { ok: false; error: string } {
  if (discountType === "percent") {
    const parsed = parsePositiveInt(
      raw,
      "Enter a percent between 1 and 100.",
      "Percent must be a whole number from 1 to 100.",
    );
    if (!parsed.ok) {
      return parsed;
    }
    if (parsed.value > 100) {
      return { ok: false, error: "Percent must be a whole number from 1 to 100." };
    }
    return { ok: true, discount_value: parsed.value };
  }

  if (raw == null || typeof raw !== "string") {
    return { ok: false, error: "Enter a fixed amount in rupees greater than zero." };
  }
  const paise = rupeesToPaise(raw);
  if (paise === null || paise > INT4_MAX) {
    return { ok: false, error: "Enter a fixed amount in rupees greater than zero." };
  }
  return { ok: true, discount_value: paise };
}

/**
 * Minimum subtotal from the desk (rupees → paise), default 0.
 * Blank → 0. Uses `parseMoneyCents` (allows zero), matching settings amounts.
 */
export function parseMinSubtotalPaise(
  raw: unknown,
): { ok: true; min_subtotal_paise: number } | { ok: false; error: string } {
  if (raw == null || isBlankString(raw)) {
    return { ok: true, min_subtotal_paise: 0 };
  }
  if (typeof raw !== "string") {
    return { ok: false, error: "Enter a minimum subtotal in rupees (0 or more)." };
  }
  const paise = parseMoneyCents(raw);
  if (paise === null) {
    return { ok: false, error: "Enter a minimum subtotal in rupees (0 or more)." };
  }
  return { ok: true, min_subtotal_paise: paise };
}

/**
 * Checkbox / form active flag. Accepts boolean, "on"/"true"/"1", or "off"/"false"/"0".
 * Missing → false (unchecked checkbox).
 */
export function parseActiveFlag(raw: unknown): boolean {
  if (typeof raw === "boolean") {
    return raw;
  }
  if (raw == null) {
    return false;
  }
  if (typeof raw === "string") {
    const value = raw.trim().toLowerCase();
    return value === "on" || value === "true" || value === "1";
  }
  return false;
}

/** Timezone-less datetime-local from `<input type="datetime-local">`. */
const DATETIME_LOCAL_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/;

/** Explicit ISO zone: `Z` or `±HH:MM` / `±HHMM`. */
const EXPLICIT_ZONE_PATTERN = /(?:[zZ]|[+-]\d{2}:?\d{2})$/;

/**
 * Optional ISO or datetime-local (`YYYY-MM-DDTHH:mm` / with seconds).
 * Blank → null. Invalid → error. Returns UTC ISO string.
 * Timezone-less datetime-local values are interpreted as Asia/Kolkata (IST, +05:30).
 * Explicit `Z` or `±HH:MM` offsets are preserved.
 */
export function parseOptionalTimestamp(
  raw: unknown,
  label: string,
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw == null || isBlankString(raw)) {
    return { ok: true, value: null };
  }
  if (typeof raw !== "string") {
    return { ok: false, error: `Enter a valid ${label}.` };
  }
  const trimmed = raw.trim();
  const asUtc =
    DATETIME_LOCAL_PATTERN.test(trimmed) && !EXPLICIT_ZONE_PATTERN.test(trimmed)
      ? `${trimmed}+05:30`
      : trimmed;
  const date = new Date(asUtc);
  if (Number.isNaN(date.getTime())) {
    return { ok: false, error: `Enter a valid ${label}.` };
  }
  return { ok: true, value: date.toISOString() };
}

export function parsePromoId(
  raw: unknown,
): { ok: true; id: string } | { ok: false; error: string } {
  if (typeof raw !== "string" || !UUID_PATTERN.test(raw.trim())) {
    return { ok: false, error: "Choose a promo code." };
  }
  return { ok: true, id: raw.trim() };
}

/** Validate the full create/edit payload (FormData-friendly unknowns). */
export function validatePromoDeskInput(input: {
  code: unknown;
  discount_type: unknown;
  discount_value: unknown;
  active?: unknown;
  max_uses?: unknown;
  per_user_limit?: unknown;
  /** Rupees form field for min subtotal (converted to paise). */
  min_subtotal?: unknown;
  starts_at?: unknown;
  ends_at?: unknown;
}): PromoDeskValidation {
  const code = parsePromoCode(input.code);
  if (!code.ok) {
    return code;
  }
  const discountType = parseDiscountType(input.discount_type);
  if (!discountType.ok) {
    return discountType;
  }
  const discountValue = parseDiscountValue(input.discount_value, discountType.discount_type);
  if (!discountValue.ok) {
    return discountValue;
  }
  const maxUses = parseOptionalPositiveInt(
    input.max_uses,
    "Max uses must be a whole number greater than zero, or blank for unlimited.",
  );
  if (!maxUses.ok) {
    return maxUses;
  }
  const perUser = parseOptionalPositiveInt(
    input.per_user_limit,
    "Per-customer limit must be a whole number greater than zero, or blank for unlimited.",
  );
  if (!perUser.ok) {
    return perUser;
  }
  const minSubtotal = parseMinSubtotalPaise(input.min_subtotal);
  if (!minSubtotal.ok) {
    return minSubtotal;
  }
  const startsAt = parseOptionalTimestamp(input.starts_at, "start time");
  if (!startsAt.ok) {
    return startsAt;
  }
  const endsAt = parseOptionalTimestamp(input.ends_at, "end time");
  if (!endsAt.ok) {
    return endsAt;
  }
  if (startsAt.value && endsAt.value) {
    const startMs = new Date(startsAt.value).getTime();
    const endMs = new Date(endsAt.value).getTime();
    if (!(endMs > startMs)) {
      return { ok: false, error: "End time must be after the start time." };
    }
  }

  return {
    ok: true,
    data: {
      code: code.code,
      discount_type: discountType.discount_type,
      discount_value: discountValue.discount_value,
      active: parseActiveFlag(input.active),
      max_uses: maxUses.value,
      per_user_limit: perUser.value,
      min_subtotal_paise: minSubtotal.min_subtotal_paise,
      starts_at: startsAt.value,
      ends_at: endsAt.value,
    },
  };
}

/** Human label for list cells, e.g. `15% off` or `₹100.00 off`. */
export function formatPromoDiscountLabel(
  discountType: DiscountType,
  discountValue: number,
): string {
  if (discountType === "percent") {
    return `${discountValue}% off`;
  }
  return `${formatMoney(discountValue)} off`;
}

/**
 * datetime-local value from a stored timestamptz, always in Asia/Kolkata (IST),
 * independent of the server host timezone (Vercel runs UTC).
 */
export function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "";
  const year = pick("year");
  const month = pick("month");
  const day = pick("day");
  // Some engines may emit hour "24" for midnight; datetime-local wants "00".
  const hourRaw = pick("hour");
  const hour = hourRaw === "24" ? "00" : hourRaw.padStart(2, "0");
  const minute = pick("minute").padStart(2, "0");
  if (!year || !month || !day || !hour || !minute) {
    return "";
  }
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/** Rupees string for fixed-value / min-subtotal form defaults. */
export function paiseToRupeesInput(paise: number): string {
  if (!Number.isSafeInteger(paise) || paise < 0) {
    return "0";
  }
  return (paise / 100).toFixed(2);
}

/**
 * Map Postgres / PostgREST errors for the promo desk.
 * Never returns raw SQL, codes, or stack traces.
 */
export function mapPromoDeskError(
  error: { code?: string; message?: string } | null | undefined,
): string {
  const code = error?.code ?? "";
  const message = error?.message ?? "";

  if (code === "23505" || /duplicate key|unique constraint/i.test(message)) {
    return "A promo code with that code already exists.";
  }
  if (code === "23514" || /check constraint|violates check/i.test(message)) {
    if (/window|ends_at|starts_at/i.test(message)) {
      return "End time must be after the start time.";
    }
    if (/percent/i.test(message)) {
      return "Percent must be a whole number from 1 to 100.";
    }
    if (/charset|code_/i.test(message)) {
      return "Use letters, numbers, underscore, or hyphen (start with a letter or number).";
    }
    return "That promo could not be saved. Check the values and try again.";
  }
  if (code === "42501" || /permission denied|row-level security/i.test(message)) {
    return "You do not have permission to change promo codes.";
  }
  return "That promo could not be saved. Try again.";
}
