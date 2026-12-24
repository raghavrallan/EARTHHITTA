/**
 * Pure home-content CMS helpers (Phase 3 Wave 3F PR 3F.2).
 * Validate botanicals / craft_steps / editorial_pages form inputs without
 * z.coerce.number(); map Postgres errors for the desk. Never leak raw SQL.
 */

import { z } from "zod";
import { validateImageUrl } from "@/lib/validation";

/** Matches `editorial_pages.slug` / journal slug check. */
export const CONTENT_SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** UUID shape for botanical / craft row ids. */
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Non-negative base-10 integer string (no sign, hex, or scientific). */
const NON_NEGATIVE_INT_PATTERN = /^\d+$/;

/** Postgres `integer` / `int4` upper bound. */
export const INT4_MAX = 2_147_483_647;

export const CONTENT_TABS = ["botanicals", "craft", "editorial"] as const;
export type ContentTab = (typeof CONTENT_TABS)[number];

const SLUG_MAX = 80;
const SHORT_MAX = 120;
const MEDIUM_MAX = 400;
const LONG_MAX = 8000;
const ICON_MAX = 64;
const STEP_NUMBER_MAX = 16;
const IMAGE_ALT_MAX = 200;

export type BotanicalFields = {
  origin: string;
  name: string;
  latin: string;
  body: string;
  icon: string;
  sort_order: number;
};

export type CraftStepFields = {
  step_number: string;
  title: string;
  body: string;
  icon: string;
  label: string;
  sort_order: number;
};

export type EditorialFields = {
  slug: string;
  kicker: string;
  title: string;
  subtitle: string;
  body: string;
  image_url: string | null;
  image_alt: string;
  extra: Record<string, unknown>;
};

export type ContentValidation<T> = { ok: true; data: T } | { ok: false; error: string };

function isBlankString(raw: unknown): boolean {
  return typeof raw === "string" && raw.trim() === "";
}

/** FormData-friendly optional: missing / null → undefined so Zod `.optional()` stays quiet. */
export function optionalFormValue(raw: FormDataEntryValue | null | undefined): string | undefined {
  if (raw == null) {
    return undefined;
  }
  if (typeof raw !== "string") {
    return undefined;
  }
  return raw;
}

/**
 * Parse a required non-negative integer (0..INT4_MAX).
 * Accepts a safe integer number or a base-10 digit string.
 * Rejects null, booleans, arrays, floats, hex, scientific, and empty strings.
 * Does not coerce via Number() / z.coerce.
 */
export function parseNonNegativeInt(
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
    if (!NON_NEGATIVE_INT_PATTERN.test(trimmed)) {
      return { ok: false, error: invalidMessage };
    }
    const n = Number.parseInt(trimmed, 10);
    if (!Number.isSafeInteger(n) || n < 0 || n > INT4_MAX) {
      return { ok: false, error: invalidMessage };
    }
    return { ok: true, value: n };
  }
  if (!Number.isFinite(raw) || !Number.isSafeInteger(raw) || raw < 0 || raw > INT4_MAX) {
    return { ok: false, error: invalidMessage };
  }
  return { ok: true, value: raw };
}

/** Trim + lowercase slug matching editorial_pages / journal check constraint. */
export function parseContentSlug(
  raw: unknown,
  emptyMessage = "Enter a slug.",
): { ok: true; slug: string } | { ok: false; error: string } {
  if (raw == null || typeof raw !== "string") {
    return { ok: false, error: emptyMessage };
  }
  const slug = raw.trim().toLowerCase();
  if (!slug) {
    return { ok: false, error: emptyMessage };
  }
  if (slug.length > SLUG_MAX) {
    return { ok: false, error: `Use a slug of at most ${SLUG_MAX} characters.` };
  }
  if (!CONTENT_SLUG_PATTERN.test(slug)) {
    return {
      ok: false,
      error: "Use a lowercase slug with letters, numbers, and single hyphens.",
    };
  }
  return { ok: true, slug };
}

export function parseContentUuid(
  raw: unknown,
  emptyMessage = "Choose a row to edit.",
): { ok: true; id: string } | { ok: false; error: string } {
  if (typeof raw !== "string" || !UUID_PATTERN.test(raw.trim())) {
    return { ok: false, error: emptyMessage };
  }
  return { ok: true, id: raw.trim() };
}

/** Allowlist `?tab=` — unknown values fall back to botanicals. */
export function parseContentTab(raw: string | null | undefined): ContentTab {
  if (raw === "botanicals" || raw === "craft" || raw === "editorial") {
    return raw;
  }
  return "botanicals";
}

/**
 * Guard `?edit=` for a tab. `new` is allowed. UUID required for botanicals/craft;
 * slug required for editorial. Invalid → null (ignore).
 */
export function parseContentEditParam(
  tab: ContentTab,
  raw: string | null | undefined,
): "new" | string | null {
  if (raw == null || raw === "") {
    return null;
  }
  if (raw === "new") {
    return "new";
  }
  if (tab === "editorial") {
    return parseContentSlug(raw).ok ? raw.trim().toLowerCase() : null;
  }
  return parseContentUuid(raw).ok ? raw.trim() : null;
}

const trimmedRequired = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, `Enter ${label}.`)
    .max(max, `${label.charAt(0).toUpperCase()}${label.slice(1)} is too long.`);

/** Zod schema for botanical create/update (sort_order already parsed as number). */
export const botanicalFieldsSchema = z.object({
  origin: trimmedRequired(1, SHORT_MAX, "an origin"),
  name: trimmedRequired(1, SHORT_MAX, "a name"),
  latin: trimmedRequired(1, SHORT_MAX, "a Latin name"),
  body: trimmedRequired(1, LONG_MAX, "a description"),
  icon: trimmedRequired(1, ICON_MAX, "an icon name"),
  sort_order: z
    .number()
    .int("Sort order must be a whole number.")
    .min(0, "Sort order must be zero or greater.")
    .max(INT4_MAX, "Sort order is too large."),
});

/** Zod schema for craft step create/update. */
export const craftStepFieldsSchema = z.object({
  step_number: trimmedRequired(1, STEP_NUMBER_MAX, "a step number"),
  title: trimmedRequired(1, SHORT_MAX, "a title"),
  body: trimmedRequired(1, LONG_MAX, "a description"),
  icon: trimmedRequired(1, ICON_MAX, "an icon name"),
  label: trimmedRequired(1, SHORT_MAX, "a label"),
  sort_order: z
    .number()
    .int("Sort order must be a whole number.")
    .min(0, "Sort order must be zero or greater.")
    .max(INT4_MAX, "Sort order is too large."),
});

const editorialSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Enter a slug.")
  .max(SLUG_MAX, `Use a slug of at most ${SLUG_MAX} characters.`)
  .regex(CONTENT_SLUG_PATTERN, "Use a lowercase slug with letters, numbers, and single hyphens.");

/** Optional image: blank → null; present → https allow-listed host. */
const optionalEditorialImage = z
  .string()
  .trim()
  .transform((value) => (value.length === 0 ? null : value))
  .refine((value) => value === null || validateImageUrl(value), {
    message: "Image must be https and from an allowed host (Google or this project's storage).",
  });

export const editorialFieldsSchema = z.object({
  slug: editorialSlugSchema,
  kicker: z.string().trim().max(MEDIUM_MAX, "Kicker is too long."),
  title: trimmedRequired(1, SHORT_MAX, "a title"),
  subtitle: z.string().trim().max(MEDIUM_MAX, "Subtitle is too long."),
  body: trimmedRequired(1, LONG_MAX, "a body"),
  image_url: optionalEditorialImage,
  image_alt: z.string().trim().max(IMAGE_ALT_MAX, "Image description is too long."),
  extra: z.record(z.string(), z.unknown()),
});

function firstZodMessage(error: z.ZodError, fallback: string): string {
  const issue = error.issues[0];
  return issue?.message ?? fallback;
}

/** Parse botanical form unknowns into a DB-ready row (no id). */
export function validateBotanicalInput(input: {
  origin?: unknown;
  name?: unknown;
  latin?: unknown;
  body?: unknown;
  icon?: unknown;
  sort_order?: unknown;
}): ContentValidation<BotanicalFields> {
  const sort = parseNonNegativeInt(
    input.sort_order,
    "Enter a sort order.",
    "Sort order must be a whole number from 0 up.",
  );
  if (!sort.ok) {
    return sort;
  }
  const parsed = botanicalFieldsSchema.safeParse({
    origin: input.origin ?? "",
    name: input.name ?? "",
    latin: input.latin ?? "",
    body: input.body ?? "",
    icon: input.icon ?? "",
    sort_order: sort.value,
  });
  if (!parsed.success) {
    return { ok: false, error: firstZodMessage(parsed.error, "Check the botanical fields.") };
  }
  return { ok: true, data: parsed.data };
}

/** Parse craft-step form unknowns into a DB-ready row (no id). */
export function validateCraftStepInput(input: {
  step_number?: unknown;
  title?: unknown;
  body?: unknown;
  icon?: unknown;
  label?: unknown;
  sort_order?: unknown;
}): ContentValidation<CraftStepFields> {
  const sort = parseNonNegativeInt(
    input.sort_order,
    "Enter a sort order.",
    "Sort order must be a whole number from 0 up.",
  );
  if (!sort.ok) {
    return sort;
  }
  const parsed = craftStepFieldsSchema.safeParse({
    step_number: input.step_number ?? "",
    title: input.title ?? "",
    body: input.body ?? "",
    icon: input.icon ?? "",
    label: input.label ?? "",
    sort_order: sort.value,
  });
  if (!parsed.success) {
    return { ok: false, error: firstZodMessage(parsed.error, "Check the craft step fields.") };
  }
  return { ok: true, data: parsed.data };
}

/**
 * Parse editorial `extra` JSON.
 * Blank / missing → `{}`. Invalid JSON or non-object → error.
 */
export function parseEditorialExtra(
  raw: unknown,
): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  if (raw == null || isBlankString(raw)) {
    return { ok: true, value: {} };
  }
  if (typeof raw !== "string") {
    return { ok: false, error: "Extra must be a JSON object." };
  }
  try {
    const value = JSON.parse(raw) as unknown;
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      return { ok: false, error: "Extra must be a JSON object." };
    }
    return { ok: true, value: value as Record<string, unknown> };
  } catch {
    return { ok: false, error: "Extra must be valid JSON." };
  }
}

/** Parse editorial form unknowns into a DB-ready row. */
export function validateEditorialInput(input: {
  slug?: unknown;
  kicker?: unknown;
  title?: unknown;
  subtitle?: unknown;
  body?: unknown;
  image_url?: unknown;
  image_alt?: unknown;
  extra?: unknown;
}): ContentValidation<EditorialFields> {
  const extra = parseEditorialExtra(input.extra);
  if (!extra.ok) {
    return extra;
  }
  const parsed = editorialFieldsSchema.safeParse({
    slug: input.slug ?? "",
    kicker: input.kicker ?? "",
    title: input.title ?? "",
    subtitle: input.subtitle ?? "",
    body: input.body ?? "",
    image_url: typeof input.image_url === "string" ? input.image_url : "",
    image_alt: input.image_alt ?? "",
    extra: extra.value,
  });
  if (!parsed.success) {
    return { ok: false, error: firstZodMessage(parsed.error, "Check the editorial fields.") };
  }
  return { ok: true, data: parsed.data };
}

export function botanicalWritePayload(data: BotanicalFields) {
  return {
    origin: data.origin,
    name: data.name,
    latin: data.latin,
    body: data.body,
    icon: data.icon,
    sort_order: data.sort_order,
  };
}

export function craftStepWritePayload(data: CraftStepFields) {
  return {
    step_number: data.step_number,
    title: data.title,
    body: data.body,
    icon: data.icon,
    label: data.label,
    sort_order: data.sort_order,
  };
}

export function editorialWritePayload(data: EditorialFields) {
  return {
    slug: data.slug,
    kicker: data.kicker,
    title: data.title,
    subtitle: data.subtitle,
    body: data.body,
    image_url: data.image_url,
    image_alt: data.image_alt,
    extra: data.extra,
  };
}

/** Pretty-print extra jsonb for the desk textarea. */
export function formatEditorialExtra(extra: unknown): string {
  if (extra == null) {
    return "{}";
  }
  try {
    return JSON.stringify(extra, null, 2);
  } catch {
    return "{}";
  }
}

/**
 * Storefront paths to revalidate for an editorial slug.
 * Home section slugs (`home-*`) hit `/`; story / ingredients / policy pages hit their routes.
 */
export function editorialStorefrontPaths(slug: string): string[] {
  if (slug.startsWith("home-")) {
    return ["/"];
  }
  if (slug === "story") {
    return ["/story"];
  }
  if (slug === "ingredients") {
    return ["/ingredients"];
  }
  if (slug === "shipping" || slug === "faq" || slug === "privacy" || slug === "terms") {
    return [`/pages/${slug}`];
  }
  return ["/"];
}

/**
 * Map Postgres / PostgREST errors for the content desk.
 * Never returns raw SQL, codes, or stack traces.
 */
export function mapContentCmsError(
  error: { code?: string; message?: string } | null | undefined,
  kind: "botanical" | "craft" | "editorial",
): string {
  const code = error?.code ?? "";
  const message = error?.message ?? "";
  const noun =
    kind === "botanical" ? "botanical" : kind === "craft" ? "craft step" : "editorial page";

  if (code === "23505" || /duplicate key|unique constraint/i.test(message)) {
    if (kind === "editorial" || /slug/i.test(message)) {
      return "An editorial page with that slug already exists.";
    }
    return `That ${noun} could not be saved because it conflicts with an existing row.`;
  }
  if (code === "23514" || /check constraint|violates check/i.test(message)) {
    if (/slug/i.test(message)) {
      return "Use a lowercase slug with letters, numbers, and single hyphens.";
    }
    return `That ${noun} could not be saved. Check the values and try again.`;
  }
  if (code === "42501" || /permission denied|row-level security/i.test(message)) {
    return `You do not have permission to change ${noun}s.`;
  }
  return `That ${noun} could not be saved. Try again.`;
}
