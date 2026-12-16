import { z } from "zod";

const categoryParamSchema = z.union([z.string(), z.array(z.string())]).optional();

/**
 * Parse `/journal?category=` from Next searchParams without throwing.
 * Accepts string | string[], takes the first value, trims, caps length.
 * Missing / empty / "all" / bad shape → `undefined` (show every essay).
 * A non-empty string is returned as-is so an unknown category filters to an empty list.
 */
export function parseJournalCategory(raw: unknown): string | undefined {
  const parsed = categoryParamSchema.safeParse(raw);
  if (!parsed.success) {
    return undefined;
  }

  const value = parsed.data;
  const first = Array.isArray(value) ? value[0] : value;
  if (typeof first !== "string") {
    return undefined;
  }

  const trimmed = first.trim();
  if (!trimmed || trimmed.toLowerCase() === "all" || trimmed.length > 80) {
    return undefined;
  }

  return trimmed;
}

export function buildJournalIndex<T extends { category: string }>(
  posts: T[],
  rawCategory: unknown,
): {
  categories: string[];
  selectedCategory: "all" | string;
  filtered: T[];
  featured: T | undefined;
  rest: T[];
} {
  const categories = [...new Set(posts.map((post) => post.category).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
  const selected = parseJournalCategory(rawCategory);
  const filtered = selected === undefined ? posts : posts.filter((post) => post.category === selected);
  const [featured, ...rest] = filtered;
  return {
    categories,
    selectedCategory: selected ?? "all",
    filtered,
    featured,
    rest,
  };
}
