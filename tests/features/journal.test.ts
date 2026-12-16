// feature: journal
import assert from "node:assert/strict";
import { test } from "node:test";
import { journalCategoryFromSearchParams } from "../../lib/journal.ts";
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

test("journal category searchParams accept string or string[] and never throw", () => {
  assert.equal(journalCategoryFromSearchParams("Tea Rituals", known), "Tea Rituals");
  assert.equal(journalCategoryFromSearchParams(["Daily Dinacharya", "Tea Rituals"], known), "Daily Dinacharya");
  assert.equal(journalCategoryFromSearchParams("  Tea Rituals  ", known), "Tea Rituals");
  assert.equal(journalCategoryFromSearchParams(undefined, known), "all");
  assert.equal(journalCategoryFromSearchParams("", known), "all");
  assert.equal(journalCategoryFromSearchParams("all", known), "all");
  assert.equal(journalCategoryFromSearchParams("Unknown", known), "all");
  assert.equal(journalCategoryFromSearchParams([], known), "all");
  assert.equal(journalCategoryFromSearchParams({ weird: true }, known), "all");
  assert.equal(journalCategoryFromSearchParams(null, known), "all");
});
