// feature: journal
import assert from "node:assert/strict";
import { test } from "node:test";
import { journalPublishedAt } from "../../app/admin/desk.ts";
import { parseEditorialBody } from "../../lib/editorial.ts";
import { buildJournalIndex, parseJournalCategory } from "../../lib/journal.ts";
import { journalFormSchema } from "../../lib/validation.ts";

const essay = {
  slug: "evening-tea",
  category: "Ritual",
  title: "Evening tea",
  author: "",
  excerpt: "A short note on steeping.",
  body: "Leaves for a short steep after supper.",
  readMinutes: 4,
  imageUrl: "https://lh3.googleusercontent.com/tea.jpg",
  imageAlt: "Tin of tea",
  published: false,
};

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
    assert.equal(parsed.data.author, null);
  }
  assert.equal(journalFormSchema.safeParse({ ...essay, slug: "Evening Tea" }).success, false);
  assert.equal(journalFormSchema.safeParse({ ...essay, slug: "evening-tea" }).success, true);
  assert.equal(journalFormSchema.safeParse({ ...essay, body: "x".repeat(19) }).success, false);
  assert.equal(journalFormSchema.safeParse({ ...essay, body: "x".repeat(20) }).success, true);
  assert.equal(journalFormSchema.safeParse({ ...essay, readMinutes: 1 }).success, true);
  assert.equal(journalFormSchema.safeParse({ ...essay, readMinutes: 60 }).success, true);
  assert.equal(journalFormSchema.safeParse({ ...essay, readMinutes: 0 }).success, false);
  assert.equal(journalFormSchema.safeParse({ ...essay, readMinutes: 61 }).success, false);
  assert.equal(journalFormSchema.safeParse({ ...essay, author: "a" }).success, false);
  const withAuthor = journalFormSchema.safeParse({ ...essay, author: "Vaidya Rameshwar Shastri" });
  assert.equal(withAuthor.success, true);
  if (withAuthor.success) {
    assert.equal(withAuthor.data.author, "Vaidya Rameshwar Shastri");
  }
});

test("parseJournalCategory accepts string or string[] and never throws", () => {
  assert.equal(parseJournalCategory("Tea Rituals"), "Tea Rituals");
  assert.equal(parseJournalCategory(["Daily Dinacharya", "Tea Rituals"]), "Daily Dinacharya");
  assert.equal(parseJournalCategory("  Tea Rituals  "), "Tea Rituals");
  assert.equal(parseJournalCategory(undefined), undefined);
  assert.equal(parseJournalCategory(""), undefined);
  assert.equal(parseJournalCategory("all"), undefined);
  assert.equal(parseJournalCategory("   "), undefined);
  assert.equal(parseJournalCategory([]), undefined);
  assert.equal(parseJournalCategory({ weird: true }), undefined);
  assert.equal(parseJournalCategory(null), undefined);
  assert.equal(parseJournalCategory("x".repeat(81)), undefined);
});

test("buildJournalIndex derives categories, filters, and splits featured/rest", () => {
  const none = buildJournalIndex(posts, undefined);
  assert.deepEqual(none.categories, ["Daily Dinacharya", "Formulation Science", "Tea Rituals"]);
  assert.equal(none.selectedCategory, "all");
  assert.equal(none.filtered.length, 4);
  assert.equal(none.featured?.slug, "a");
  assert.deepEqual(
    none.rest.map((post) => post.slug),
    ["b", "c", "d"],
  );

  const known = buildJournalIndex(posts, "Daily Dinacharya");
  assert.equal(known.selectedCategory, "Daily Dinacharya");
  assert.equal(known.filtered.length, 2);
  assert.equal(known.featured?.slug, "a");
  assert.deepEqual(
    known.rest.map((post) => post.slug),
    ["c"],
  );

  const whitespace = buildJournalIndex(posts, "  Tea Rituals  ");
  assert.equal(whitespace.selectedCategory, "Tea Rituals");
  assert.equal(whitespace.featured?.slug, "b");
  assert.equal(whitespace.rest.length, 0);

  const arrayParam = buildJournalIndex(posts, ["Formulation Science", "Tea Rituals"]);
  assert.equal(arrayParam.selectedCategory, "Formulation Science");
  assert.equal(arrayParam.featured?.slug, "d");

  const unknown = buildJournalIndex(posts, "Unknown");
  assert.equal(unknown.selectedCategory, "Unknown");
  assert.equal(unknown.filtered.length, 0);
  assert.equal(unknown.featured, undefined);
  assert.equal(unknown.rest.length, 0);
});

test("B5: first publish sets published_at; re-save keeps it; unpublish clears it", () => {
  const first = journalPublishedAt({
    published: true,
    wasPublished: false,
    previousPublishedAt: null,
    nowIso: "2026-12-10T00:00:00.000Z",
  });
  assert.equal(first, "2026-12-10T00:00:00.000Z");

  const kept = journalPublishedAt({
    published: true,
    wasPublished: true,
    previousPublishedAt: "2026-12-06T21:44:45.000Z",
    nowIso: "2026-12-10T00:00:00.000Z",
  });
  assert.equal(kept, "2026-12-06T21:44:45.000Z");

  const cleared = journalPublishedAt({
    published: false,
    wasPublished: true,
    previousPublishedAt: "2026-12-06T21:44:45.000Z",
    nowIso: "2026-12-10T00:00:00.000Z",
  });
  assert.equal(cleared, null);
});

test("parseEditorialBody splits paragraphs and markdown headings for TOC", () => {
  const { blocks, headings } = parseEditorialBody(
    "Lead paragraph.\n\n## The Illusion of Efficiency\n\nBody of section one.\n\n### Nested note\n\nMore copy.",
  );

  assert.equal(blocks[0]?.type, "paragraph");
  assert.equal(blocks[1]?.type, "heading");
  assert.equal(headings.length, 2);
  assert.equal(headings[0]?.id, "the-illusion-of-efficiency");
  assert.equal(headings[1]?.text, "Nested note");
});

test("parseEditorialBody keeps plain essays without inventing headings", () => {
  const { blocks, headings } = parseEditorialBody(
    "Slowing down is not a longer to-do list.\n\nThe journal is where the workshop writes that down.",
  );
  assert.equal(headings.length, 0);
  assert.equal(blocks.length, 2);
  assert.ok(blocks.every((block) => block.type === "paragraph"));
});

test("parseEditorialBody slugifies non-latin headings to section, section-2", () => {
  const { headings } = parseEditorialBody("## सौंदर्य\n\nCopy.\n\n## शांति\n\nMore.");
  assert.equal(headings.length, 2);
  assert.equal(headings[0]?.id, "section");
  assert.equal(headings[1]?.id, "section-2");
});
