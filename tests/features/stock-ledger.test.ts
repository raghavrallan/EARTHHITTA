// feature: stock-ledger
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  STOCK_LEDGER_REASONS,
  computeStockDelta,
  formatStockDelta,
  isStockLedgerReason,
  shouldRecordStockDelta,
  stockLedgerReasonLabel,
} from "../../lib/stock-ledger.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

const MIGRATION = "supabase/migrations/20261224230000_stock_ledger.sql";

test("STOCK_LEDGER_REASONS lists the six mover reasons from the migration", () => {
  assert.deepEqual([...STOCK_LEDGER_REASONS], [
    "place",
    "cancel",
    "expire",
    "return",
    "adjust",
    "bulk",
  ]);
  for (const reason of STOCK_LEDGER_REASONS) {
    assert.equal(isStockLedgerReason(reason), true);
  }
  assert.equal(isStockLedgerReason("transfer"), false);
  assert.equal(isStockLedgerReason(""), false);
  assert.equal(isStockLedgerReason(null), false);
  assert.equal(isStockLedgerReason(1), false);
});

test("shouldRecordStockDelta is true only when both stocks are non-negative safe integers that differ", () => {
  assert.equal(shouldRecordStockDelta(0, 1), true);
  assert.equal(shouldRecordStockDelta(10, 7), true);
  assert.equal(shouldRecordStockDelta(5, 5), false);
  assert.equal(shouldRecordStockDelta(-1, 1), false);
  assert.equal(shouldRecordStockDelta(1, -1), false);
  assert.equal(shouldRecordStockDelta(1.5, 2), false);
  assert.equal(shouldRecordStockDelta(1, 2.5), false);
  assert.equal(shouldRecordStockDelta("1", 2), false);
  assert.equal(shouldRecordStockDelta(1, "2"), false);
  assert.equal(shouldRecordStockDelta(null, 1), false);
  assert.equal(shouldRecordStockDelta(1, undefined), false);
  assert.equal(shouldRecordStockDelta(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER - 1), true);
});

test("computeStockDelta returns next minus previous and rejects invalid stock values", () => {
  assert.equal(computeStockDelta(0, 5), 5);
  assert.equal(computeStockDelta(10, 7), -3);
  assert.equal(computeStockDelta(4, 4), 0);
  assert.throws(() => computeStockDelta(-1, 1), /non-negative integers/i);
  assert.throws(() => computeStockDelta(1, -1), /non-negative integers/i);
  assert.throws(() => computeStockDelta(1.5, 2), /non-negative integers/i);
  assert.throws(() => computeStockDelta("1", 2), /non-negative integers/i);
});

test("formatStockDelta prints a signed safe integer", () => {
  assert.equal(formatStockDelta(3), "+3");
  assert.equal(formatStockDelta(-1), "-1");
  assert.equal(formatStockDelta(0), "0");
  assert.throws(() => formatStockDelta(1.5), /safe integer/i);
  assert.throws(() => formatStockDelta(Number.NaN), /safe integer/i);
});

test("stockLedgerReasonLabel maps known reasons and passes through unknown values", () => {
  assert.equal(stockLedgerReasonLabel("place"), "Order placed");
  assert.equal(stockLedgerReasonLabel("cancel"), "Order cancelled");
  assert.equal(stockLedgerReasonLabel("expire"), "Order expired");
  assert.equal(stockLedgerReasonLabel("return"), "Order returned");
  assert.equal(stockLedgerReasonLabel("adjust"), "Manual adjust");
  assert.equal(stockLedgerReasonLabel("bulk"), "Bulk adjust");
  assert.equal(stockLedgerReasonLabel("custom-reason"), "custom-reason");
});

test("stock_ledger migration creates append-only table, RLS, movers, and admin adjust RPC", () => {
  const sql = readRepo(MIGRATION);

  assert.match(sql, /create table public\.stock_ledger/);
  assert.match(sql, /delta integer not null check \(delta <> 0\)/);
  assert.match(
    sql,
    /reason text not null check \(reason in \('place', 'cancel', 'expire', 'return', 'adjust', 'bulk'\)\)/,
  );
  assert.match(sql, /order_id uuid references public\.orders \(id\) on delete set null/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /stock_ledger_admin_select/);
  assert.match(sql, /using \(\(select public\.is_admin\(\)\)\)/);
  assert.match(sql, /grant select on public\.stock_ledger to authenticated/);
  assert.match(sql, /revoke all on public\.stock_ledger from anon/);
  assert.match(sql, /revoke insert, update, delete on public\.stock_ledger from anon, authenticated/);

  assert.match(sql, /create or replace function public\.reject_stock_ledger_mutation\(\)/);
  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path = ''/);
  assert.match(sql, /raise exception 'stock_ledger is append-only'/);
  assert.match(sql, /stock_ledger_reject_update/);
  assert.match(sql, /before update on public\.stock_ledger/);
  assert.match(sql, /not exists \(select 1 from public\.orders where id = old\.order_id\)/);

  assert.match(sql, /create or replace function public\.admin_adjust_product_stock\(/);
  assert.match(sql, /p_reason text default 'adjust'/);
  assert.match(sql, /p_reason not in \('adjust', 'bulk'\)/);
  assert.match(sql, /insert into public\.stock_ledger \(product_id, delta, reason, order_id, actor\)/);
  assert.match(
    sql,
    /revoke all on function public\.admin_adjust_product_stock\(uuid, integer, text, text\) from public/,
  );
  assert.match(
    sql,
    /grant execute on function public\.admin_adjust_product_stock\(uuid, integer, text, text\) to authenticated, service_role/,
  );

  assert.match(sql, /'place', v_order/);
  assert.match(sql, /'cancel', p_order/);
  assert.match(sql, /'expire', oi\.order_id, 'cron'/);
  assert.match(sql, /'return', p_order/);
});

test("saveProduct records adjust deltas through admin_adjust_product_stock without a service-role client", () => {
  const actions = readRepo("app/admin/actions.ts");

  assert.match(actions, /shouldRecordStockDelta/);
  assert.match(actions, /from ["']@\/lib\/stock-ledger["']/);
  assert.match(actions, /rpc\(["']admin_adjust_product_stock["']/);
  assert.match(actions, /p_reason:\s*["']adjust["']/);
  assert.match(actions, /Insert at stock 0, then adjust/);
  assert.equal(actions.includes("createServiceClient"), false);
  assert.equal(actions.includes("createAdminClient"), false);
});
