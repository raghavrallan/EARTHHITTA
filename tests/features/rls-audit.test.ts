// feature: rls-audit
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  CATALOG_AUDIT_EXPECTATIONS,
  HARDENED_TRIGGER_HELPERS,
  PHASE3_TABLES,
  PHASE3_TABLE_AUDIT,
  RLS_HARDENING_MIGRATION,
  SECURITY_DEFINER_AUDIT,
  isPhase3Table,
  phase3TableAudit,
  securityDefinerAudit,
  securityDefinerNames,
  type Phase3TableAudit,
  type SecurityDefinerAudit,
  type TableAccess,
} from "../../lib/rls-audit.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const migrationsDir = join(repoRoot, "supabase/migrations");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

function allMigrationSql(): string {
  return readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => readFileSync(join(migrationsDir, name), "utf8"))
    .join("\n\n");
}

const TABLE_ACCESS_VALUES = new Set<TableAccess>([
  "deny",
  "own",
  "admin",
  "service",
  "rpc-only",
]);

const EXECUTE_VALUES = new Set<SecurityDefinerAudit["execute"]>([
  "authenticated",
  "service_role",
  "anon+authenticated",
  "internal",
]);

const ROLE_KEYS = ["anon", "customer", "otherUser", "admin"] as const;
const OP_KEYS = ["select", "insert", "update", "delete"] as const;

function assertAccessShape(
  access: Phase3TableAudit["anon"],
  label: string,
) {
  for (const op of OP_KEYS) {
    assert.ok(
      TABLE_ACCESS_VALUES.has(access[op]),
      `${label}.${op} must be a TableAccess value, saw '${access[op]}'.`,
    );
  }
}

// --- Pure inventory ------------------------------------------------------------

test("PHASE3_TABLES lists the eleven Phase 3 domain tables without duplicates", () => {
  assert.deepEqual([...PHASE3_TABLES], [
    "order_refund_notes",
    "email_outbox",
    "customer_addresses",
    "wishlist_items",
    "return_requests",
    "inquiries",
    "inquiry_attempts",
    "stock_ledger",
    "discount_codes",
    "discount_redemptions",
    "customer_notes",
  ]);
  assert.equal(new Set(PHASE3_TABLES).size, PHASE3_TABLES.length);
});

test("PHASE3_TABLE_AUDIT covers every Phase 3 table exactly once with a full access matrix", () => {
  assert.equal(PHASE3_TABLE_AUDIT.length, PHASE3_TABLES.length);
  const tables = PHASE3_TABLE_AUDIT.map((row) => row.table);
  assert.deepEqual(tables, [...PHASE3_TABLES]);
  assert.equal(new Set(tables).size, tables.length);

  for (const row of PHASE3_TABLE_AUDIT) {
    assert.ok(row.migration.endsWith(".sql"), `${row.table} migration must be a .sql file.`);
    assert.ok(row.notes.length > 0, `${row.table} must include notes.`);
    for (const role of ROLE_KEYS) {
      assertAccessShape(row[role], `${row.table}.${role}`);
    }
  }
});

test("Phase 3 access matrix encodes deny-by-default for anon and cross-tenant on private tables", () => {
  const denyAll = {
    select: "deny",
    insert: "deny",
    update: "deny",
    delete: "deny",
  } as const;

  for (const row of PHASE3_TABLE_AUDIT) {
    assert.deepEqual(row.otherUser, denyAll, `${row.table} otherUser must deny all.`);

    if (row.table === "inquiries") {
      assert.equal(row.anon.select, "deny");
      assert.equal(row.anon.insert, "rpc-only");
      assert.equal(row.anon.update, "deny");
      assert.equal(row.anon.delete, "deny");
      continue;
    }

    assert.deepEqual(row.anon, denyAll, `${row.table} anon must deny all.`);
  }

  const addresses = phase3TableAudit("customer_addresses");
  assert.ok(addresses);
  assert.equal(addresses.customer.select, "own");
  assert.equal(addresses.customer.insert, "own");
  assert.equal(addresses.customer.update, "own");
  assert.equal(addresses.customer.delete, "own");
  assert.deepEqual(addresses.admin, denyAll);

  const wishlist = phase3TableAudit("wishlist_items");
  assert.ok(wishlist);
  assert.equal(wishlist.customer.select, "own");
  assert.equal(wishlist.customer.insert, "own");
  assert.equal(wishlist.customer.update, "deny");
  assert.equal(wishlist.customer.delete, "own");

  const returns = phase3TableAudit("return_requests");
  assert.ok(returns);
  assert.equal(returns.customer.select, "own");
  assert.equal(returns.customer.insert, "own");
  assert.equal(returns.customer.update, "deny");
  assert.equal(returns.customer.delete, "deny");
  assert.equal(returns.admin.select, "admin");
});

test("SECURITY_DEFINER_AUDIT inventories unique functions with pinned search_path and PUBLIC execute revoked", () => {
  assert.ok(SECURITY_DEFINER_AUDIT.length >= 30, "Expected a full SECURITY DEFINER inventory.");
  const names = SECURITY_DEFINER_AUDIT.map((row) => row.name);
  assert.equal(new Set(names).size, names.length, "SECURITY_DEFINER_AUDIT must not duplicate names.");

  for (const row of SECURITY_DEFINER_AUDIT) {
    assert.ok(row.signature.includes(row.name), `${row.name} signature must include the name.`);
    assert.ok(row.searchPath.length > 0, `${row.name} must declare searchPath.`);
    assert.equal(row.publicExecuteRevoked, true, `${row.name} must revoke PUBLIC execute.`);
    assert.ok(EXECUTE_VALUES.has(row.execute), `${row.name} execute posture invalid: ${row.execute}`);
    assert.ok(row.migration.endsWith(".sql"), `${row.name} migration must be a .sql file.`);
    assert.ok(row.notes.length > 0, `${row.name} must include notes.`);
  }

  const sorted = [...names].sort();
  assert.deepEqual(securityDefinerNames(), sorted);
});

test("CATALOG_AUDIT_EXPECTATIONS and hardening exports stay locked for the stacked test:db PR", () => {
  assert.deepEqual(CATALOG_AUDIT_EXPECTATIONS, {
    everyPublicTableHasRls: true,
    everySecurityDefinerHasPinnedSearchPath: true,
    everySecurityDefinerPublicExecuteRevoked: true,
    zeroUnintendedOverloads: true,
  });
  assert.equal(
    RLS_HARDENING_MIGRATION,
    "20261225020000_rls_security_definer_hardening.sql",
  );
  assert.deepEqual([...HARDENED_TRIGGER_HELPERS], ["set_return_requests_updated_at()"]);
});

test("isPhase3Table, phase3TableAudit, and securityDefinerAudit look up known and unknown ids", () => {
  assert.equal(isPhase3Table("email_outbox"), true);
  assert.equal(isPhase3Table("orders"), false);
  assert.equal(isPhase3Table(""), false);

  const outbox = phase3TableAudit("email_outbox");
  assert.ok(outbox);
  assert.equal(outbox.admin.select, "admin");
  assert.equal(outbox.admin.insert, "deny");
  assert.equal(phase3TableAudit("missing_table"), null);

  const markReturned = securityDefinerAudit("mark_order_returned");
  assert.ok(markReturned);
  assert.equal(markReturned.execute, "authenticated");
  assert.equal(markReturned.searchPath, "public, pg_temp");
  assert.equal(securityDefinerAudit("does_not_exist"), null);
});

// --- Migration cross-checks ----------------------------------------------------

test("hardening migration revokes ALL on set_return_requests_updated_at without weakening RLS", () => {
  const sql = readRepo(`supabase/migrations/${RLS_HARDENING_MIGRATION}`);

  assert.match(
    sql,
    /revoke all on function public\.set_return_requests_updated_at\(\)\s+from public/i,
  );
  assert.match(
    sql,
    /revoke all on function public\.set_return_requests_updated_at\(\)\s+from anon/i,
  );
  assert.match(
    sql,
    /revoke all on function public\.set_return_requests_updated_at\(\)\s+from authenticated/i,
  );

  assert.doesNotMatch(sql, /drop policy/i);
  assert.doesNotMatch(sql, /disable row level security/i);
  assert.doesNotMatch(sql, /alter table[\s\S]{0,80}force row level security/i);
  assert.doesNotMatch(sql, /create policy/i);
  assert.doesNotMatch(sql, /alter policy/i);
});

test("every Phase 3 matrix table enables row level security in migrations", () => {
  const sql = allMigrationSql();

  for (const table of PHASE3_TABLES) {
    const pattern = new RegExp(
      `alter\\s+table\\s+public\\.${table}\\s+enable\\s+row\\s+level\\s+security`,
      "i",
    );
    assert.match(sql, pattern, `${table} must enable row level security in migrations.`);

    const audit = phase3TableAudit(table);
    assert.ok(audit);
    const migrationSql = readRepo(`supabase/migrations/${audit.migration}`);
    assert.match(
      migrationSql,
      pattern,
      `${table} must enable RLS in its owning migration ${audit.migration}.`,
    );
  }
});

test("every SECURITY_DEFINER_AUDIT function appears in migrations with pinned search_path and PUBLIC execute revoked", () => {
  const sql = allMigrationSql();

  for (const row of SECURITY_DEFINER_AUDIT) {
    const createFn = new RegExp(
      `create(?:\\s+or\\s+replace)?\\s+function\\s+public\\.${row.name}\\s*\\(`,
      "i",
    );
    assert.match(sql, createFn, `${row.name} must be created in migrations.`);

    // Walk each create-or-replace block for this function name and require
    // SECURITY DEFINER + pinned search_path somewhere in the same statement body.
    const blockRe = new RegExp(
      `create(?:\\s+or\\s+replace)?\\s+function\\s+public\\.${row.name}\\s*\\([\\s\\S]*?(?=\\ncreate(?:\\s+or\\s+replace)?\\s+function\\s+|\\n(?:grant|revoke|alter|comment|drop)\\s+|$)`,
      "gi",
    );
    const blocks = sql.match(blockRe) ?? [];
    assert.ok(blocks.length > 0, `${row.name}: could not isolate function body blocks.`);

    const lastBlock = blocks[blocks.length - 1];
    assert.match(
      lastBlock,
      /security\s+definer/i,
      `${row.name} latest definition must be SECURITY DEFINER.`,
    );

    const searchPathLiteral =
      row.searchPath === "''"
        ? String.raw`set\s+search_path\s*=\s*''`
        : `set\\s+search_path\\s*=\\s*${row.searchPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/,\s*/g, ",\\s*")}`;
    assert.match(
      lastBlock,
      new RegExp(searchPathLiteral, "i"),
      `${row.name} latest definition must pin search_path=${row.searchPath}.`,
    );

    const revokePublic = new RegExp(
      `revoke\\s+all\\s+on\\s+function\\s+public\\.${row.name}\\s*\\([^)]*\\)\\s+from\\s+public`,
      "i",
    );
    assert.match(
      sql,
      revokePublic,
      `${row.name} must revoke ALL execute from PUBLIC in migrations.`,
    );
  }
});

test("SECURITY_DEFINER_AUDIT migration files exist and include the named function", () => {
  for (const row of SECURITY_DEFINER_AUDIT) {
    const migrationSql = readRepo(`supabase/migrations/${row.migration}`);
    const mention = new RegExp(`\\b${row.name}\\b`, "i");
    assert.match(
      migrationSql,
      mention,
      `${row.name} must be mentioned in ${row.migration}.`,
    );
  }
});
