export type EditorialBlock =
  | { type: "heading"; level: 2 | 3; id: string; text: string }
  | { type: "paragraph"; text: string };

export interface EditorialHeading {
  id: string;
  text: string;
  index: number;
}

function slugifyHeading(text: string, used: Set<string>): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  let id = base || "section";
  let n = 2;
  while (used.has(id)) {
    id = `${base || "section"}-${n}`;
    n += 1;
  }
  used.add(id);
  return id;
}

/** Split plain essay text into paragraphs and optional markdown headings (`##` / `###`). */
export function parseEditorialBody(body: string): { blocks: EditorialBlock[]; headings: EditorialHeading[] } {
  const chunks = body.split(/\n\n+/).map((chunk) => chunk.trim()).filter(Boolean);
  const used = new Set<string>();
  const blocks: EditorialBlock[] = [];
  const headings: EditorialHeading[] = [];

  for (const chunk of chunks) {
    const headingMatch = /^(#{2,3})\s+(.+)$/.exec(chunk);
    if (headingMatch) {
      const level = headingMatch[1].length === 2 ? 2 : 3;
      const text = headingMatch[2].trim();
      const id = slugifyHeading(text, used);
      blocks.push({ type: "heading", level, id, text });
      headings.push({ id, text, index: headings.length + 1 });
      continue;
    }
    blocks.push({ type: "paragraph", text: chunk });
  }

  return { blocks, headings };
}
