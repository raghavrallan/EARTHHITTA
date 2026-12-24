/**
 * Phase 3 PR 3G.2 — pure RLS / SECURITY DEFINER audit inventory.
 * Documents every Phase 3 table access matrix and every public SECURITY DEFINER
 * function posture for the test monitor / stacked negative-DB PR.
 * No secrets. No database I/O.
 */

/** Expected row access for a role against a table (RLS + grants). */
export type TableAccess = "deny" | "own" | "admin" | "service" | "rpc-only";

export type Phase3TableAudit = {
  table: string;
  migration: string;
  /** Anon PostgREST / supabase-js anon key. */
  anon: {
    select: TableAccess;
    insert: TableAccess;
    update: TableAccess;
    delete: TableAccess;
  };
  /** Signed-in non-admin customer. */
  customer: {
    select: TableAccess;
    insert: TableAccess;
    update: TableAccess;
    delete: TableAccess;
  };
  /** Cross-tenant: user B against user A's rows. */
  otherUser: {
    select: TableAccess;
    insert: TableAccess;
    update: TableAccess;
    delete: TableAccess;
  };
  /** Admin via is_admin() policies or SECURITY DEFINER RPC. */
  admin: {
    select: TableAccess;
    insert: TableAccess;
    update: TableAccess;
    delete: TableAccess;
  };
  notes: string;
};

export type SecurityDefinerAudit = {
  name: string;
  signature: string;
  searchPath: string;
  /** Who may EXECUTE after PUBLIC revoke + grants. */
  execute: "authenticated" | "service_role" | "anon+authenticated" | "internal";
  publicExecuteRevoked: true;
  migration: string;
  notes: string;
};

/** Phase 3 domain tables introduced across waves 3A–3F (Owner decision 1). */
export const PHASE3_TABLES = [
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
] as const;

export type Phase3Table = (typeof PHASE3_TABLES)[number];

const denyAll = {
  select: "deny" as const,
  insert: "deny" as const,
  update: "deny" as const,
  delete: "deny" as const,
};

const adminReadOnly = {
  select: "admin" as const,
  insert: "deny" as const,
  update: "deny" as const,
  delete: "deny" as const,
};

const adminCrud = {
  select: "admin" as const,
  insert: "admin" as const,
  update: "admin" as const,
  delete: "admin" as const,
};

/**
 * Expected RLS posture for every Phase 3 table.
 * `own` means rows where user_id = auth.uid() (or equivalent ownership check).
 * `rpc-only` means no direct table policy — writes go through a SECURITY DEFINER RPC.
 */
export const PHASE3_TABLE_AUDIT: readonly Phase3TableAudit[] = [
  {
    table: "order_refund_notes",
    migration: "20261224120000_order_refund_notes.sql",
    anon: denyAll,
    customer: denyAll,
    otherUser: denyAll,
    admin: {
      select: "admin",
      insert: "admin",
      update: "deny",
      delete: "deny",
    },
    notes: "Admin select+insert only via is_admin(); append-only (no update/delete policies).",
  },
  {
    table: "email_outbox",
    migration: "20261224140000_email_outbox.sql",
    anon: denyAll,
    customer: denyAll,
    otherUser: denyAll,
    admin: adminReadOnly,
    notes: "Admin select via is_admin(); enqueue/claim only via service-role SECURITY DEFINER RPCs.",
  },
  {
    table: "customer_addresses",
    migration: "20261224170000_customer_addresses.sql",
    anon: denyAll,
    customer: {
      select: "own",
      insert: "own",
      update: "own",
      delete: "own",
    },
    otherUser: denyAll,
    admin: denyAll,
    notes: "Owner-only CRUD (user_id = auth.uid()). Admins have no broader table policy; desk uses service role when needed.",
  },
  {
    table: "wishlist_items",
    migration: "20261224180000_wishlist_items.sql",
    anon: denyAll,
    customer: {
      select: "own",
      insert: "own",
      update: "deny",
      delete: "own",
    },
    otherUser: denyAll,
    admin: denyAll,
    notes: "Owner select/insert/delete; no UPDATE policy. Never reserves stock.",
  },
  {
    table: "return_requests",
    migration: "20261224190000_return_requests.sql",
    anon: denyAll,
    customer: {
      select: "own",
      insert: "own",
      update: "deny",
      delete: "deny",
    },
    otherUser: denyAll,
    admin: {
      select: "admin",
      insert: "deny",
      update: "deny",
      delete: "deny",
    },
    notes: "Owner select+eligible insert; admin select via is_admin(); mutations via approve/reject/complete RPCs.",
  },
  {
    table: "inquiries",
    migration: "20261224220000_inquiries.sql",
    anon: {
      select: "deny",
      insert: "rpc-only",
      update: "deny",
      delete: "deny",
    },
    customer: {
      select: "deny",
      insert: "rpc-only",
      update: "deny",
      delete: "deny",
    },
    otherUser: denyAll,
    admin: {
      select: "admin",
      insert: "deny",
      update: "admin",
      delete: "deny",
    },
    notes: "No public INSERT policy — inserts only via submit_inquiry. Admin select+update via is_admin().",
  },
  {
    table: "inquiry_attempts",
    migration: "20261224220000_inquiries.sql",
    anon: denyAll,
    customer: denyAll,
    otherUser: denyAll,
    admin: denyAll,
    notes: "No public policies; written only inside check_inquiry_rate_limit / submit_inquiry.",
  },
  {
    table: "stock_ledger",
    migration: "20261224230000_stock_ledger.sql",
    anon: denyAll,
    customer: denyAll,
    otherUser: denyAll,
    admin: adminReadOnly,
    notes: "Admin select via is_admin(); append-only (INSERT/UPDATE/DELETE privileges revoked; BEFORE UPDATE trigger).",
  },
  {
    table: "discount_codes",
    migration: "20261225000000_discount_codes.sql",
    anon: denyAll,
    customer: denyAll,
    otherUser: denyAll,
    admin: adminCrud,
    notes: "Admin CRUD via is_admin(); customers never list codes. Applied only inside quote_amounts / place_order.",
  },
  {
    table: "discount_redemptions",
    migration: "20261225000000_discount_codes.sql",
    anon: denyAll,
    customer: denyAll,
    otherUser: denyAll,
    admin: adminReadOnly,
    notes: "Admin select only; writes solely inside place_order (unique order_id).",
  },
  {
    table: "customer_notes",
    migration: "20261225010000_customer_notes.sql",
    anon: denyAll,
    customer: denyAll,
    otherUser: denyAll,
    admin: adminCrud,
    notes: "Admin-only CRUD via is_admin(); never on profiles (Owner decision 1).",
  },
] as const;

/**
 * Every public SECURITY DEFINER function after the full migration chain
 * (including Phase 3). Each pins search_path and revokes PUBLIC execute.
 */
export const SECURITY_DEFINER_AUDIT: readonly SecurityDefinerAudit[] = [
  {
    name: "is_admin",
    signature: "is_admin()",
    searchPath: "public",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261206180000_earthhitta.sql",
    notes: "Policy helper; returns true when session profile.role = admin.",
  },
  {
    name: "handle_new_user",
    signature: "handle_new_user()",
    searchPath: "public",
    execute: "internal",
    publicExecuteRevoked: true,
    migration: "20261206180000_earthhitta.sql",
    notes: "Auth trigger only; PUBLIC/anon/authenticated execute revoked.",
  },
  {
    name: "cart_quote",
    signature: "cart_quote()",
    searchPath: "public",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261206180000_earthhitta.sql",
    notes: "Signed-in cart totals; calls quote_amounts without a promo code.",
  },
  {
    name: "quote_amounts",
    signature: "quote_amounts(integer, text, uuid, text)",
    searchPath: "public, pg_temp",
    execute: "internal",
    publicExecuteRevoked: true,
    migration: "20261225000000_discount_codes.sql",
    notes: "Internal pricing + optional discount; PUBLIC/anon/authenticated revoked; zero overloads.",
  },
  {
    name: "place_order",
    signature: "place_order(text × 9)",
    searchPath: "public, pg_temp",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261225000000_discount_codes.sql",
    notes: "Checkout RPC; optional p_discount_code; writes stock_ledger place rows; 8-arg overload dropped.",
  },
  {
    name: "cancel_order",
    signature: "cancel_order(uuid)",
    searchPath: "public, pg_temp",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261224230000_stock_ledger.sql",
    notes: "Owner unpaid cancel or admin; stock_ledger cancel rows.",
  },
  {
    name: "fulfill_order",
    signature: "fulfill_order(uuid)",
    searchPath: "public",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261210020000_admin_security_fixes.sql",
    notes: "Admin-only placed+paid → fulfilled.",
  },
  {
    name: "submit_review",
    signature: "submit_review(uuid, integer, text, text)",
    searchPath: "public, pg_temp",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261224200000_verified_buyer_reviews.sql",
    notes: "Verified-buyer insert; paid non-cancelled order required.",
  },
  {
    name: "delete_review",
    signature: "delete_review(uuid)",
    searchPath: "public",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261206180000_earthhitta.sql",
    notes: "Author or admin hard-delete.",
  },
  {
    name: "list_reviews",
    signature: "list_reviews(uuid, integer)",
    searchPath: "public, pg_temp",
    execute: "anon+authenticated",
    publicExecuteRevoked: true,
    migration: "20261224200000_verified_buyer_reviews.sql",
    notes: "Public list with verified_buyer flag; PUBLIC revoked then granted to anon+authenticated.",
  },
  {
    name: "set_customer_role",
    signature: "set_customer_role(uuid, text)",
    searchPath: "public",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261210030000_admin_audit_complete.sql",
    notes: "Admin-only; refuses demoting the last admin.",
  },
  {
    name: "review_rating_rows",
    signature: "review_rating_rows()",
    searchPath: "public",
    execute: "internal",
    publicExecuteRevoked: true,
    migration: "20261206180000_earthhitta.sql",
    notes: "Internal review helper.",
  },
  {
    name: "enqueue_ops_job",
    signature: "enqueue_ops_job(text, jsonb, timestamptz)",
    searchPath: "public",
    execute: "service_role",
    publicExecuteRevoked: true,
    migration: "20261207233000_operations.sql",
    notes: "Service-role job insert.",
  },
  {
    name: "claim_ops_jobs",
    signature: "claim_ops_jobs(integer)",
    searchPath: "public",
    execute: "service_role",
    publicExecuteRevoked: true,
    migration: "20261207233000_operations.sql",
    notes: "Service-role FOR UPDATE SKIP LOCKED claim.",
  },
  {
    name: "upsert_cart_item",
    signature: "upsert_cart_item(uuid, uuid, integer)",
    searchPath: "public",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261209180000_checkout_hardening.sql",
    notes: "Signed-in bag upsert.",
  },
  {
    name: "increment_cart_quantity",
    signature: "increment_cart_quantity(uuid, integer)",
    searchPath: "public",
    execute: "internal",
    publicExecuteRevoked: true,
    migration: "20261209120000_atomic_cart_increment.sql",
    notes: "Internal atomic cart increment; PUBLIC/anon/authenticated revoked.",
  },
  {
    name: "check_order_rate_limit",
    signature: "check_order_rate_limit(uuid)",
    searchPath: "public",
    execute: "internal",
    publicExecuteRevoked: true,
    migration: "20261209200000_idempotency_expiry_rate_limit.sql",
    notes: "Internal 5 / 10 min order throttle.",
  },
  {
    name: "expire_stale_orders",
    signature: "expire_stale_orders()",
    searchPath: "public, pg_temp",
    execute: "service_role",
    publicExecuteRevoked: true,
    migration: "20261224230000_stock_ledger.sql",
    notes: "Service-role expiry + stock restore + stock_ledger expire + email enqueue.",
  },
  {
    name: "product_units_sold",
    signature: "product_units_sold()",
    searchPath: "public",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261224130000_mark_order_returned.sql",
    notes: "Admin-only units sold; excludes returned_at.",
  },
  {
    name: "get_own_order_shipment",
    signature: "get_own_order_shipment(uuid)",
    searchPath: "public",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261217110000_customer_order_shipment.sql",
    notes: "Owner-only status/courier/awb; never last_error/label_url.",
  },
  {
    name: "mark_order_returned",
    signature: "mark_order_returned(uuid)",
    searchPath: "public, pg_temp",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261224230000_stock_ledger.sql",
    notes: "Admin-only post-ship return; idempotent; stock_ledger return rows. Anon denied.",
  },
  {
    name: "enqueue_email_outbox",
    signature: "enqueue_email_outbox(text, text, text, uuid, jsonb, timestamptz)",
    searchPath: "public, pg_temp",
    execute: "service_role",
    publicExecuteRevoked: true,
    migration: "20261224140000_email_outbox.sql",
    notes: "Service-role idempotent enqueue.",
  },
  {
    name: "claim_email_outbox",
    signature: "claim_email_outbox(integer)",
    searchPath: "public, pg_temp",
    execute: "service_role",
    publicExecuteRevoked: true,
    migration: "20261224150000_email_outbox_cron.sql",
    notes: "Service-role SKIP LOCKED claim for pg_cron runner.",
  },
  {
    name: "set_default_customer_address",
    signature: "set_default_customer_address(uuid)",
    searchPath: "public, pg_temp",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261224170000_customer_addresses.sql",
    notes: "Owner-only atomic set-default.",
  },
  {
    name: "is_order_return_eligible",
    signature: "is_order_return_eligible(uuid)",
    searchPath: "public, pg_temp",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261224190000_return_requests.sql",
    notes: "Owner eligibility helper for INSERT WITH CHECK; reads shipments without weakening shipments RLS.",
  },
  {
    name: "get_own_order_return_window",
    signature: "get_own_order_return_window(uuid)",
    searchPath: "public, pg_temp",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261224190000_return_requests.sql",
    notes: "Owner-only shipment_status + delivered_at.",
  },
  {
    name: "approve_return_request",
    signature: "approve_return_request(uuid, text)",
    searchPath: "public, pg_temp",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261224190000_return_requests.sql",
    notes: "Admin-only open → approved.",
  },
  {
    name: "reject_return_request",
    signature: "reject_return_request(uuid, text)",
    searchPath: "public, pg_temp",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261224190000_return_requests.sql",
    notes: "Admin-only open|approved → rejected.",
  },
  {
    name: "complete_return_request",
    signature: "complete_return_request(uuid, text)",
    searchPath: "public, pg_temp",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261224190000_return_requests.sql",
    notes: "Admin-only approved → completed; calls mark_order_returned once.",
  },
  {
    name: "check_inquiry_rate_limit",
    signature: "check_inquiry_rate_limit(text)",
    searchPath: "public, pg_temp",
    execute: "internal",
    publicExecuteRevoked: true,
    migration: "20261224220000_inquiries.sql",
    notes: "Internal 5 / 10 min inquiry throttle.",
  },
  {
    name: "inquiry_client_ip_from_headers",
    signature: "inquiry_client_ip_from_headers()",
    searchPath: "public, pg_temp",
    execute: "internal",
    publicExecuteRevoked: true,
    migration: "20261224220000_inquiries.sql",
    notes: "Internal PostgREST header IP helper.",
  },
  {
    name: "submit_inquiry",
    signature: "submit_inquiry(text × 5)",
    searchPath: "public, pg_temp",
    execute: "anon+authenticated",
    publicExecuteRevoked: true,
    migration: "20261224220000_inquiries.sql",
    notes: "Public contact insert path; ignores caller p_rate_key for throttle keys.",
  },
  {
    name: "reject_stock_ledger_mutation",
    signature: "reject_stock_ledger_mutation()",
    searchPath: "''",
    execute: "internal",
    publicExecuteRevoked: true,
    migration: "20261224230000_stock_ledger.sql",
    notes: "BEFORE UPDATE trigger; empty search_path; allows only orders ON DELETE SET NULL of order_id.",
  },
  {
    name: "admin_adjust_product_stock",
    signature: "admin_adjust_product_stock(uuid, integer, text, text)",
    searchPath: "public, pg_temp",
    execute: "authenticated",
    publicExecuteRevoked: true,
    migration: "20261224230000_stock_ledger.sql",
    notes: "Admin or service_role stock set; reason adjust|bulk only; ledger row when delta ≠ 0.",
  },
  {
    name: "set_discount_codes_updated_at",
    signature: "set_discount_codes_updated_at()",
    searchPath: "public, pg_temp",
    execute: "internal",
    publicExecuteRevoked: true,
    migration: "20261225000000_discount_codes.sql",
    notes: "BEFORE UPDATE trigger helper; PUBLIC/anon/authenticated execute revoked.",
  },
] as const;

/** Hardening migration from 3G.2 (trigger helper PUBLIC execute revoke). */
export const RLS_HARDENING_MIGRATION =
  "20261225020000_rls_security_definer_hardening.sql" as const;

/** Trigger helper closed in 3G.2 (was missing PUBLIC execute revoke). */
export const HARDENED_TRIGGER_HELPERS = [
  "set_return_requests_updated_at()",
] as const;

/** Catalog checks the stacked test:db PR should assert. */
export const CATALOG_AUDIT_EXPECTATIONS = {
  everyPublicTableHasRls: true,
  everySecurityDefinerHasPinnedSearchPath: true,
  everySecurityDefinerPublicExecuteRevoked: true,
  zeroUnintendedOverloads: true,
} as const;

/** Phase 3 table names for quick membership checks. */
export function isPhase3Table(name: string): name is Phase3Table {
  return (PHASE3_TABLES as readonly string[]).includes(name);
}

/** Look up the access matrix for a Phase 3 table. */
export function phase3TableAudit(table: string): Phase3TableAudit | null {
  return PHASE3_TABLE_AUDIT.find((row) => row.table === table) ?? null;
}

/** Look up a SECURITY DEFINER audit row by function name. */
export function securityDefinerAudit(name: string): SecurityDefinerAudit | null {
  return SECURITY_DEFINER_AUDIT.find((row) => row.name === name) ?? null;
}

/** All SECURITY DEFINER names (stable sort). */
export function securityDefinerNames(): string[] {
  return SECURITY_DEFINER_AUDIT.map((row) => row.name).slice().sort();
}
