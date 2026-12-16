import { z } from "zod";

const categoryParamSchema = z.union([z.string(), z.array(z.string())]).optional();

/**
 * Parse `/journal?category=` from Next searchParams without throwing.
 * Accepts string | string[], takes the first value, trims, and returns it only when
 * it matches a known category. Anything else (missing, empty, unknown, bad shape) is `"all"`.
 */
export function journalCategoryFromSearchParams(
  raw: unknown,
  knownCategories: readonly string[],
): "all" | string {
  const parsed = categoryParamSchema.safeParse(raw);
  if (!parsed.success) {
    return "all";
  }

  const value = parsed.data;
  const first = Array.isArray(value) ? value[0] : value;
  if (typeof first !== "string") {
    return "all";
  }

  const trimmed = first.trim();
  if (!trimmed || trimmed.toLowerCase() === "all") {
    return "all";
  }

  return knownCategories.includes(trimmed) ? trimmed : "all";
}
