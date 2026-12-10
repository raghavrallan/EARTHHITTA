// feature: admin-desk
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  atOrUnderStock,
  canCancelOrder,
  canFulfillOrder,
  canQueueShipment,
  customerOrderStats,
  customerPhoneLabel,
  dashboardFigures,
  dashboardRange,
  journalPublishedAt,
  mapOrderActionError,
  matchesQuery,
  orderActionNotice,
  orderStatusParam,
  previousWindow,
  roleChangeAllowed,
  shipmentDeskLabel,
  shipmentIsBlocking,
  unitsSold,
  windowBounds,
  withQuery,
} from "../../app/admin/desk.ts";
import { seoFormSchema } from "../../lib/validation.ts";

const today = new Date("2026-12-08T15:00:00.000Z");

test("desk search is case-insensitive, and blank search matches every row", () => {
  assert.equal(matchesQuery(undefined, ["Mindful Herbal Tea"]), true);
  assert.equal(matchesQuery("   ", ["Mindful Herbal Tea"]), true);
  assert.equal(matchesQuery("TEA", ["Mindful Herbal Tea", null]), true);
  assert.equal(matchesQuery("oil", [null, undefined, ""]), false);
  assert.equal(withQuery("/admin/orders", { status: "placed", q: "" }), "/admin/orders?status=placed");
  assert.equal(withQuery("/admin", {}), "/admin");
  assert.equal(orderStatusParam("placed"), "placed");
  assert.equal(orderStatusParam("fulfilled"), "fulfilled");
  assert.equal(orderStatusParam("cancelled"), "cancelled");
  assert.equal(orderStatusParam("shipped"), "");
  assert.equal(orderStatusParam(undefined), "");
  assert.equal(roleChangeAllowed("admin-id", "customer-id"), true);
  assert.equal(roleChangeAllowed("admin-id", "admin-id"), false);
});

test("dashboard money counts paid non-cancelled only; order counts stay non-cancelled checkouts", () => {
  assert.deepEqual(dashboardRange({}, today), { from: "2026-11-09", to: "2026-12-08" });
  assert.deepEqual(dashboardRange({ from: "nope", to: "2026-12-01" }, today), {
    from: "2026-11-09",
    to: "2026-12-01",
  });
  assert.deepEqual(dashboardRange({ from: "2026-12-01", to: "2026-12-03" }, today), {
    from: "2026-12-01",
    to: "2026-12-03",
  });
  assert.deepEqual(windowBounds("2026-12-08", "2026-12-08"), {
    start: "2026-12-08T00:00:00.000Z",
    end: "2026-12-08T23:59:59.999Z",
  });
  assert.deepEqual(previousWindow("2026-12-01", "2026-12-03"), { from: "2026-11-28", to: "2026-11-30" });
  assert.deepEqual(previousWindow("2026-12-01", "2026-12-01"), { from: "2026-11-30", to: "2026-11-30" });
  assert.equal(previousWindow("2026-12-08", "2026-12-01"), null);

  assert.deepEqual(
    dashboardFigures([
      { status: "placed", payment_status: "unpaid", total_cents: 4000 },
      { status: "cancelled", payment_status: "paid", total_cents: 9000 },
      { status: "fulfilled", payment_status: "paid", total_cents: 1000 },
      { status: "expired", payment_status: "unpaid", total_cents: 5000 },
    ]),
    { activeCount: 3, paidCount: 1, revenue: 1000, average: 1000, placed: 1, awaitingPayment: 1 },
  );
  assert.deepEqual(dashboardFigures([]), {
    activeCount: 0,
    paidCount: 0,
    revenue: 0,
    average: 0,
    placed: 0,
    awaitingPayment: 0,
  });
});

test("units sold and spend are paid-only; order counts stay non-cancelled; cancel visibility matches option b", () => {
  assert.deepEqual(
    atOrUnderStock(
      [
        { name: "Tea", stock: 8 },
        { name: "Oil", stock: 9 },
      ],
      8,
    ).map((product) => product.name),
    ["Tea"],
  );

  const sold = unitsSold(
    [
      { id: "open", status: "placed", payment_status: "unpaid" },
      { id: "paid", status: "fulfilled", payment_status: "paid" },
      { id: "void", status: "cancelled", payment_status: "paid" },
      { id: "expired", status: "expired", payment_status: "unpaid" },
    ],
    [
      { product_id: "tea", quantity: 2, order_id: "open" },
      { product_id: "tea", quantity: 3, order_id: "paid" },
      { product_id: "tea", quantity: 5, order_id: "void" },
      { product_id: "tea", quantity: 4, order_id: "expired" },
      { product_id: null, quantity: 1, order_id: "paid" },
    ],
  );
  assert.equal(sold.get("tea"), 3);
  assert.equal(sold.has("oil"), false);

  const stats = customerOrderStats([
    {
      user_id: "a",
      phone: "1111111111",
      created_at: "2026-12-02T00:00:00.000Z",
      status: "placed",
      payment_status: "unpaid",
      total_cents: 4000,
    },
    {
      user_id: "a",
      phone: "2222222222",
      created_at: "2026-12-08T00:00:00.000Z",
      status: "cancelled",
      payment_status: "unpaid",
      total_cents: 8000,
    },
    {
      user_id: "a",
      phone: "3333333333",
      created_at: "2026-12-07T00:00:00.000Z",
      status: "fulfilled",
      payment_status: "paid",
      total_cents: 2500,
    },
    {
      user_id: "b",
      phone: "   ",
      created_at: "2026-12-01T00:00:00.000Z",
      status: "fulfilled",
      payment_status: "paid",
      total_cents: 3200,
    },
  ]);
  const first = stats.get("a");
  assert.equal(first?.phone, "2222222222");
  assert.equal(first?.lastOrder, "2026-12-08");
  assert.equal(first?.orderCount, 2);
  assert.equal(first?.spentCents, 2500);
  assert.equal(customerPhoneLabel(first), "2222222222");
  assert.equal(customerPhoneLabel(stats.get("b")), "No phone");
  assert.equal(customerPhoneLabel(undefined), "No order");

  assert.equal(canFulfillOrder({ status: "placed", payment_status: "paid" }), true);
  assert.equal(canFulfillOrder({ status: "placed", payment_status: "unpaid" }), false);
  assert.equal(canFulfillOrder({ status: "fulfilled", payment_status: "paid" }), false);

  assert.equal(canCancelOrder({ status: "placed", payment_status: "unpaid" }, null), true);
  assert.equal(
    canCancelOrder({ status: "placed", payment_status: "unpaid" }, { status: "queued", awb: null }),
    true,
  );
  assert.equal(
    canCancelOrder({ status: "placed", payment_status: "unpaid" }, { status: "failed", awb: null }),
    true,
  );
  assert.equal(
    canCancelOrder({ status: "placed", payment_status: "unpaid" }, { status: "booked", awb: null }),
    false,
  );
  assert.equal(
    canCancelOrder({ status: "placed", payment_status: "unpaid" }, { status: "queued", awb: "AWB1" }),
    false,
  );
  assert.equal(
    canCancelOrder({ status: "placed", payment_status: "paid" }, { status: "queued", awb: null }),
    false,
  );
  assert.equal(canCancelOrder({ status: "placed", payment_status: "paid" }, null), false);

  assert.equal(shipmentIsBlocking({ status: "queued", awb: null }), false);
  assert.equal(shipmentIsBlocking({ status: "failed", awb: null }), false);
  assert.equal(shipmentIsBlocking({ status: "booked", awb: null }), true);
  assert.equal(shipmentDeskLabel(null), "None");
  assert.equal(shipmentDeskLabel({ status: "queued", awb: null }), "Queued");
  assert.equal(shipmentDeskLabel({ status: "queued", awb: "SR123" }), "SR123");

  assert.equal(canQueueShipment({ status: "placed", payment_status: "paid" }), true);
  assert.equal(canQueueShipment({ status: "placed", payment_status: "unpaid" }), false);
  assert.equal(canQueueShipment({ status: "fulfilled", payment_status: "paid" }), false);
  assert.equal(canQueueShipment({ status: "cancelled", payment_status: "unpaid" }), false);
  assert.equal(canQueueShipment({ status: "expired", payment_status: "unpaid" }), false);

  assert.equal(
    mapOrderActionError("Only a paid order can be fulfilled. Payment status is unpaid."),
    "Only a paid placed order can be fulfilled.",
  );
  assert.equal(
    mapOrderActionError("This order is paid and cannot be cancelled. Contact support for a refund."),
    "Paid orders cannot be cancelled from the desk.",
  );
  assert.equal(
    mapOrderActionError("This order has a shipment and cannot be cancelled. Contact support."),
    "This order has a courier shipment and cannot be cancelled.",
  );
  assert.equal(mapOrderActionError("relation does not exist"), "The order could not be updated.");
  assert.equal(orderActionNotice("/admin/orders", "Order fulfilled."), "/admin/orders?notice=Order%20fulfilled.");

  assert.equal(
    journalPublishedAt({
      published: true,
      wasPublished: false,
      previousPublishedAt: null,
      nowIso: "2026-12-10T00:00:00.000Z",
    }),
    "2026-12-10T00:00:00.000Z",
  );
  assert.equal(
    journalPublishedAt({
      published: true,
      wasPublished: true,
      previousPublishedAt: "2026-12-06T21:44:45.000Z",
      nowIso: "2026-12-10T00:00:00.000Z",
    }),
    "2026-12-06T21:44:45.000Z",
  );
  assert.equal(
    journalPublishedAt({
      published: false,
      wasPublished: true,
      previousPublishedAt: "2026-12-06T21:44:45.000Z",
      nowIso: "2026-12-10T00:00:00.000Z",
    }),
    null,
  );

  assert.equal(seoFormSchema.safeParse({ path: "/shop", title: "Shop", description: "Published formulations." }).success, true);
  assert.equal(seoFormSchema.safeParse({ path: "shop", title: "Shop", description: "Published formulations." }).success, false);
  assert.equal(
    seoFormSchema.safeParse({ path: `/${"a".repeat(120)}`, title: "Shop", description: "Published formulations." }).success,
    false,
  );
});
