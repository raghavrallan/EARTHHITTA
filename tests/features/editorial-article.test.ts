// feature: editorial-article
import assert from "node:assert/strict";
import test from "node:test";
import { parseEditorialBody } from "../../lib/editorial.ts";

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
