// feature: ingredients
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { INGREDIENTS_ALCHEMY_STANDARDS } from "../../components/storefront/ingredients-alchemy.tsx";
import { INGREDIENTS_RITUS } from "../../components/storefront/ingredients-ritus.tsx";
import {
  BOTANICAL_CATEGORIES,
  INGREDIENTS_ALCHEMY_STANDARDS_COUNT,
  INGREDIENTS_EDITORIAL_SLUG,
  INGREDIENTS_HERO_STATS,
  INGREDIENTS_RITUS_COUNT,
  botanicalCategoryCounts,
  botanicalCategoryFor,
  filterBotanicalsByCategory,
  mapBotanicalRow,
  resolveIngredientsSpecimen,
  splitIngredientsBody,
} from "../../lib/ingredients.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

const seeded = [
  { id: "1", origin: "Kashmir", name: "Saffron", latin: "Crocus sativus", body: "Stigmas.", icon: "spa" },
  { id: "2", origin: "Kerala", name: "Sandalwood", latin: "Santalum album", body: "Heartwood.", icon: "spa" },
  { id: "3", origin: "Uttarakhand", name: "Tulsi", latin: "Ocimum tenuiflorum", body: "Leaves.", icon: "spa" },
  { id: "4", origin: "Kerala", name: "Turmeric", latin: "Curcuma longa", body: "Rhizome.", icon: "spa" },
  {
    id: "5",
    origin: "Western Ghats",
    name: "Amla",
    latin: "Phyllanthus emblica",
    body: "Gooseberry.",
    icon: "spa",
  },
  { id: "6", origin: "Unknown", name: "Mystery Herb", latin: "Herba obscura", body: "Unmapped.", icon: "spa" },
] as const;

test("ingredients page loads the ingredients editorial and maps botanical rows", () => {
  const page = readRepo("app/ingredients/page.tsx");
  assert.equal(INGREDIENTS_EDITORIAL_SLUG, "ingredients");
  assert.match(page, /INGREDIENTS_EDITORIAL_SLUG/);
  assert.match(page, /getEditorial\(/);
  assert.match(page, /from\(["']botanicals["']\)/);
  assert.match(page, /mapBotanicalRow/);
  assert.match(page, /IngredientsHero/);
  assert.match(page, /IngredientsLibrary/);
  assert.match(page, /IngredientsRitus/);
  assert.match(page, /IngredientsAlchemy/);
  assert.match(page, /IngredientsCta/);
});

test("botanicalCategoryFor maps seeded names including Amla into Stitch chips", () => {
  assert.equal(botanicalCategoryFor("Saffron", "Crocus sativus"), "flowers");
  assert.equal(botanicalCategoryFor("Damask Rose", "Rosa damascena"), "flowers");
  assert.equal(botanicalCategoryFor("Sandalwood", "Santalum album"), "resins");
  assert.equal(botanicalCategoryFor("Tulsi", "Ocimum sanctum"), "leaves");
  assert.equal(botanicalCategoryFor("Turmeric", "Curcuma longa"), "roots");
  assert.equal(botanicalCategoryFor("Vetiver", "Chrysopogon zizanioides"), "roots");
  assert.equal(botanicalCategoryFor("Amla", "Phyllanthus emblica"), "fruits");
  assert.equal(botanicalCategoryFor("Mystery Herb", "Herba obscura"), "all");
});

test("filter chips count and filter without dropping unmapped rows from All", () => {
  assert.equal(BOTANICAL_CATEGORIES[0]?.id, "all");
  assert.equal(BOTANICAL_CATEGORIES.length, 6);
  const counts = botanicalCategoryCounts(seeded);
  assert.equal(counts.all, 6);
  assert.equal(counts.flowers, 1);
  assert.equal(counts.resins, 1);
  assert.equal(counts.leaves, 1);
  assert.equal(counts.roots, 1);
  assert.equal(counts.fruits, 1);
  assert.deepEqual(
    filterBotanicalsByCategory(seeded, "all").map((row) => row.name),
    seeded.map((row) => row.name),
  );
  assert.deepEqual(
    filterBotanicalsByCategory(seeded, "fruits").map((row) => row.name),
    ["Amla"],
  );
  assert.deepEqual(
    filterBotanicalsByCategory(seeded, "flowers").map((row) => row.name),
    ["Saffron"],
  );
  assert.equal(filterBotanicalsByCategory(seeded, "leaves").length, 1);
});

test("mapBotanicalRow stringifies botanical fields for the library cards", () => {
  assert.deepEqual(
    mapBotanicalRow({
      id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      origin: "Western Ghats",
      name: "Amla",
      latin: "Phyllanthus emblica",
      body: "Vitamin C tannins.",
      icon: "eco",
    }),
    {
      id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      origin: "Western Ghats",
      name: "Amla",
      latin: "Phyllanthus emblica",
      body: "Vitamin C tannins.",
      icon: "eco",
    },
  );
  assert.deepEqual(mapBotanicalRow({}), {
    id: "",
    origin: "",
    name: "",
    latin: "",
    body: "",
    icon: "",
  });
});

test("hero stats Ritus and alchemy band lengths match the Stitch layout contract", () => {
  assert.equal(INGREDIENTS_HERO_STATS.length, 4);
  assert.equal(INGREDIENTS_HERO_STATS[1]?.value, "6 Ritus");
  assert.equal(INGREDIENTS_RITUS.length, INGREDIENTS_RITUS_COUNT);
  assert.equal(INGREDIENTS_RITUS_COUNT, 6);
  assert.equal(INGREDIENTS_ALCHEMY_STANDARDS.length, INGREDIENTS_ALCHEMY_STANDARDS_COUNT);
  assert.equal(INGREDIENTS_ALCHEMY_STANDARDS_COUNT, 4);
  assert.ok(INGREDIENTS_RITUS.some((ritu) => /Amla/i.test(ritu.title)));
});

test("resolveIngredientsSpecimen keeps editorial alt only when both image and alt are set", () => {
  const withBoth = resolveIngredientsSpecimen("https://lh3.googleusercontent.com/specimen.jpg", "Saffron flatlay");
  assert.equal(withBoth.src, "https://lh3.googleusercontent.com/specimen.jpg");
  assert.equal(withBoth.alt, "Saffron flatlay");
  assert.equal(withBoth.fromEditorial, true);

  const imageOnly = resolveIngredientsSpecimen("https://lh3.googleusercontent.com/specimen.jpg", "");
  assert.equal(imageOnly.src, "https://lh3.googleusercontent.com/specimen.jpg");
  assert.match(imageOnly.alt, /specimen flatlay/i);

  const fallback = resolveIngredientsSpecimen(null, "ignored");
  assert.match(fallback.src, /^https:\/\/lh3\.googleusercontent\.com\//);
  assert.match(fallback.alt, /specimen flatlay/i);
  assert.equal(fallback.fromEditorial, false);
});

test("splitIngredientsBody keeps non-empty paragraphs only", () => {
  assert.deepEqual(splitIngredientsBody("Alpha.\n\nBeta."), ["Alpha.", "Beta."]);
  assert.deepEqual(splitIngredientsBody(""), []);
});

test("closing CTA links to shop formulations and FAQ ask-us", () => {
  const cta = readRepo("components/storefront/ingredients-cta.tsx");
  assert.match(cta, /href=["']\/shop["']/);
  assert.match(cta, /href=["']\/pages\/faq["']/);
  assert.match(cta, /Ask us/);
});
