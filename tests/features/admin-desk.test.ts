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
  isCalendarDate,
  isPaidRevenueOrder,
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
import {
  DESK_PAGE_SIZE,
  deskPage,
  firstZodMessage,
  formulationSaveMessage,
  isUniqueViolation,
  listIsIncomplete,
  orderDeskSearchOr,
  orderSearchFields,
  orIlike,
  pageRange,
  seoSaveMessage,
} from "../../lib/desk-helpers.ts";
import { seoFormSchema } from "../../lib/validation.ts";
import { z } from "zod";

const today = new Date("2026-12-08T15:00:00.000Z");

test("isCalendarDate accepts real UTC days and rejects impossible or malformed strings", () => {
  assert.equal(isCalendarDate("2026-02-28"), true);
  assert.equal(isCalendarDate("2024-02-29"), true);
  assert.equal(isCalendarDate("2026-13-40"), false);
  assert.equal(isCalendarDate("2026-02-30"), false);
  assert.equal(isCalendarDate("2025-02-29"), false);
  assert.equal(isCalendarDate(""), false);
  assert.equal(isCalendarDate("2026-2-3"), false);
  assert.equal(isCalendarDate("abc"), false);
});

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

test("B4 triad: paid, unpaid, and cancelled seed each desk figure correctly", () => {
  const paid = { status: "fulfilled", payment_status: "paid", total_cents: 5000 };
  const unpaid = { status: "placed", payment_status: "unpaid", total_cents: 3000 };
  const cancelled = { status: "cancelled", payment_status: "unpaid", total_cents: 2000 };

  assert.deepEqual(dashboardFigures([paid, unpaid, cancelled]), {
    activeCount: 2,
    paidCount: 1,
    revenue: 5000,
    average: 5000,
    placed: 1,
    awaitingPayment: 1,
  });

  const sold = unitsSold(
    [
      { id: "paid", ...paid },
      { id: "unpaid", ...unpaid },
      { id: "cancelled", ...cancelled },
    ],
    [
      { product_id: "tea", quantity: 2, order_id: "paid" },
      { product_id: "tea", quantity: 3, order_id: "unpaid" },
      { product_id: "tea", quantity: 4, order_id: "cancelled" },
    ],
  );
  assert.equal(sold.get("tea"), 2);

  const stats = customerOrderStats([
    {
      user_id: "buyer",
      phone: "9000000001",
      created_at: "2026-12-08T10:00:00.000Z",
      ...paid,
    },
    {
      user_id: "buyer",
      phone: "9000000001",
      created_at: "2026-12-07T10:00:00.000Z",
      ...unpaid,
    },
    {
      user_id: "buyer",
      phone: "9000000001",
      created_at: "2026-12-06T10:00:00.000Z",
      ...cancelled,
    },
  ]);
  const row = stats.get("buyer");
  assert.equal(row?.orderCount, 2);
  assert.equal(row?.spentCents, 5000);
});

test("desk date window: from-only, to-only, both, inclusive edges, invalid input", () => {
  // from-only keeps the submitted from and defaults to today
  assert.deepEqual(dashboardRange({ from: "2026-12-01" }, today), {
    from: "2026-12-01",
    to: "2026-12-08",
  });
  // to-only keeps the submitted to and defaults from to thirty days ending today
  assert.deepEqual(dashboardRange({ to: "2026-12-03" }, today), {
    from: "2026-11-09",
    to: "2026-12-03",
  });
  // both ends honored
  assert.deepEqual(dashboardRange({ from: "2026-11-20", to: "2026-11-22" }, today), {
    from: "2026-11-20",
    to: "2026-11-22",
  });
  // inclusive same-day bounds (start of from day through end of to day)
  assert.deepEqual(windowBounds("2026-12-01", "2026-12-01"), {
    start: "2026-12-01T00:00:00.000Z",
    end: "2026-12-01T23:59:59.999Z",
  });
  assert.deepEqual(windowBounds("2026-12-01", "2026-12-03"), {
    start: "2026-12-01T00:00:00.000Z",
    end: "2026-12-03T23:59:59.999Z",
  });
  // invalid day strings (wrong shape) are treated as unset for that end; no throw
  assert.deepEqual(dashboardRange({ from: "12-01-2026", to: "not-a-day" }, today), {
    from: "2026-11-09",
    to: "2026-12-08",
  });
  assert.deepEqual(dashboardRange({ from: "", to: "yesterday" }, today), {
    from: "2026-11-09",
    to: "2026-12-08",
  });
  // Impossible calendar days (YYYY-MM-DD shape but not a real day) fall back to the default range
  const defaultRange = dashboardRange({}, today);
  assert.deepEqual(dashboardRange({ from: "2026-13-40", to: "2026-12-01" }, today), {
    from: defaultRange.from,
    to: "2026-12-01",
  });
  // valid from + impossible to: from kept, to falls back to today
  assert.deepEqual(dashboardRange({ from: "2026-12-01", to: "2026-13-40" }, today), {
    from: "2026-12-01",
    to: defaultRange.to,
  });
  assert.deepEqual(dashboardRange({ from: "2026-13-40" }, today), defaultRange);
  assert.deepEqual(dashboardRange({ to: "2026-13-40" }, today), defaultRange);
  assert.deepEqual(dashboardRange({ from: "2026-02-30" }, today), defaultRange);
  assert.deepEqual(dashboardRange({ to: "2026-02-30" }, today), defaultRange);
  assert.doesNotThrow(() => {
    const range = dashboardRange({ from: "2026-13-40" }, today);
    windowBounds(range.from, range.to);
  });
  assert.doesNotThrow(() => {
    const range = dashboardRange({ from: "2026-02-30" }, today);
    windowBounds(range.from, range.to);
  });
  assert.doesNotThrow(() => {
    const range = dashboardRange({ to: "2026-13-40" }, today);
    windowBounds(range.from, range.to);
  });
  assert.doesNotThrow(() => {
    const range = dashboardRange({ to: "2026-02-30" }, today);
    windowBounds(range.from, range.to);
  });
  // A real calendar day is kept as given
  assert.deepEqual(dashboardRange({ from: "2026-02-28", to: "2026-02-28" }, today), {
    from: "2026-02-28",
    to: "2026-02-28",
  });
  assert.equal(previousWindow("bad", "2026-12-01"), null);
  assert.equal(previousWindow("2026-12-01", "nope"), null);
  assert.doesNotThrow(() => dashboardRange({ from: "nope", to: "also-nope" }, today));
  assert.doesNotThrow(() => previousWindow("x", "y"));
});

test("orders packing fields and blocking shipment statuses match the desk rules", () => {
  assert.equal(
    matchesQuery("spice", ["Buyer Test", "buyer@earthhitta.test", "12 Spice Lane", "Kochi", "Kerala", "682001"]),
    true,
  );
  assert.equal(
    matchesQuery("682001", ["Buyer Test", "buyer@earthhitta.test", "12 Spice Lane", "Kochi", "Kerala", "682001"]),
    true,
  );
  assert.equal(
    matchesQuery("buyer@", ["Buyer Test", "buyer@earthhitta.test", "12 Spice Lane", "Kochi", "Kerala", "682001"]),
    true,
  );

  for (const status of ["in_transit", "delivered", "returned", "cancelled"]) {
    assert.equal(shipmentIsBlocking({ status, awb: null }), true);
    assert.equal(canCancelOrder({ status: "placed", payment_status: "unpaid" }, { status, awb: null }), false);
  }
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
  assert.equal(orderStatusParam("expired"), "");
  assert.equal(roleChangeAllowed("admin-id", "customer-id"), true);
  assert.equal(roleChangeAllowed("admin-id", "admin-id"), false);

  const orderId = "11111111-1111-4111-8111-111111111111";
  const orderFields = orderSearchFields(
    {
      id: orderId,
      full_name: "Buyer",
      email: "buyer@example.com",
      city: "Kochi",
      phone: "9000000001",
    },
    [{ name: "Mindful Herbal Tea" }],
  );
  assert.equal(matchesQuery(orderId, orderFields), true);
  assert.equal(matchesQuery("11111111-1111", orderFields), true);
  assert.equal(matchesQuery("Mindful", orderFields), true);
  assert.equal(matchesQuery("buyer@example.com", orderFields), true);
  assert.equal(matchesQuery("Kochi", orderFields), true);
  assert.equal(matchesQuery("9000000001", orderFields), true);
  assert.equal(matchesQuery("Buyer", orderFields), true);
  assert.doesNotThrow(() => matchesQuery("", orderFields));
  assert.doesNotThrow(() => matchesQuery("   ", orderFields));
  assert.doesNotThrow(() => matchesQuery("%_;,\"\n\t*", orderFields));
  assert.doesNotThrow(() => orIlike("id::text", "%_;,\""));
  assert.equal(matchesQuery("%_;,\"\n\t*", orderFields), false);
  assert.equal(deskPage(undefined), 1);
  assert.equal(deskPage("3"), 3);
  assert.equal(DESK_PAGE_SIZE, 100);
  assert.deepEqual(pageRange(1), { from: 0, to: 99 });
  assert.deepEqual(pageRange(2, 100), { from: 100, to: 199 });
  assert.equal(listIsIncomplete(250, 100, 1, 100), true);
  assert.equal(listIsIncomplete(50, 50, 1, 100), false);
  assert.equal(listIsIncomplete(null, 100, 1), true);
  assert.equal(listIsIncomplete(null, 99, 1), false);
  assert.equal(listIsIncomplete(150, 50, 2), true);
  assert.equal(listIsIncomplete(100, 100, 1), false);
  assert.equal(listIsIncomplete(101, 100, 1), true);
});

test("orderDeskSearchOr matches id_text fragments and tolerates garbage", () => {
  const orderId = "11111111-1111-4111-8111-111111111111";
  const fragment = orderId.slice(0, 8);
  const filter = orderDeskSearchOr(fragment, []);
  assert.match(filter, /id_text\.ilike\."%11111111%"/);
  assert.match(filter, /full_name\.ilike/);
  assert.match(filter, /email\.ilike/);
  assert.match(filter, /city\.ilike/);
  assert.match(filter, /phone\.ilike/);
  assert.doesNotMatch(filter, /id\.in\./);

  const withItems = orderDeskSearchOr("tea", [orderId, orderId, ""]);
  assert.match(withItems, new RegExp(`id\\.in\\.\\(${orderId}\\)`));

  assert.doesNotThrow(() => orderDeskSearchOr("%_;,\"\n\t*", []));
  const garbage = orderDeskSearchOr("%_;,\"\n\t*", []);
  assert.match(garbage, /id_text\.ilike/);
  assert.doesNotMatch(garbage, new RegExp(orderId));
});

test("isPaidRevenueOrder and dashboard figures count paid non-cancelled only", () => {
  assert.equal(isPaidRevenueOrder({ status: "placed", payment_status: "paid" }), true);
  assert.equal(isPaidRevenueOrder({ status: "fulfilled", payment_status: "paid" }), true);
  assert.equal(isPaidRevenueOrder({ status: "placed", payment_status: "unpaid" }), false);
  assert.equal(isPaidRevenueOrder({ status: "placed", payment_status: "failed" }), false);
  assert.equal(isPaidRevenueOrder({ status: "cancelled", payment_status: "paid" }), false);
  assert.equal(isPaidRevenueOrder({ status: "placed" }), false);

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
      { status: "placed", payment_status: "paid", total_cents: 4000 },
      { status: "placed", payment_status: "unpaid", total_cents: 7000 },
      { status: "placed", payment_status: "failed", total_cents: 3000 },
      { status: "cancelled", payment_status: "paid", total_cents: 9000 },
      { status: "fulfilled", payment_status: "paid", total_cents: 1000 },
    ]),
    { activeCount: 4, paidCount: 2, revenue: 5000, average: 2500, placed: 3, awaitingPayment: 2 },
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

test("low stock includes the threshold, paid-only units and spend, and a search path starts with /", () => {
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
      { id: "paid", status: "placed", payment_status: "paid" },
      { id: "unpaid", status: "placed", payment_status: "unpaid" },
      { id: "failed", status: "placed", payment_status: "failed" },
      { id: "void", status: "cancelled", payment_status: "paid" },
    ],
    [
      { product_id: "tea", quantity: 2, order_id: "paid" },
      { product_id: "tea", quantity: 4, order_id: "unpaid" },
      { product_id: "tea", quantity: 3, order_id: "failed" },
      { product_id: "tea", quantity: 5, order_id: "void" },
      { product_id: null, quantity: 1, order_id: "paid" },
    ],
  );
  assert.equal(sold.get("tea"), 2);
  assert.equal(sold.has("oil"), false);

  const stats = customerOrderStats([
    {
      user_id: "a",
      phone: "1111111111",
      created_at: "2026-12-02T00:00:00.000Z",
      status: "placed",
      payment_status: "paid",
      total_cents: 4000,
    },
    {
      user_id: "a",
      phone: "2222222222",
      created_at: "2026-12-08T00:00:00.000Z",
      status: "cancelled",
      payment_status: "paid",
      total_cents: 8000,
    },
    {
      user_id: "a",
      phone: "3333333333",
      created_at: "2026-12-07T00:00:00.000Z",
      status: "placed",
      payment_status: "unpaid",
      total_cents: 5000,
    },
    {
      user_id: "b",
      phone: "   ",
      created_at: "2026-12-01T00:00:00.000Z",
      status: "fulfilled",
      payment_status: "failed",
      total_cents: 3200,
    },
  ]);
  const first = stats.get("a");
  assert.equal(first?.phone, "2222222222");
  assert.equal(first?.lastOrder, "2026-12-08");
  assert.equal(first?.orderCount, 2);
  assert.equal(first?.spentCents, 4000);
  assert.equal(customerPhoneLabel(first), "2222222222");
  assert.equal(customerPhoneLabel(stats.get("b")), "No phone");
  assert.equal(stats.get("b")?.spentCents, 0);
  assert.equal(customerPhoneLabel(undefined), "No order");

  assert.equal(seoFormSchema.safeParse({ path: "/shop", title: "Shop", description: "Published formulations." }).success, true);
  assert.equal(seoFormSchema.safeParse({ path: "shop", title: "Shop", description: "Published formulations." }).success, false);
  assert.equal(
    seoFormSchema.safeParse({ path: `/${"a".repeat(120)}`, title: "Shop", description: "Published formulations." }).success,
    false,
  );

  const zodFail = z.object({ path: z.string().startsWith("/") }).safeParse({ path: "shop" });
  assert.equal(zodFail.success, false);
  if (!zodFail.success) {
    assert.match(firstZodMessage(zodFail.error, "fallback"), /start/i);
  }
  assert.equal(isUniqueViolation({ code: "23505" }), true);
  assert.equal(isUniqueViolation({ code: "23503" }), false);
  assert.equal(
    formulationSaveMessage({ code: "23505" }),
    "The formulation could not be saved. The slug may already exist.",
  );
  assert.equal(formulationSaveMessage({ code: "42501" }), "The formulation could not be saved.");
  assert.equal(seoSaveMessage({ code: "23505" }), "That path already exists.");
  assert.equal(seoSaveMessage({ code: "42501" }), "The search entry could not be saved.");
  assert.doesNotMatch(seoSaveMessage({ code: "23505" }), /constraint|stack|23505|unique/i);
});
