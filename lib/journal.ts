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
  if (!trimmed || trimmed.toLowerCase() === "all" || trimmed.length > 80) {
    return "all";
  }

  return knownCategories.includes(trimmed) ? trimmed : "all";
}

/** First matching essay is featured; the remainder stay in the grid. */
export function splitJournalFeaturedRest<T>(posts: T[]): {
  featured: T | undefined;
  rest: T[];
} {
  const [featured, ...rest] = posts;
  return { featured, rest };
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
  const selectedCategory = journalCategoryFromSearchParams(rawCategory, categories);
  const filtered =
    selectedCategory === "all"
      ? posts
      : posts.filter((post) => post.category === selectedCategory);
  const { featured, rest } = splitJournalFeaturedRest(filtered);
  return { categories, selectedCategory, filtered, featured, rest };
}
