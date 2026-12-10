// feature: admin-desk
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  atOrUnderStock,
  csvEscape,
  csvNeedsFormulaGuard,
  customerOrderStats,
  customerPhoneLabel,
  dashboardFigures,
  dashboardRange,
  dayParam,
  filterByStock,
  matchesQuery,
  orderQueryFields,
  orderStatusParam,
  ordersCsv,
  ordersDateWindow,
  parseDeskSearchQ,
  parseOrdersDeskQuery,
  previousWindow,
  roleChangeAllowed,
  stockFilterParam,
  unitsSold,
  windowBounds,
  withQuery,
} from "../../app/admin/desk.ts";
import { seoFormSchema } from "../../lib/validation.ts";

const today = new Date("2026-12-08T15:00:00.000Z");

const deskListHeader = "Date,Name,City,Phone,Items,Total,Payment,Status,Airway bill";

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
  assert.equal(
    matchesQuery(
      "ab12",
      orderQueryFields(
        { id: "ab12cd34-0000-0000-0000-000000000001", full_name: "Ada", email: "a@b.c", city: "Goa", phone: null },
        ["Tea"],
      ),
    ),
    true,
  );
});

test("stock=low keeps at-or-under-threshold rows and ignores other stock params", () => {
  assert.equal(stockFilterParam("low"), "low");
  assert.equal(stockFilterParam("high"), "");
  assert.equal(stockFilterParam(undefined), "");
  const catalog = [
    { name: "Tea", stock: 8 },
    { name: "Oil", stock: 9 },
    { name: "Balm", stock: 2 },
  ];
  assert.deepEqual(
    filterByStock(catalog, "low", 8).map((product) => product.name),
    ["Tea", "Balm"],
  );
  assert.deepEqual(
    filterByStock(catalog, "", 8).map((product) => product.name),
    ["Tea", "Oil", "Balm"],
  );
});

test("low-stock edges keep stock 0 and the threshold, and drop stock above the threshold", () => {
  const threshold = 5;
  const catalog = [
    { name: "Empty", stock: 0 },
    { name: "At", stock: 5 },
    { name: "Above", stock: 6 },
  ];
  assert.deepEqual(
    atOrUnderStock(catalog, threshold).map((product) => product.name),
    ["Empty", "At"],
  );
  assert.deepEqual(
    filterByStock(catalog, "low", threshold).map((product) => product.name),
    ["Empty", "At"],
  );
  assert.equal(atOrUnderStock([{ name: "Above", stock: 6 }], threshold).length, 0);
});

test("orders date window needs both valid days; blank means the full packing list", () => {
  assert.equal(dayParam("2026-12-01"), "2026-12-01");
  assert.equal(dayParam("nope"), undefined);
  assert.equal(dayParam(undefined), undefined);
  assert.equal(ordersDateWindow({}), null);
  assert.equal(ordersDateWindow({ from: "nope", to: "also-no" }), null);
  assert.equal(ordersDateWindow({ from: "2026-12-01", to: "bad" }), null);
  assert.equal(ordersDateWindow({ from: "2026-12-08", to: "2026-12-01" }), null);
  assert.deepEqual(ordersDateWindow({ from: "2026-12-01", to: "2026-12-01" }), {
    from: "2026-12-01",
    to: "2026-12-01",
  });

  const fixtures = [
    { id: "a", created_at: "2026-12-01T12:00:00.000Z" },
    { id: "b", created_at: "2026-12-02T12:00:00.000Z" },
    { id: "c", created_at: "2026-12-03T12:00:00.000Z" },
  ];
  const window = ordersDateWindow({ from: "2026-12-02", to: "2026-12-02" });
  assert.ok(window);
  const { start, end } = windowBounds(window.from, window.to);
  assert.deepEqual(
    fixtures.filter((row) => row.created_at >= start && row.created_at <= end).map((row) => row.id),
    ["b"],
  );
  assert.equal(ordersDateWindow({ from: "", to: "" }), null);
  assert.equal(fixtures.length, 3);
});

test("orders CSV includes the header, escapes fields, and keeps unpaid rows from the filtered set", () => {
  assert.equal(csvEscape('Tea, "mint"'), '"Tea, ""mint"""');
  assert.equal(csvEscape("line\nbreak"), '"line\nbreak"');
  assert.equal(csvEscape("=CMD()"), '"\'=CMD()"');
  assert.equal(csvEscape("+1"), '"\'+1"');
  assert.equal(csvEscape("-1"), '"\'-1"');
  assert.equal(csvEscape("@sum"), '"\'@sum"');
  const csv = ordersCsv([
    {
      created_at: "2026-12-02T10:00:00.000Z",
      full_name: "Ada, Botanist",
      phone: "9876543210",
      city: "Panaji",
      items: "Mindful Herbal Tea × 2",
      total_cents: 4500,
      payment_status: "unpaid",
      status: "placed",
      awb: null,
    },
    {
      created_at: "2026-12-03T10:00:00.000Z",
      full_name: "Bea",
      phone: null,
      city: "Mapusa",
      items: "Oil × 1",
      total_cents: 19900,
      payment_status: "paid",
      status: "fulfilled",
      awb: "AWB123",
    },
  ]);
  assert.ok(csv.startsWith(`${deskListHeader}\n`));
  assert.ok(csv.includes("unpaid"));
  assert.ok(csv.includes('"Ada, Botanist"'));
  assert.ok(csv.includes("45.00"));
  assert.ok(csv.includes("199.00"));
  assert.ok(csv.includes("AWB123"));
  assert.ok(!csv.includes("@example.com"));
  assert.equal(csv.split("\n").filter(Boolean).length, 3);
});

test("csvEscape prefixes cells that start with = + - @ tab or CR so spreadsheets do not run formulas", () => {
  for (const danger of ["=", "+", "-", "@", "\t", "\r"]) {
    assert.equal(csvNeedsFormulaGuard(`${danger}CMD()`), true);
    const raw = `${danger}CMD()`;
    const escaped = csvEscape(raw);
    const cell = escaped.startsWith('"') && escaped.endsWith('"') ? escaped.slice(1, -1).replaceAll('""', '"') : escaped;
    assert.ok(
      cell.startsWith("'"),
      `expected a leading apostrophe for ${JSON.stringify(raw)}, got ${JSON.stringify(escaped)}`,
    );
    assert.equal(cell.slice(1), raw);
  }
  assert.equal(csvNeedsFormulaGuard("Tea"), false);
  assert.equal(csvEscape("Tea"), "Tea");
  assert.equal(csvEscape("12 Spice Lane"), "12 Spice Lane");
});

test("orders CSV matches the desk list columns and does not add email or address PII", () => {
  const deskVisibleHeaders = deskListHeader.split(",");
  const csv = ordersCsv([
    {
      created_at: "2026-12-02T10:00:00.000Z",
      full_name: "Ada",
      phone: "9876543210",
      city: "Kochi",
      items: "Tea × 1",
      total_cents: 3200,
      payment_status: "unpaid",
      status: "placed",
      awb: null,
    },
  ]);
  const header = csv.split("\n")[0];
  assert.equal(header, deskListHeader);
  assert.deepEqual(header.split(","), deskVisibleHeaders);
  assert.equal(csv.includes("user_id"), false);
  assert.equal(csv.includes("payment_id"), false);
  assert.equal(csv.includes("idempotency"), false);
  assert.equal(csv.includes("Email"), false);
  assert.equal(csv.includes("Street"), false);
  assert.equal(csv.includes("Postal"), false);
  assert.equal(csv.includes("@"), false);
});

test("desk search zod parsing returns a clean query for empty, long, and special input", () => {
  assert.equal(parseDeskSearchQ(undefined), "");
  assert.equal(parseDeskSearchQ(null), "");
  assert.equal(parseDeskSearchQ("   "), "");
  assert.equal(parseDeskSearchQ("Ada"), "Ada");
  assert.equal(parseDeskSearchQ("  Ada  "), "Ada");
  assert.equal(parseDeskSearchQ("a".repeat(500)), "");
  assert.equal(parseDeskSearchQ("%"), "%");
  assert.equal(parseDeskSearchQ("_"), "_");
  assert.equal(parseDeskSearchQ("'"), "'");
  assert.equal(parseDeskSearchQ("\\"), "\\");

  const fields = ["ab12cd34-0000-0000-0000-000000000001", "Ada O'Neil", "ada@example.com", "Panaji"];
  for (const q of ["", "   ", "%", "_", "'", "\\", "Ada%", "O'Neil", "a".repeat(500), "%_\\'"]) {
    assert.doesNotThrow(() => matchesQuery(q, fields));
    assert.doesNotThrow(() => parseOrdersDeskQuery({ q, status: "nope", from: "bad", to: "also" }));
    assert.equal(typeof matchesQuery(q, fields), "boolean");
  }
  assert.equal(matchesQuery("%", fields), false);
  assert.equal(matchesQuery("_", fields), false);
  assert.equal(matchesQuery("\\", fields), false);
  assert.equal(matchesQuery("O'Neil", fields), true);
  assert.equal(matchesQuery("   ", fields), true);
  assert.equal(matchesQuery("a".repeat(500), fields), true);

  assert.deepEqual(parseOrdersDeskQuery({ q: "  tea  ", status: "placed", from: "2026-12-01", to: "2026-12-02" }), {
    q: "tea",
    status: "placed",
    from: "2026-12-01",
    to: "2026-12-02",
  });
  assert.deepEqual(parseOrdersDeskQuery({ q: "a".repeat(500), status: "shipped", from: "nope", to: "nope" }), {
    q: "",
    status: "",
    from: undefined,
    to: undefined,
  });
});

test("the dashboard counts non-cancelled orders inside the selected dates", () => {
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
      { status: "placed", total_cents: 4000 },
      { status: "cancelled", total_cents: 9000 },
      { status: "fulfilled", total_cents: 1000 },
    ]),
    { activeCount: 2, revenue: 5000, average: 2500, placed: 1 },
  );
  assert.deepEqual(dashboardFigures([]), { activeCount: 0, revenue: 0, average: 0, placed: 0 });
});

test("low stock includes the threshold, cancelled orders do not count as sold, and a search path starts with /", () => {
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
      { id: "open", status: "placed" },
      { id: "void", status: "cancelled" },
    ],
    [
      { product_id: "tea", quantity: 2, order_id: "open" },
      { product_id: "tea", quantity: 5, order_id: "void" },
      { product_id: null, quantity: 1, order_id: "open" },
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
      total_cents: 4000,
    },
    {
      user_id: "a",
      phone: "2222222222",
      created_at: "2026-12-08T00:00:00.000Z",
      status: "cancelled",
      total_cents: 8000,
    },
    {
      user_id: "b",
      phone: "   ",
      created_at: "2026-12-01T00:00:00.000Z",
      status: "fulfilled",
      total_cents: 3200,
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
});
