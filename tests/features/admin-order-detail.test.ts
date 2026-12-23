// feature: admin-order-detail
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { after, afterEach, before, test } from "node:test";

type FeatureStubControl = {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

type FeatureTestBag = {
  __featureTest?: { supabase?: unknown };
  __featureStubControl?: FeatureStubControl;
};

const stubs = globalThis as typeof globalThis & FeatureTestBag;

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const ORDER_ID = "22222222-2222-4222-8222-222222222222";

let parseAdminOrderId: typeof import("../../app/admin/orders/detail.ts").parseAdminOrderId;
let adminOrderStatusLabel: typeof import("../../app/admin/orders/detail.ts").adminOrderStatusLabel;
let adminOrderPaymentLabel: typeof import("../../app/admin/orders/detail.ts").adminOrderPaymentLabel;
let adminOrderPhoneLabel: typeof import("../../app/admin/orders/detail.ts").adminOrderPhoneLabel;
let adminShipmentStatusLabel: typeof import("../../app/admin/orders/detail.ts").adminShipmentStatusLabel;
let getAdminOrderDetail: typeof import("../../app/admin/orders/detail.ts").getAdminOrderDetail;

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

async function enableStubs() {
  const control = stubs.__featureStubControl;
  assert.ok(control, "feature stub control missing; load tests/loaders/register.mjs");
  await control.enable();
}

async function disableStubs() {
  const control = stubs.__featureStubControl;
  if (control) {
    await control.disable();
  }
}

before(async () => {
  await enableStubs();
  const detail = await import("../../app/admin/orders/detail.ts");
  parseAdminOrderId = detail.parseAdminOrderId;
  adminOrderStatusLabel = detail.adminOrderStatusLabel;
  adminOrderPaymentLabel = detail.adminOrderPaymentLabel;
  adminOrderPhoneLabel = detail.adminOrderPhoneLabel;
  adminShipmentStatusLabel = detail.adminShipmentStatusLabel;
  getAdminOrderDetail = detail.getAdminOrderDetail;
});

afterEach(async () => {
  delete stubs.__featureTest;
  await enableStubs();
});

after(async () => {
  delete stubs.__featureTest;
  await disableStubs();
});

test("parseAdminOrderId accepts a UUID and rejects malformed strings", () => {
  assert.equal(parseAdminOrderId(ORDER_ID), ORDER_ID);
  assert.equal(parseAdminOrderId("not-a-uuid"), null);
  assert.equal(parseAdminOrderId(""), null);
  assert.equal(parseAdminOrderId("22222222-2222-4222-8222-22222222222"), null);
  assert.equal(parseAdminOrderId("22222222-2222-4222-8222-222222222222 "), null);
});

test("status, payment, phone, and shipment labels read for the pack slip", () => {
  assert.equal(adminOrderStatusLabel("placed"), "Placed");
  assert.equal(adminOrderStatusLabel("fulfilled"), "Fulfilled");
  assert.equal(adminOrderStatusLabel("expired"), "Expired");
  assert.equal(adminOrderPaymentLabel({ paymentStatus: "paid", awaitingRazorpay: false }), "Paid");
  assert.equal(adminOrderPaymentLabel({ paymentStatus: "unpaid", awaitingRazorpay: true }), "Unpaid, waiting for Razorpay");
  assert.equal(adminOrderPhoneLabel(null), "No phone");
  assert.equal(adminOrderPhoneLabel("9876543210"), "9876543210");
  assert.equal(adminShipmentStatusLabel(null), "None");
  assert.equal(adminShipmentStatusLabel(""), "None");
  assert.equal(adminShipmentStatusLabel("in_transit"), "In transit");
  assert.equal(adminShipmentStatusLabel("booked"), "Booked");
});

test("getAdminOrderDetail returns null for a malformed or unknown id", async () => {
  stubs.__featureTest = {
    supabase: {
      from() {
        throw new Error("query should not run for a malformed id");
      },
    },
  };
  assert.equal(await getAdminOrderDetail("not-a-uuid"), null);

  stubs.__featureTest = {
    supabase: {
      from() {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({ data: null, error: null }),
                };
              },
            };
          },
        };
      },
    },
  };
  assert.equal(await getAdminOrderDetail(ORDER_ID), null);
});

test("getAdminOrderDetail keeps distinct line ids when two items share name and price", async () => {
  stubs.__featureTest = {
    supabase: {
      from() {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: {
                      id: ORDER_ID,
                      status: "placed",
                      total_cents: 6400,
                      subtotal_cents: 6400,
                      shipping_cents: 0,
                      tax_cents: 0,
                      created_at: "2026-12-07T00:00:00Z",
                      email: "patron@example.test",
                      full_name: "Asha Verma",
                      line1: "14 Lotus Lane",
                      city: "Bengaluru",
                      region: "KA",
                      postal_code: "560001",
                      country: "IN",
                      phone: "9876543210",
                      payment_status: "paid",
                      razorpay_order_id: "order_1",
                      razorpay_payment_id: "pay_1",
                      order_items: [
                        {
                          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
                          name: "Kumkumadi Face Oil",
                          quantity: 1,
                          unit_price_cents: 3200,
                          products: null,
                        },
                        {
                          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
                          name: "Kumkumadi Face Oil",
                          quantity: 1,
                          unit_price_cents: 3200,
                          products: null,
                        },
                      ],
                      shipments: [],
                    },
                    error: null,
                  }),
                };
              },
            };
          },
        };
      },
    },
  };
  const order = await getAdminOrderDetail(ORDER_ID);
  assert.ok(order);
  assert.equal(order.items.length, 2);
  assert.equal(order.items[0]?.id, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  assert.equal(order.items[1]?.id, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
});

test("getAdminOrderDetail logs a query error and throws a generic message", async () => {
  stubs.__featureTest = {
    supabase: {
      from() {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: null,
                    error: { message: "permission denied for table orders" },
                  }),
                };
              },
            };
          },
        };
      },
    },
  };
  await assert.rejects(
    () => getAdminOrderDetail(ORDER_ID),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, "The order could not load.");
      assert.equal(error.message.includes("permission denied"), false);
      return true;
    },
  );
});

test("pack slip page uses requireAdmin and the cookie-session client, with no service role or mutations", () => {
  const page = readRepo("app/admin/orders/[id]/page.tsx");
  const detail = readRepo("app/admin/orders/detail.ts");
  assert.match(page, /requireAdmin\(\)/);
  assert.match(detail, /from "@\/lib\/supabase\/server"/);
  assert.doesNotMatch(page, /createServiceClient|supabase\/service/);
  assert.doesNotMatch(detail, /createServiceClient|supabase\/service/);
  assert.doesNotMatch(page, /\.insert\(|\.update\(|\.delete\(|\.upsert\(/);
  assert.doesNotMatch(detail, /\.insert\(|\.update\(|\.delete\(|\.upsert\(/);
  assert.match(page, /adminOrderPhoneLabel|Delivery/);
  assert.match(page, /Razorpay order/);
  assert.match(page, /Airway bill/);
  assert.match(page, /key=\{item\.id\}/);
  assert.match(detail, /order_items\(id, name, quantity, unit_price_cents/);
});

test("print CSS and desk chrome hide the rail and keep the slip full width", () => {
  const chrome = readRepo("app/admin/desk-chrome.tsx");
  const css = readRepo("app/globals.css");
  const page = readRepo("app/admin/orders/[id]/page.tsx");
  assert.match(chrome, /desk-chrome-print-hide/);
  assert.match(chrome, /print:hidden/);
  assert.match(chrome, /print:block/);
  assert.match(css, /@media print/);
  assert.match(css, /\.desk-chrome-print-hide/);
  assert.match(page, /admin-pack-slip/);
  assert.match(page, /print:hidden/);
});
