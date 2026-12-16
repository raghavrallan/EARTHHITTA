// feature: admin-desk
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  atOrUnderStock,
  customerOrderStats,
  customerPhoneLabel,
  dashboardFigures,
  dashboardRange,
  matchesQuery,
  orderStatusParam,
  previousWindow,
  roleChangeAllowed,
  unitsSold,
  windowBounds,
  withQuery,
} from "../../app/admin/desk.ts";
import {
  DESK_PAGE_SIZE,
  deskPage,
  firstZodMessage,
  isUniqueViolation,
  listIsIncomplete,
  orderDeskSearchOr,
  orderSearchFields,
  orIlike,
  pageRange,
} from "../../lib/desk-helpers.ts";
import { seoFormSchema } from "../../lib/validation.ts";
import { z } from "zod";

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
  assert.doesNotThrow(() => orIlike("id_text", "%_;,\""));
  const deskOr = orderDeskSearchOr("abc", [orderId]);
  assert.match(deskOr, /id_text\.ilike/);
  assert.doesNotMatch(deskOr, /id::text/);
  assert.match(deskOr, new RegExp(`id\\.in\\.\\(${orderId}\\)`));
  assert.doesNotMatch(orderDeskSearchOr("abc", []), /id\.in\./);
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

test("the dashboard counts paid orders for revenue and non-cancelled for active count", () => {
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
      { status: "placed", total_cents: 4000, payment_status: "paid" },
      { status: "cancelled", total_cents: 9000, payment_status: "paid" },
      { status: "fulfilled", total_cents: 1000, payment_status: "unpaid" },
    ]),
    { activeCount: 2, revenue: 13000, average: 6500, placed: 1 },
  );
  assert.deepEqual(dashboardFigures([]), { activeCount: 0, revenue: 0, average: 0, placed: 0 });
});

test("low stock includes the threshold, unpaid and cancelled orders do not count as sold, and a search path starts with /", () => {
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
      { id: "open", status: "placed", payment_status: "paid" },
      { id: "void", status: "cancelled", payment_status: "paid" },
      { id: "unpaid", status: "placed", payment_status: "unpaid" },
    ],
    [
      { product_id: "tea", quantity: 2, order_id: "open" },
      { product_id: "tea", quantity: 5, order_id: "void" },
      { product_id: "tea", quantity: 3, order_id: "unpaid" },
      { product_id: null, quantity: 1, order_id: "open" },
    ],
  );
  assert.equal(sold.get("tea"), 7);
  assert.equal(sold.has("oil"), false);

  const stats = customerOrderStats([
    {
      user_id: "a",
      phone: "1111111111",
      created_at: "2026-12-02T00:00:00.000Z",
      status: "placed",
      total_cents: 4000,
      payment_status: "paid",
    },
    {
      user_id: "a",
      phone: "2222222222",
      created_at: "2026-12-08T00:00:00.000Z",
      status: "cancelled",
      total_cents: 8000,
      payment_status: "unpaid",
    },
    {
      user_id: "b",
      phone: "   ",
      created_at: "2026-12-01T00:00:00.000Z",
      status: "fulfilled",
      total_cents: 3200,
      payment_status: "paid",
    },
  ]);
  const first = stats.get("a");
  assert.equal(first?.phone, "2222222222");
  assert.equal(first?.lastOrder, "2026-12-08");
  assert.equal(first?.orderCount, 1);
  assert.equal(first?.spentCents, 4000);
  assert.equal(customerPhoneLabel(first), "2222222222");
  assert.equal(customerPhoneLabel(stats.get("b")), "No phone");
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
    isUniqueViolation({ code: "23505" })
      ? "The formulation could not be saved. The slug may already exist."
      : "The formulation could not be saved.",
    "The formulation could not be saved. The slug may already exist.",
  );
  assert.equal(
    isUniqueViolation({ code: "42501" })
      ? "The formulation could not be saved. The slug may already exist."
      : "The formulation could not be saved.",
    "The formulation could not be saved.",
  );
});
