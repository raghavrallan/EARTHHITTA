/**
 * Pure helpers for the /story Stitch Our Story layout.
 * Static Stitch arrays (hero stats, Law of 40, terroir, notebooks) live in this module,
 * along with the routing slug, hero fallbacks, and layout counts the feature test asserts.
 */

export const STORY_EDITORIAL_SLUG = "story" as const;

/** Six Stitch Our Story sections, in page order. */
export const STORY_SECTIONS = [
  "hero-stats",
  "kitchen",
  "law-of-40",
  "terroir",
  "notebooks",
  "cta",
] as const;

export type StorySectionId = (typeof STORY_SECTIONS)[number];

/** Expected card/stat counts for the static Stitch bands. */
export const STORY_LAYOUT_COUNTS = {
  heroStats: 4,
  lawCards: 3,
  terroir: 4,
  notebooks: 3,
} as const;

export interface StoryEditorialFields {
  kicker: string;
  title: string;
  subtitle?: string | null;
  body: string;
  image_url?: string | null;
  image_alt?: string | null;
}

const DEFAULT_HERO_IMAGE =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuBCpK1SVSUGBZYa8nqHRBxmittuE8mgwNr94FbVzwM85xqpQeqUzXKYcIRNF-Z9QCOG035_YZ3rPGfY99D1d61nZXBfyOZQ-b7Y4ENjogBCnoMpiWa_cNm708kKsvMeXFUDkvZ3HnjYm0sYifM61meX9L8hh4Do58PaMzVvnBacNPzSK-DtpACVHYCv5_B96Xi7BuvFPKaxgPZoIyFO_leR3p-XE5GwMqcBbypprkLm";

const DEFAULT_HERO_ALT =
  "Sun-dappled ancestral courtyard sanctuary with copper vessels, clay amphorae, and sun-dried botanicals";

const DEFAULT_HERO_LEDE =
  "We do not believe in industrial haste. We believe that when you touch a botanical with sacred patience, it surrenders its true living essence.";

const DEFAULT_KICKER = "Ancestral Provenance & Living Philosophy";

export const STORY_HERO_STATS = [
  { value: "3", label: "Generations of Vaidyas" },
  { value: "40", label: "Vessels Per Brew Cap" },
  { value: "0%", label: "Commercial Additives" },
  { value: "100%", label: "Single-Origin Terroir" },
] as const;

export const STORY_LAW_CARDS = [
  {
    icon: "science",
    title: "Botanical Integrity",
    contrast: "Raw Extractions vs. Silicones",
    body: "Industrial formulas lean on synthetic fillers and dimethicone for faux silkiness. We exclusively cold-press single-origin Kashmiri sweet almond and sesame oils.",
    stampIcon: "check_circle",
    stamp: "Our Brew: Cold Hand-Pressed",
  },
  {
    icon: "local_fire_department",
    title: "Temporal Respect",
    contrast: "28-Day Snehapaka vs. 30-Min High-Heat",
    body: "Factory reactors flash-cook compounds in 30 minutes. Our copper cauldrons simmer on low embers for 28 continuous days to draw lipophilic phyto-nutrients intact.",
    stampIcon: "check_circle",
    stamp: "Embers: 28 Days Slow Simmer",
  },
  {
    icon: "hourglass_top",
    title: "Vessel Preservation",
    contrast: "Violet Biophotonics vs. Stock Plastic",
    body: "We package strictly in Swiss biophotonic Miron violet glass that filters destructive light frequencies, naturally energizing botanical life for 18 months without preservatives.",
    stampIcon: "check_circle",
    stamp: "Glass: Hand-Sealed Violet",
  },
] as const;

export const STORY_TERROIR = [
  {
    meta: "Altitude: 1,600m",
    place: "Pampore, Kashmir",
    name: "Mongra Grade-A Saffron",
    body: "Harvested during the fleeting October dawn frosts by third-generation saffron growers before direct sunlight dissipates its crocin potency.",
    image:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuBgPUAiRh9rh-7ZfloaNDNx2Wfs9nSOdAhPHFAw3fziE7L7u3bh8uc3r93yJQBSW9h-lxsN32qFBNHIplMkk0FgasYBB4t3SjkpN_Ql27RIZLtZJ1p7-inwkWjU78rOGfxtmRoVLgS9pb2AemhpTMF6mdg5teaHGxhIr5Vmj7XEeWgFDfYfoyGrziaY4c5dao0OFoMY2D9KjgaznCzeGpE3A4AeIPBQ7W2UkgBgLXDd",
    imageAlt:
      "Pampore Kashmir purple saffron crocus fields under pristine Himalayan morning frost with soft sunlight breaking over mountain ridges",
  },
  {
    meta: "Rainfall: 1,400mm",
    place: "Marayoor, Western Ghats",
    name: "Sacred White Chandan",
    body: "Naturally fallen heartwood gathered from government-certified ethical forest conservancies, providing unrivaled cooling attributes.",
    image:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuDT1QhTpLul4PqpFOB203D46u85EY4f3wjA0BIPwZ0FyxqbloFKWeQaaPb_bMra4ABH9GWB1-mQIhhBXS9HyaSEMhYjUA8NTI4PLezT-8jTAEYe4kxUkKDPAu3aBQ-jQ7LJzP_u9d1R8s56sQTpC_z5GzexIowUqWXhW5eU_ks-J5SDQhzD0iZ3J8s-N5Ypd4XrHW5Lp3U3YKp13sS2_ddjQk9NBycp5znSWmzCXpGt",
    imageAlt:
      "Marayoor Western Ghats ancient sandalwood grove surrounded by mist-laden tropical canopies and fertile red clay soil",
  },
  {
    meta: "Women Collective",
    place: "Uttarakhand Foothills",
    name: "Wild Rama & Krishna Tulsi",
    body: "Hand-gathered by self-governed Himalayan women's collectives, providing extraordinary cellular adaptogenic protection.",
    image:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuAqhzAKfN8kN0iQrDnjsQ4PtIKn3p0vIqv9dbFywvqmTOVvQZw8-FHQi61SoHX9P_2M-b_ZkEdAY9-H5F77k0adHvmYzW1gdFxmArdjn2a93Y1PaCCgflYEg5TMJSxf4SEW-7URsL2fAJXmcY046kclyFpZ6TMEBIWXltP8qpGJn86G-6SlPac_Cn6uwCE4yyOawIPQRT6nodiotEM9xl6ukARzudlG2ZI-nz3JRlAM",
    imageAlt:
      "Uttarakhand mountain foothills lush green Rama and Krishna holy basil plants tended by Himalayan women in traditional attire",
  },
  {
    meta: "Desert Microclimate",
    place: "Pushkar, Rajasthan",
    name: "Steam-Distilled Gulab Petals",
    body: "Traditional deg-bhapka hydro-distillation of dawn-plucked Noorjahan damask roses, capturing pure aromatic cellular water.",
    image:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuBkVyZMZTfCBKHljaho8lP_qUI5iPRwxL1oryTy2XtuCRD9W6c4_YCHycjqce0lCLMYkEgulkYaH8ZVK11eS4yWnjRYMUNVj5Gr6x0Atk-HgzhTQjHdoMWrq8cUXFM7jShlQ9u0t1tE3-BrZnDKS8Rnl48lBIg_XW9ck018BSyvRXjxhE86gkuM_kr2ka8113qDZTuY68sed03aoafu_FIGsUxkc7VGpJ9VP2CtA92R",
    imageAlt:
      "Pushkar desert oasis blooming damask rose gardens with heavy dew droplets at dawn illuminated by soft warm ambient light",
  },
] as const;

export const STORY_NOTEBOOKS = [
  {
    volume: "Vol. II • Entry 14",
    date: "Dec 21, Solstice",
    title: "The Winter Solstice Brew of Kumkumadi",
    quote:
      "On the longest night, the temperature drops just enough in the courtyard for the goat’s milk and saffron decoction to achieve crystalline union without separating. Patience is our sole preservative.",
    stamp: "Archive Documented",
  },
  {
    volume: "Vol. III • Entry 29",
    date: "Vaidya Rationale",
    title: "Why Copper Cauldrons Calm Pitta Energy",
    quote:
      "Copper is an oligodynamic conductor. Simmering herbs in hammered copper alters the ionic charge of fatty lipids, allowing deeper penetration into the subdermal majja dhatu layer.",
    stamp: "Bio-Energetic Study",
  },
  {
    volume: "Vol. IV • Entry 42",
    date: "100-Times Washed",
    title: "The Sacred Geometry of Cold-Infused Ghee",
    quote:
      "Washed in copper plates with clean well water one hundred times. The texture transforms from heavy dairy fat to an ethereal, weightless cloud that melts instantly upon epidermal contact.",
    stamp: "Shata Dhauta Ghrita",
  },
] as const;

/**
 * Resolve hero media and lede from the `story` editorial row.
 * Blank image / alt / subtitle fall back to Stitch defaults; kicker blanks to the Stitch eyebrow.
 */
export function resolveStoryHero(page: StoryEditorialFields) {
  return {
    image: page.image_url?.trim() ? page.image_url : DEFAULT_HERO_IMAGE,
    alt: page.image_alt?.trim() || DEFAULT_HERO_ALT,
    lede: page.subtitle?.trim() || DEFAULT_HERO_LEDE,
    kicker: page.kicker?.trim() || DEFAULT_KICKER,
  };
}

/** Split editorial body into paragraphs the kitchen section renders. */
export function splitStoryBody(body: string): string[] {
  return body.split(/\n\n+/).filter((paragraph) => paragraph.trim().length > 0);
}
