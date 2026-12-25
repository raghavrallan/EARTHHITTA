// feature: story
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  STORY_HERO_STATS,
  STORY_LAW_CARDS,
  STORY_NOTEBOOKS,
  STORY_TERROIR,
} from "../../components/storefront/story-screen.tsx";
import {
  STORY_EDITORIAL_SLUG,
  STORY_LAYOUT_COUNTS,
  STORY_SECTIONS,
  resolveStoryHero,
  splitStoryBody,
} from "../../lib/story.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

test("STORY_SECTIONS lists the six Stitch Our Story bands in order", () => {
  assert.deepEqual([...STORY_SECTIONS], [
    "hero-stats",
    "kitchen",
    "law-of-40",
    "terroir",
    "notebooks",
    "cta",
  ]);
  assert.equal(STORY_SECTIONS.length, 6);
});

test("exported Stitch arrays match STORY_LAYOUT_COUNTS", () => {
  assert.equal(STORY_HERO_STATS.length, STORY_LAYOUT_COUNTS.heroStats);
  assert.equal(STORY_LAW_CARDS.length, STORY_LAYOUT_COUNTS.lawCards);
  assert.equal(STORY_TERROIR.length, STORY_LAYOUT_COUNTS.terroir);
  assert.equal(STORY_NOTEBOOKS.length, STORY_LAYOUT_COUNTS.notebooks);
  assert.equal(STORY_HERO_STATS[1]?.value, "40");
  assert.ok(STORY_LAW_CARDS.some((card) => /40|Vessel/i.test(card.title) || /Vessel/i.test(card.stamp)));
  assert.equal(STORY_TERROIR.length, 4);
  assert.ok(STORY_NOTEBOOKS.every((note) => note.quote.length > 20));
});

test("resolveStoryHero prefers editorial image alt subtitle and kicker", () => {
  const resolved = resolveStoryHero({
    kicker: "  Provenance  ",
    title: "Our story",
    subtitle: "  Slow botanical patience.  ",
    body: "Kitchen note.",
    image_url: "https://lh3.googleusercontent.com/story-hero.jpg",
    image_alt: "  Courtyard copper  ",
  });
  assert.equal(resolved.kicker, "Provenance");
  assert.equal(resolved.lede, "Slow botanical patience.");
  assert.equal(resolved.image, "https://lh3.googleusercontent.com/story-hero.jpg");
  assert.equal(resolved.alt, "Courtyard copper");
});

test("resolveStoryHero falls back when editorial media fields are blank", () => {
  const resolved = resolveStoryHero({
    kicker: "   ",
    title: "Our story",
    subtitle: null,
    body: "",
    image_url: "  ",
    image_alt: null,
  });
  assert.equal(resolved.kicker, "Ancestral Provenance & Living Philosophy");
  assert.match(resolved.lede, /sacred patience/i);
  assert.match(resolved.image, /^https:\/\/lh3\.googleusercontent\.com\//);
  assert.match(resolved.alt, /courtyard sanctuary/i);
});

test("splitStoryBody keeps non-empty paragraphs only", () => {
  assert.deepEqual(splitStoryBody("One.\n\nTwo.\n\n\n  \n\nThree."), ["One.", "Two.", "Three."]);
  assert.deepEqual(splitStoryBody(""), []);
  assert.deepEqual(splitStoryBody("   \n\n  "), []);
});

test("story page loads the story editorial slug and renders StoryScreen", () => {
  const page = readRepo("app/story/page.tsx");
  assert.match(page, /STORY_EDITORIAL_SLUG/);
  assert.match(page, /getEditorial\(/);
  assert.match(page, /StoryScreen/);
  assert.equal(STORY_EDITORIAL_SLUG, "story");
});

test("story screen wires hero fallbacks and all six section markers", () => {
  const screen = readRepo("components/storefront/story-screen.tsx");
  assert.match(screen, /resolveStoryHero/);
  assert.match(screen, /STORY_HERO_STATS/);
  assert.match(screen, /STORY_LAW_CARDS/);
  assert.match(screen, /STORY_TERROIR/);
  assert.match(screen, /STORY_NOTEBOOKS/);
  assert.match(screen, /href=["']\/shop["']/);
  assert.match(screen, /href=["']\/journal["']/);
  assert.match(screen, /Law of 40 Vessels/);
  assert.match(screen, /Anita Bhalla/);
});
