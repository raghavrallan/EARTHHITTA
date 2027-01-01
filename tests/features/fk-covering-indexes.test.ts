// feature: fk-covering-indexes
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const MIGRATION = "supabase/migrations/20270101120000_fk_covering_indexes.sql";

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

function stripSqlComments(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--[^\n]*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

test("fk covering indexes migration only creates three IF NOT EXISTS indexes", () => {
  const sql = readRepo(MIGRATION);
  const body = stripSqlComments(sql);

  assert.match(
    sql,
    /create index if not exists customer_notes_author_id_idx\s+on public\.customer_notes\s*\(\s*author_id\s*\)/i,
  );
  assert.match(
    sql,
    /create index if not exists order_refund_notes_created_by_idx\s+on public\.order_refund_notes\s*\(\s*created_by\s*\)/i,
  );
  assert.match(
    sql,
    /create index if not exists wishlist_items_product_id_idx\s+on public\.wishlist_items\s*\(\s*product_id\s*\)/i,
  );

  const createIndexMatches = body.match(/create\s+index\s+if\s+not\s+exists/gi) ?? [];
  assert.equal(createIndexMatches.length, 3, "migration must contain exactly three create index if not exists statements");

  assert.equal(
    /create\s+(unique\s+)?index(\s+concurrently)?(?!\s+if\s+not\s+exists)/i.test(body),
    false,
    "every create index / create unique index must use if not exists",
  );
  assert.equal(/\bdrop\s+index\b/i.test(body), false, "migration must not drop indexes");
  assert.equal(/\bcreate\s+policy\b/i.test(body), false, "migration must not create policies");
  assert.equal(/\balter\s+policy\b/i.test(body), false, "migration must not alter policies");
  assert.equal(/\bdrop\s+policy\b/i.test(body), false, "migration must not drop policies");
  assert.equal(/\bcreate\s+(or\s+replace\s+)?function\b/i.test(body), false, "migration must not create functions");
  assert.equal(/\balter\s+function\b/i.test(body), false, "migration must not alter functions");
  assert.equal(/\bdrop\s+function\b/i.test(body), false, "migration must not drop functions");
  assert.equal(/\bgrant\b/i.test(body), false, "migration must not grant privileges");
  assert.equal(/\brevoke\b/i.test(body), false, "migration must not revoke privileges");
  assert.equal(/\benable\s+row\s+level\s+security\b/i.test(body), false, "migration must not touch RLS");
  assert.equal(/\binsert\s+into\b/i.test(body), false, "migration must not INSERT");
  assert.equal(/\bupdate\s+\S+\s+set\b/i.test(body), false, "migration must not UPDATE");
  assert.equal(/\bdelete\s+from\b/i.test(body), false, "migration must not DELETE");
  assert.equal(/\btruncate\b/i.test(body), false, "migration must not truncate");
  assert.equal(/\bcreate\s+table\b/i.test(body), false, "migration must not create tables");
  assert.equal(/\balter\s+table\b/i.test(body), false, "migration must not alter tables");
});
