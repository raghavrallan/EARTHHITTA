// feature: email-hook-order-expired
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  buildOrderEmailEnqueueInput,
  enqueueOrderExpiredEmail,
  orderEmailIdempotencyKey,
} from "../../lib/email/hooks.ts";
import type { EnqueueEmailOutboxInput } from "../../lib/email/outbox.ts";

const ORDER_ID = "55555555-5555-4555-8555-555555555555";
const OUTBOX_ID = "66666666-6666-4666-8666-666666666666";
const BUYER_EMAIL = "buyer@example.com";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const migrationPath = join(
  repoRoot,
  "supabase/migrations/20261224160000_expire_stale_orders_email.sql",
);

test("enqueueOrderExpiredEmail uses order:{id}:expired and order_expired template", async () => {
  const calls: EnqueueEmailOutboxInput[] = [];
  const result = await enqueueOrderExpiredEmail(
    {
      id: ORDER_ID,
      email: BUYER_EMAIL,
      full_name: "Buyer Test",
      id_text: "EH-EX",
    },
    {
      enqueue: async (input) => {
        calls.push(input);
        return { id: OUTBOX_ID };
      },
    },
  );

  assert.deepEqual(result, { id: OUTBOX_ID });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], {
    template: "order_expired",
    toEmail: BUYER_EMAIL,
    idempotencyKey: `order:${ORDER_ID}:expired`,
    orderId: ORDER_ID,
    payload: {
      orderId: ORDER_ID,
      orderIdText: "EH-EX",
      fullName: "Buyer Test",
    },
  });
  assert.equal(orderEmailIdempotencyKey(ORDER_ID, "expired"), `order:${ORDER_ID}:expired`);
  assert.equal(
    buildOrderEmailEnqueueInput({ id: ORDER_ID, email: BUYER_EMAIL }, "expired").template,
    "order_expired",
  );
});

test("expire_stale_orders migration best-effort enqueues order_expired with order:{id}:expired only", () => {
  const sql = readFileSync(migrationPath, "utf8");

  assert.match(sql, /create or replace function public\.expire_stale_orders\s*\(\s*\)/i);
  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path\s*=\s*public,\s*pg_temp/i);
  assert.match(sql, /payment_status in\s*\(\s*'unpaid',\s*'failed'\s*\)/i);
  assert.match(sql, /perform public\.enqueue_email_outbox\s*\(/i);
  assert.match(sql, /'order_expired'/);
  assert.match(sql, /'order:'\s*\|\|\s*r\.id::text\s*\|\|\s*':expired'/);
  assert.match(sql, /exception\s+when others then\s+null;/i);
  assert.match(sql, /revoke all on function public\.expire_stale_orders\s*\(\s*\)\s*from public/i);
  assert.match(sql, /revoke all on function public\.expire_stale_orders\s*\(\s*\)\s*from anon/i);
  assert.match(
    sql,
    /revoke all on function public\.expire_stale_orders\s*\(\s*\)\s*from authenticated/i,
  );
  assert.match(
    sql,
    /grant execute on function public\.expire_stale_orders\s*\(\s*\)\s*to service_role/i,
  );

  // Paid orders are never selected for expiry/mail.
  assert.equal(/payment_status\s*=\s*'paid'/.test(sql), false);
});

test("enqueueOrderExpiredEmail swallows enqueue failures without throwing", async () => {
  const result = await enqueueOrderExpiredEmail(
    { id: ORDER_ID, email: BUYER_EMAIL },
    {
      logger: { error() {} },
      enqueue: async () => {
        throw new Error("outbox unavailable");
      },
    },
  );
  assert.equal(result, null);
});
