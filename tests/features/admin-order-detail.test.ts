// feature: admin-order-detail
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, before, test } from "node:test";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestBag = {
  __featureTest?: { supabase?: unknown };
  __featureStubControl?: FeatureStubControl;
};

function featureBag(): FeatureTestBag {
  return globalThis as FeatureTestBag;
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

async function enableStubs() {
  const control = featureBag().__featureStubControl;
  assert.ok(control, "feature stub control missing; load tests/loaders/register.mjs");
  await control.enable();
}

async function disableStubs() {
  const control = featureBag().__featureStubControl;
  if (control) {
    await control.disable();
  }
}

const VALID_ORDER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const UNKNOWN_ORDER_ID = "ffffffff-ffff-4fff-8fff-ffffffffffff";

type OrderQueryCall = {
  table: string;
  select: string | null;
  eq: Array<{ column: string; value: unknown }>;
};

function orderDetailSupabaseStub(options: {
  data?: Record<string, unknown> | null;
  error?: { message: string } | null;
  calls: OrderQueryCall[];
}) {
  const call: OrderQueryCall = { table: "", select: null, eq: [] };
  const api = {
    select(columns: string) {
      call.select = columns;
      return api;
    },
    eq(column: string, value: unknown) {
      call.eq.push({ column, value });
      return api;
    },
    maybeSingle: async () => {
      options.calls.push({ ...call, eq: [...call.eq] });
      return {
        data: options.data === undefined ? null : options.data,
        error: options.error ?? null,
      };
    },
  };
  return {
    from(table: string) {
      call.table = table;
      return api;
    },
  };
}

function sampleRawOrder(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: VALID_ORDER_ID,
    status: "placed",
    total_cents: 25900,
    subtotal_cents: 22000,
    shipping_cents: 2000,
    tax_cents: 1900,
    created_at: "2026-12-20T10:00:00.000Z",
    email: "buyer@example.com",
    full_name: "Ada Buyer",
    line1: "12 Garden Lane",
    city: "Mumbai",
    region: "MH",
    postal_code: "400001",
    country: "IN",
    phone: "9876543210",
    payment_status: "paid",
    razorpay_order_id: "order_rzp_test",
    razorpay_payment_id: "pay_rzp_test",
    order_items: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Kumkumadi Face Oil",
        quantity: 2,
        unit_price_cents: 11000,
        products: {
          slug: "kumkumadi-face-oil",
          image_url: "https://example.com/oil.jpg",
          image_alt: "Oil bottle",
          summary: "Classical golden nectar",
        },
      },
    ],
    shipments: [
      {
        status: "queued",
        awb: null,
        courier: null,
        created_at: "2026-12-20T09:00:00.000Z",
      },
      {
        status: "in_transit",
        awb: "AWB123",
        courier: "Delhivery",
        created_at: "2026-12-20T11:00:00.000Z",
      },
    ],
    ...overrides,
  };
}

let parseAdminOrderId: typeof import("../../app/admin/orders/detail.ts").parseAdminOrderId;
let getAdminOrderDetail: typeof import("../../app/admin/orders/detail.ts").getAdminOrderDetail;
let adminOrderStatusLabel: typeof import("../../app/admin/orders/detail.ts").adminOrderStatusLabel;
let adminOrderPaymentLabel: typeof import("../../app/admin/orders/detail.ts").adminOrderPaymentLabel;
let adminOrderPhoneLabel: typeof import("../../app/admin/orders/detail.ts").adminOrderPhoneLabel;
let adminShipmentStatusLabel: typeof import("../../app/admin/orders/detail.ts").adminShipmentStatusLabel;

before(async () => {
  // Resolve createClient to the stub for this module only, then disable so
  // parallel feature files keep using real Next/Supabase entrypoints.
  await enableStubs();
  ({
    parseAdminOrderId,
    getAdminOrderDetail,
    adminOrderStatusLabel,
    adminOrderPaymentLabel,
    adminOrderPhoneLabel,
    adminShipmentStatusLabel,
  } = await import("../../app/admin/orders/detail.ts"));
  await disableStubs();
});

afterEach(() => {
  delete featureBag().__featureTest;
});

// --- 1. parseAdminOrderId ---------------------------------------------------

test("parseAdminOrderId accepts valid UUIDs and rejects malformed or empty values", () => {
  assert.equal(parseAdminOrderId(VALID_ORDER_ID), VALID_ORDER_ID);
  assert.equal(parseAdminOrderId("AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE"), "AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE");

  for (const bad of [
    "",
    " ",
    "not-a-uuid",
    "1234",
    "aaaaaaaa-bbbb-4ccc-8ddd",
    "zzzzzzzz-zzzz-zzzz-zzzz-zzzzzzzzzzzz",
    "admin",
    "/../etc/passwd",
    `${VALID_ORDER_ID} `,
    ` ${VALID_ORDER_ID}`,
  ]) {
    assert.equal(parseAdminOrderId(bad), null, `expected null for ${JSON.stringify(bad)}`);
  }
});

// --- 2. Label helpers -------------------------------------------------------

test("adminOrderStatusLabel maps known statuses and capitalizes unknown ones", () => {
  assert.equal(adminOrderStatusLabel("placed"), "Placed");
  assert.equal(adminOrderStatusLabel("fulfilled"), "Fulfilled");
  assert.equal(adminOrderStatusLabel("cancelled"), "Cancelled");
  assert.equal(adminOrderStatusLabel("expired"), "Expired");
  assert.equal(adminOrderStatusLabel("returned"), "Returned");
  assert.equal(adminOrderStatusLabel(""), "");
});

test("adminOrderPaymentLabel mirrors paymentLabel for paid, failed, awaiting, and unpaid", () => {
  assert.equal(adminOrderPaymentLabel({ paymentStatus: "paid", awaitingRazorpay: false }), "Paid");
  assert.equal(adminOrderPaymentLabel({ paymentStatus: "failed", awaitingRazorpay: false }), "Failed");
  assert.equal(
    adminOrderPaymentLabel({ paymentStatus: "unpaid", awaitingRazorpay: true }),
    "Unpaid, waiting for Razorpay",
  );
  assert.equal(adminOrderPaymentLabel({ paymentStatus: "unpaid", awaitingRazorpay: false }), "Unpaid");
});

test("adminOrderPhoneLabel returns the phone or No phone", () => {
  assert.equal(adminOrderPhoneLabel("9876543210"), "9876543210");
  assert.equal(adminOrderPhoneLabel("  "), "No phone");
  assert.equal(adminOrderPhoneLabel(null), "No phone");
  assert.equal(adminOrderPhoneLabel(undefined), "No phone");
});

test("adminShipmentStatusLabel spaces underscores and capitalizes, or returns None", () => {
  assert.equal(adminShipmentStatusLabel("in_transit"), "In transit");
  assert.equal(adminShipmentStatusLabel("queued"), "Queued");
  assert.equal(adminShipmentStatusLabel("booked"), "Booked");
  assert.equal(adminShipmentStatusLabel("out_for_delivery"), "Out for delivery");
  assert.equal(adminShipmentStatusLabel("  "), "None");
  assert.equal(adminShipmentStatusLabel(null), "None");
  assert.equal(adminShipmentStatusLabel(undefined), "None");
});

// --- 3. getAdminOrderDetail -------------------------------------------------

test("getAdminOrderDetail returns null for unknown UUID and does not throw", async () => {
  const calls: OrderQueryCall[] = [];
  featureBag().__featureTest = {
    supabase: orderDetailSupabaseStub({ data: null, calls }),
  };

  const detail = await getAdminOrderDetail(UNKNOWN_ORDER_ID);
  assert.equal(detail, null);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.table, "orders");
  assert.equal(calls[0]?.eq[0]?.column, "id");
  assert.equal(calls[0]?.eq[0]?.value, UNKNOWN_ORDER_ID);
});

test("getAdminOrderDetail returns null for malformed id without querying", async () => {
  const calls: OrderQueryCall[] = [];
  featureBag().__featureTest = {
    supabase: orderDetailSupabaseStub({ data: sampleRawOrder(), calls }),
  };

  const detail = await getAdminOrderDetail("not-a-uuid");
  assert.equal(detail, null);
  assert.equal(calls.length, 0);
});

test("getAdminOrderDetail maps address, lines, money, payment, Razorpay ids, and latest shipment", async () => {
  const calls: OrderQueryCall[] = [];
  featureBag().__featureTest = {
    supabase: orderDetailSupabaseStub({ data: sampleRawOrder(), calls }),
  };

  const detail = await getAdminOrderDetail(VALID_ORDER_ID);
  assert.ok(detail);
  assert.equal(detail.id, VALID_ORDER_ID);
  assert.equal(detail.status, "placed");
  assert.equal(detail.paymentStatus, "paid");
  assert.equal(detail.awaitingRazorpay, false);
  assert.equal(detail.fullName, "Ada Buyer");
  assert.equal(detail.line1, "12 Garden Lane");
  assert.equal(detail.city, "Mumbai");
  assert.equal(detail.region, "MH");
  assert.equal(detail.postalCode, "400001");
  assert.equal(detail.country, "IN");
  assert.equal(detail.phone, "9876543210");
  assert.equal(detail.email, "buyer@example.com");
  assert.equal(detail.subtotalCents, 22000);
  assert.equal(detail.shippingCents, 2000);
  assert.equal(detail.taxCents, 1900);
  assert.equal(detail.totalCents, 25900);
  assert.equal(detail.razorpayOrderId, "order_rzp_test");
  assert.equal(detail.razorpayPaymentId, "pay_rzp_test");
  assert.equal(detail.items.length, 1);
  assert.deepEqual(detail.items[0], {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Kumkumadi Face Oil",
    quantity: 2,
    unitPriceCents: 11000,
    slug: "kumkumadi-face-oil",
    image: "https://example.com/oil.jpg",
    imageAlt: "Oil bottle",
    summary: "Classical golden nectar",
  });
  assert.deepEqual(detail.shipment, {
    status: "in_transit",
    awb: "AWB123",
    courier: "Delhivery",
  });

  const select = calls[0]?.select ?? "";
  assert.match(select, /razorpay_order_id/);
  assert.match(select, /razorpay_payment_id/);
  assert.match(select, /shipments\(/);
  assert.match(select, /order_items\(id, name, quantity, unit_price_cents/);
  assert.equal(/refund/i.test(select), false, "select must not query refund fields");
});

test("getAdminOrderDetail keeps distinct line ids when two items share name and price", async () => {
  const lineA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const lineB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const calls: OrderQueryCall[] = [];
  featureBag().__featureTest = {
    supabase: orderDetailSupabaseStub({
      data: sampleRawOrder({
        order_items: [
          {
            id: lineA,
            name: "Kumkumadi Face Oil",
            quantity: 1,
            unit_price_cents: 3200,
            products: null,
          },
          {
            id: lineB,
            name: "Kumkumadi Face Oil",
            quantity: 1,
            unit_price_cents: 3200,
            products: null,
          },
        ],
        shipments: [],
      }),
      calls,
    }),
  };

  const detail = await getAdminOrderDetail(VALID_ORDER_ID);
  assert.ok(detail);
  assert.equal(detail.items.length, 2);
  assert.equal(detail.items[0]?.id, lineA);
  assert.equal(detail.items[1]?.id, lineB);
  assert.notEqual(detail.items[0]?.id, detail.items[1]?.id);
  assert.match(calls[0]?.select ?? "", /order_items\(id, name, quantity, unit_price_cents/);
});

test("getAdminOrderDetail handles missing optional fields and empty relations", async () => {
  const calls: OrderQueryCall[] = [];
  featureBag().__featureTest = {
    supabase: orderDetailSupabaseStub({
      data: sampleRawOrder({
        phone: null,
        razorpay_order_id: null,
        razorpay_payment_id: null,
        payment_status: "unpaid",
        order_items: [
          {
            id: "22222222-2222-4222-8222-222222222222",
            name: "Loose tea",
            quantity: 1,
            unit_price_cents: 500,
            products: null,
          },
        ],
        shipments: null,
      }),
      calls,
    }),
  };

  const detail = await getAdminOrderDetail(VALID_ORDER_ID);
  assert.ok(detail);
  assert.equal(detail.phone, null);
  assert.equal(detail.razorpayOrderId, null);
  assert.equal(detail.razorpayPaymentId, null);
  assert.equal(detail.awaitingRazorpay, false);
  assert.equal(detail.shipment, null);
  assert.deepEqual(detail.items[0], {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Loose tea",
    quantity: 1,
    unitPriceCents: 500,
    slug: null,
    image: null,
    imageAlt: null,
    summary: null,
  });
});

test("getAdminOrderDetail sets awaitingRazorpay when unpaid with a Razorpay order id", async () => {
  const calls: OrderQueryCall[] = [];
  featureBag().__featureTest = {
    supabase: orderDetailSupabaseStub({
      data: sampleRawOrder({
        payment_status: "unpaid",
        razorpay_order_id: "order_waiting",
        razorpay_payment_id: null,
        shipments: [],
      }),
      calls,
    }),
  };

  const detail = await getAdminOrderDetail(VALID_ORDER_ID);
  assert.ok(detail);
  assert.equal(detail.awaitingRazorpay, true);
  assert.equal(detail.shipment, null);
  assert.equal(adminOrderPaymentLabel(detail), "Unpaid, waiting for Razorpay");
});

test("getAdminOrderDetail prefers the newest shipment by created_at", async () => {
  const calls: OrderQueryCall[] = [];
  featureBag().__featureTest = {
    supabase: orderDetailSupabaseStub({
      data: sampleRawOrder({
        shipments: [
          {
            status: "delivered",
            awb: "NEW",
            courier: "BlueDart",
            created_at: "2026-12-21T00:00:00.000Z",
          },
          {
            status: "in_transit",
            awb: "OLD",
            courier: "Delhivery",
            created_at: "2026-12-20T00:00:00.000Z",
          },
        ],
      }),
      calls,
    }),
  };

  const detail = await getAdminOrderDetail(VALID_ORDER_ID);
  assert.deepEqual(detail?.shipment, {
    status: "delivered",
    awb: "NEW",
    courier: "BlueDart",
  });
});

test("getAdminOrderDetail throws a generic message on query error without leaking internals", async () => {
  const calls: OrderQueryCall[] = [];
  featureBag().__featureTest = {
    supabase: orderDetailSupabaseStub({
      data: null,
      error: { message: "permission denied for table orders" },
      calls,
    }),
  };

  await assert.rejects(
    () => getAdminOrderDetail(VALID_ORDER_ID),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, "The order could not load.");
      assert.equal(error.message.includes("permission denied"), false);
      assert.equal(error.message.includes("orders"), false);
      return true;
    },
  );
  assert.equal(calls.length, 1);
});

test("detail.ts source never imports service-role client or refund notes", () => {
  const source = readRepo("app/admin/orders/detail.ts");
  assert.match(source, /from ["']@\/lib\/supabase\/server["']/);
  assert.match(source, /createClient/);
  assert.match(source, /The order could not load\./);
  assert.equal(source.includes("createAdminClient"), false);
  assert.equal(source.includes("createServiceClient"), false);
  assert.equal(/refund/i.test(source), false);
});

// --- 4. Page authz / read-only / rendered fields ----------------------------

test("admin order detail page enforces requireAdmin, cookie-session client, and notFound", () => {
  const source = readRepo("app/admin/orders/[id]/page.tsx");

  assert.match(source, /from ["']@\/lib\/auth["']/);
  assert.match(source, /requireAdmin\(/);
  assert.match(source, /parseAdminOrderId/);
  assert.match(source, /getAdminOrderDetail/);
  assert.match(source, /notFound\(/);

  assert.equal(source.includes("createAdminClient"), false);
  assert.equal(source.includes("createServiceClient"), false);
  assert.equal(/from ["']@\/lib\/supabase\/service["']/.test(source), false);
  assert.equal(/"use server"/.test(source), false);
  assert.equal(/\baction\s*=/.test(source), false);
  assert.equal(/refund/i.test(source), false);

  // Pack slip fields
  assert.match(source, /Delivery/);
  assert.match(source, /order\.fullName/);
  assert.match(source, /order\.line1/);
  assert.match(source, /Subtotal/);
  assert.match(source, /Tax/);
  assert.match(source, /Total/);
  assert.match(source, /subtotalCents/);
  assert.match(source, /shippingCents/);
  assert.match(source, /taxCents/);
  assert.match(source, /totalCents/);
  assert.match(source, /Payment/);
  assert.match(source, /razorpayOrderId/);
  assert.match(source, /razorpayPaymentId/);
  assert.match(source, /Shipment/);
  assert.match(source, /adminShipmentStatusLabel/);
  assert.match(source, /shipment\?\.courier/);
  assert.match(source, /shipment\?\.awb/);
  assert.match(source, /PrintPackSlipButton/);
  assert.match(source, /order\.items\.map/);
  assert.match(source, /key=\{item\.id\}/);
  assert.equal(/key=\{`\$\{item\.name\}-\$\{item\.unitPriceCents\}`\}/.test(source), false);

  const detailSource = readRepo("app/admin/orders/detail.ts");
  assert.match(detailSource, /order_items\(id, name, quantity, unit_price_cents/);
});

test("admin order detail page is read-only: no mutations or refund-notes UI", () => {
  const source = readRepo("app/admin/orders/[id]/page.tsx");
  assert.equal(/\b(update|insert|delete|upsert)\s*\(/.test(source), false);
  assert.equal(/\.rpc\(/.test(source), false);
  assert.equal(/cancelOrder|fulfillOrder|queueShipment|refund/i.test(source), false);
  assert.equal(/<form[\s>]/.test(source), false);
});

// --- 5. Print stylesheet & button -------------------------------------------

test("desk chrome marks sidebar, header, and mobile nav for print hide and DeskFrame uses print:block", () => {
  const source = readRepo("app/admin/desk-chrome.tsx");

  // Opening tags only — the aside also wraps an inner <nav> without print-hide.
  assert.match(source, /<aside\s+className="[^"]*\bdesk-chrome-print-hide\b[^"]*\bprint:hidden\b/);
  assert.match(source, /<header\s+className="[^"]*\bdesk-chrome-print-hide\b[^"]*\bprint:hidden\b/);
  assert.match(source, /<nav\s+className="[^"]*\bdesk-chrome-print-hide\b[^"]*\bprint:hidden\b[^"]*"\s+aria-label="Desk"/);

  const printHideOpens = source.match(/<(?:aside|header|nav)\s+className="[^"]*\bdesk-chrome-print-hide\b[^"]*"/g) ?? [];
  assert.equal(printHideOpens.length, 3, `expected 3 desk-chrome-print-hide opens, got ${printHideOpens.length}`);

  // DeskFrame root keeps full-width pack slip when printing (overrides lg:grid).
  assert.match(source, /className="[^"]*\bprint:block\b/);
  assert.match(source, /min-h-screen[^"]*\bprint:block\b|print:block[^"]*min-h-screen/);
});

test("globals.css hides desk-chrome-print-hide inside @media print", () => {
  const css = readRepo("app/globals.css");
  assert.match(css, /@media\s+print\s*\{[\s\S]*\.desk-chrome-print-hide\s*\{[\s\S]*display:\s*none\s*!important;/);
});

test("PrintPackSlipButton wires window.print and hides itself when printing", () => {
  const source = readRepo("components/admin/print-pack-slip.tsx");
  assert.match(source, /"use client"/);
  assert.match(source, /export function PrintPackSlipButton/);
  assert.match(source, /window\.print\s*\(/);
  assert.match(source, /print:hidden/);
  assert.match(source, /Print pack slip/);
});

// --- 6. Link wiring ---------------------------------------------------------

test("orders list and admin dashboard link order rows to /admin/orders/[id]", () => {
  const ordersPage = readRepo("app/admin/orders/page.tsx");
  const dashboard = readRepo("app/admin/page.tsx");

  assert.match(ordersPage, /href=\{`\/admin\/orders\/\$\{order\.id\}`\}/);
  assert.match(dashboard, /href=\{`\/admin\/orders\/\$\{order\.id\}`\}/);

  // Dashboard must not fall back to name-search for recent orders.
  assert.equal(/withQuery\(\s*["']\/admin\/orders["']\s*,\s*\{\s*q:\s*order\.full_name/.test(dashboard), false);
});
