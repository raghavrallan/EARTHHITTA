/**
 * Pure helpers for the /story Stitch Our Story layout.
 * Section copy stays in components/storefront/story-screen.tsx;
 * this module owns routing slug, hero fallbacks, and layout counts the feature test asserts.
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
