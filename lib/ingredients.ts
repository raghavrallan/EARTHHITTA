/**
 * Pure helpers for the /ingredients Botanical Library page.
 * Filter chips map botanical name/latin into Stitch type categories;
 * hero stats and Ritus count are layout contracts the feature test asserts.
 */

export const INGREDIENTS_EDITORIAL_SLUG = "ingredients" as const;

/** Split editorial body into paragraphs for the ingredients hero. */
export function splitIngredientsBody(body: string): string[] {
  return body.split(/\n\n+/).filter((paragraph) => paragraph.trim().length > 0);
}

export type BotanicalCategory = "all" | "roots" | "flowers" | "resins" | "leaves" | "fruits";

export const BOTANICAL_CATEGORIES: { id: BotanicalCategory; label: string }[] = [
  { id: "all", label: "All Botanicals" },
  { id: "roots", label: "Roots & Barks" },
  { id: "flowers", label: "Sacred Flowers" },
  { id: "resins", label: "Medicinal Resins & Woods" },
  { id: "leaves", label: "Leaves & Herbs" },
  { id: "fruits", label: "Sun-Dried Fruits & Seeds" },
];

export const INGREDIENTS_HERO_STATS = [
  { value: "100%", label: "Whole Plant" },
  { value: "6 Ritus", label: "Solar Cycles" },
  { value: "Zero", label: "Isolates" },
  { value: "Single", label: "Origin" },
] as const;

/** Six Ayurvedic seasons in the Cosmic Rhythm Alignment band. */
export const INGREDIENTS_RITUS_COUNT = 6;

/** Four Clean Alchemy Standard cards. */
export const INGREDIENTS_ALCHEMY_STANDARDS_COUNT = 4;

export interface IngredientsBotanicalRow {
  id: string;
  origin: string;
  name: string;
  latin: string;
  body: string;
  icon: string;
}

/**
 * Map a botanical into a filter chip category from name + latin.
 * Unknown specimens stay under `all` so they only appear when that chip is selected.
 */
export function botanicalCategoryFor(name: string, latin: string): BotanicalCategory {
  const key = `${name} ${latin}`.toLowerCase();
  if (key.includes("saffron") || key.includes("crocus") || key.includes("rose") || key.includes("rosa")) {
    return "flowers";
  }
  if (key.includes("sandal") || key.includes("santalum")) {
    return "resins";
  }
  if (key.includes("tulsi") || key.includes("ocimum")) {
    return "leaves";
  }
  if (
    key.includes("turmeric") ||
    key.includes("curcuma") ||
    key.includes("vetiver") ||
    key.includes("manjistha") ||
    key.includes("root")
  ) {
    return "roots";
  }
  if (key.includes("amla") || key.includes("emblica") || key.includes("seed")) {
    return "fruits";
  }
  return "all";
}

/** Counts per chip, including the full list under `all`. */
export function botanicalCategoryCounts(
  botanicals: ReadonlyArray<Pick<IngredientsBotanicalRow, "name" | "latin">>,
): Record<BotanicalCategory, number> {
  const next: Record<BotanicalCategory, number> = {
    all: botanicals.length,
    roots: 0,
    flowers: 0,
    resins: 0,
    leaves: 0,
    fruits: 0,
  };
  for (const item of botanicals) {
    const mapped = botanicalCategoryFor(item.name, item.latin);
    if (mapped !== "all") {
      next[mapped] += 1;
    }
  }
  return next;
}

/** Visible rows for the selected chip (`all` shows every botanical). */
export function filterBotanicalsByCategory<T extends Pick<IngredientsBotanicalRow, "name" | "latin">>(
  botanicals: readonly T[],
  category: BotanicalCategory,
): T[] {
  if (category === "all") {
    return [...botanicals];
  }
  return botanicals.filter((item) => botanicalCategoryFor(item.name, item.latin) === category);
}

/**
 * Map a botanicals table row into the storefront card shape.
 * Missing optional fields become empty strings so the library never throws.
 */
export function mapBotanicalRow(item: Record<string, unknown>): IngredientsBotanicalRow {
  return {
    id: String(item.id ?? ""),
    origin: String(item.origin ?? ""),
    name: String(item.name ?? ""),
    latin: String(item.latin ?? ""),
    body: String(item.body ?? ""),
    icon: String(item.icon ?? ""),
  };
}

const SPECIMEN_FALLBACK_IMAGE =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuCcnwrUbXRT3xZlI5KkoErltGN2UDBF2kumFa-cBMa6DUzfXDJhG6S685q12usMjF2_7Bie4KTqjPV49kV2_3BxyQUegMX6tpB0nNqBvx16rb8uxtPUF-X7OPxP4JVrK7s-6UmQYGMbbgFgBTKNWWgZatEGH7-lhNoBGfIzI0PBC1q4SsETlXML9N_ggdKB2wwqhmmrLhAQrvpYuuPALaq7E3hmvWt5SCBINeBDh-9Q";

const SPECIMEN_FALLBACK_ALT =
  "Artisanal specimen flatlay of Kashmiri saffron, sandalwood shavings, vetiver root bundles, and fresh sacred basil on handmade cotton paper";

/**
 * Hero specimen image: editorial image when set, else the Stitch flatlay fallback.
 * Alt from the editorial is used only when both image URL and alt are present (matches the prior hero).
 */
export function resolveIngredientsSpecimen(imageUrl?: string | null, imageAlt = "") {
  const src = imageUrl || SPECIMEN_FALLBACK_IMAGE;
  const alt = imageUrl && imageAlt ? imageAlt : SPECIMEN_FALLBACK_ALT;
  return { src, alt, fromEditorial: Boolean(imageUrl) };
}
