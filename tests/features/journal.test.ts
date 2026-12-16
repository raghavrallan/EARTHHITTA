// feature: journal
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildJournalIndex,
  journalCategoryFromSearchParams,
  splitJournalFeaturedRest,
} from "../../lib/journal.ts";
import { journalFormSchema } from "../../lib/validation.ts";

const essay = {
  slug: "evening-tea",
  category: "Ritual",
  title: "Evening tea",
  excerpt: "A short note on steeping.",
  body: "Leaves for a short steep after supper.",
  readMinutes: 4,
  imageUrl: "https://lh3.googleusercontent.com/tea.jpg",
  imageAlt: "Tin of tea",
  published: false,
};

const known = ["Daily Dinacharya", "Tea Rituals", "Formulation Science"] as const;

const posts = [
  { slug: "a", category: "Daily Dinacharya", title: "A" },
  { slug: "b", category: "Tea Rituals", title: "B" },
  { slug: "c", category: "Daily Dinacharya", title: "C" },
  { slug: "d", category: "Formulation Science", title: "D" },
];

test("an essay needs a lowercase slug, a body of at least 20 characters, and a read time from 1 to 60 minutes", () => {
  const parsed = journalFormSchema.safeParse(essay);
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.published, false);
    assert.equal(parsed.data.readMinutes, 4);
  }
  assert.equal(journalFormSchema.safeParse({ ...essay, slug: "Evening Tea" }).success, false);
  assert.equal(journalFormSchema.safeParse({ ...essay, slug: "evening-tea" }).success, true);
  assert.equal(journalFormSchema.safeParse({ ...essay, body: "x".repeat(19) }).success, false);
  assert.equal(journalFormSchema.safeParse({ ...essay, body: "x".repeat(20) }).success, true);
  assert.equal(journalFormSchema.safeParse({ ...essay, readMinutes: 1 }).success, true);
  assert.equal(journalFormSchema.safeParse({ ...essay, readMinutes: 60 }).success, true);
  assert.equal(journalFormSchema.safeParse({ ...essay, readMinutes: 0 }).success, false);
  assert.equal(journalFormSchema.safeParse({ ...essay, readMinutes: 61 }).success, false);
});

test("journalCategoryFromSearchParams: no param, known, unknown, whitespace, string[]", () => {
  assert.equal(journalCategoryFromSearchParams(undefined, known), "all");
  assert.equal(journalCategoryFromSearchParams("Tea Rituals", known), "Tea Rituals");
  assert.equal(journalCategoryFromSearchParams("Unknown", known), "all");
  assert.equal(journalCategoryFromSearchParams("  Tea Rituals  ", known), "Tea Rituals");
  assert.equal(
    journalCategoryFromSearchParams(["Daily Dinacharya", "Tea Rituals"], known),
    "Daily Dinacharya",
  );
});

test("splitJournalFeaturedRest: first is featured, rest excludes it, empty and single", () => {
  const many = splitJournalFeaturedRest(posts);
  assert.equal(many.featured?.slug, "a");
  assert.deepEqual(
    many.rest.map((post) => post.slug),
    ["b", "c", "d"],
  );

  const empty = splitJournalFeaturedRest([]);
  assert.equal(empty.featured, undefined);
  assert.deepEqual(empty.rest, []);

  const single = splitJournalFeaturedRest([posts[0]]);
  assert.equal(single.featured?.slug, "a");
  assert.deepEqual(single.rest, []);
});

test("buildJournalIndex wires category filter with featured/rest split", () => {
  const none = buildJournalIndex(posts, undefined);
  assert.equal(none.selectedCategory, "all");
  assert.equal(none.featured?.slug, "a");
  assert.equal(none.rest.length, 3);

  const knownCategory = buildJournalIndex(posts, "Daily Dinacharya");
  assert.equal(knownCategory.selectedCategory, "Daily Dinacharya");
  assert.equal(knownCategory.featured?.slug, "a");
  assert.deepEqual(
    knownCategory.rest.map((post) => post.slug),
    ["c"],
  );

  const unknown = buildJournalIndex(posts, "Unknown");
  assert.equal(unknown.selectedCategory, "all");
  assert.equal(unknown.filtered.length, 4);
});
