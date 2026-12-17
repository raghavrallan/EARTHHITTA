// feature: journal
import assert from "node:assert/strict";
import { test } from "node:test";
import { journalPublishedAt } from "../../app/admin/desk.ts";
import { parseEditorialBody } from "../../lib/editorial.ts";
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
