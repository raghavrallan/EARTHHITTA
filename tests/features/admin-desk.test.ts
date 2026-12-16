// feature: admin-desk
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyOrdersDateWindow,
  atOrUnderStock,
  chunkIds,
  csvEscape,
  csvNeedsFormulaGuard,
  customerOrderStats,
  customerPhoneLabel,
  dashboardFigures,
  dashboardRange,
  dayParam,
  DESK_PAGE_SIZE,
  fetchAllRows,
  filterByStock,
  isCalendarDate,
  matchesQuery,
  orderQueryFields,
  orderStatusParam,
  ordersCsv,
  ordersDateIsoBounds,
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

const packCsvHeader =
  "Date,Name,Email,Phone,Street,City,Region,Postal code,Items,Total,Payment,Status,Airway bill";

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

test("orders date window keeps each valid end; both blank means no limit", () => {
  assert.equal(dayParam("2026-12-01"), "2026-12-01");
  assert.equal(dayParam("nope"), undefined);
  assert.equal(dayParam(undefined), undefined);

  assert.doesNotThrow(() => ordersDateWindow({}));
  assert.equal(ordersDateWindow({}), null);
  assert.doesNotThrow(() => ordersDateWindow({ from: "", to: "" }));
  assert.equal(ordersDateWindow({ from: "", to: "" }), null);

  assert.doesNotThrow(() => ordersDateWindow({ from: "2026-12-02" }));
  assert.deepEqual(ordersDateWindow({ from: "2026-12-02" }), { from: "2026-12-02" });
  assert.doesNotThrow(() => ordersDateWindow({ from: "2026-12-02", to: "" }));
  assert.deepEqual(ordersDateWindow({ from: "2026-12-02", to: "" }), { from: "2026-12-02" });

  assert.doesNotThrow(() => ordersDateWindow({ to: "2026-12-02" }));
  assert.deepEqual(ordersDateWindow({ to: "2026-12-02" }), { to: "2026-12-02" });
  assert.doesNotThrow(() => ordersDateWindow({ from: "", to: "2026-12-02" }));
  assert.deepEqual(ordersDateWindow({ from: "", to: "2026-12-02" }), { to: "2026-12-02" });
  assert.deepEqual(ordersDateIsoBounds({ to: "2026-12-02" }), {
    end: "2026-12-02T23:59:59.999Z",
  });

  assert.deepEqual(ordersDateWindow({ from: "2026-12-08", to: "2026-12-01" }), {
    from: "2026-12-01",
    to: "2026-12-08",
  });
  assert.deepEqual(ordersDateWindow({ from: "2026-12-01", to: "2026-12-01" }), {
    from: "2026-12-01",
    to: "2026-12-01",
  });
  assert.deepEqual(ordersDateIsoBounds({ from: "2026-12-01", to: "2026-12-01" }), {
    start: "2026-12-01T00:00:00.000Z",
    end: "2026-12-01T23:59:59.999Z",
  });

  assert.doesNotThrow(() => ordersDateWindow({ from: "2026-12-01", to: "2026-02-30" }));
  assert.deepEqual(ordersDateWindow({ from: "2026-12-01", to: "2026-02-30" }), { from: "2026-12-01" });
  assert.doesNotThrow(() => ordersDateWindow({ from: "2026-13-40", to: "2026-12-02" }));
  assert.deepEqual(ordersDateWindow({ from: "2026-13-40", to: "2026-12-02" }), { to: "2026-12-02" });
  assert.doesNotThrow(() => ordersDateWindow({ from: "2026-12-01", to: "nope" }));
  assert.deepEqual(ordersDateWindow({ from: "2026-12-01", to: "nope" }), { from: "2026-12-01" });
  assert.doesNotThrow(() => ordersDateWindow({ from: "nope", to: "also-no" }));
  assert.equal(ordersDateWindow({ from: "nope", to: "also-no" }), null);
  assert.doesNotThrow(() => ordersDateWindow({ from: "2026-02-30", to: "2026-13-40" }));
  assert.equal(ordersDateWindow({ from: "2026-02-30", to: "2026-13-40" }), null);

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
  const fromOnly = ordersDateWindow({ from: "2026-12-02" });
  assert.ok(fromOnly);
  const fromBounds = ordersDateIsoBounds(fromOnly);
  assert.deepEqual(
    fixtures
      .filter((row) => fromBounds.start === undefined || row.created_at >= fromBounds.start)
      .filter((row) => fromBounds.end === undefined || row.created_at <= fromBounds.end)
      .map((row) => row.id),
    ["b", "c"],
  );
  const toOnly = ordersDateWindow({ to: "2026-12-02" });
  assert.ok(toOnly);
  const toBounds = ordersDateIsoBounds(toOnly);
  assert.equal(toBounds.end, "2026-12-02T23:59:59.999Z");
  assert.deepEqual(
    fixtures
      .filter((row) => toBounds.start === undefined || row.created_at >= toBounds.start)
      .filter((row) => toBounds.end === undefined || row.created_at <= toBounds.end)
      .map((row) => row.id),
    ["a", "b"],
  );
  assert.equal(fixtures.length, 3);
});

test("isCalendarDate accepts real YYYY-MM-DD days and rejects impossible or non-day shapes", () => {
  assert.equal(isCalendarDate("2026-02-28"), true);
  assert.equal(isCalendarDate("2024-02-29"), true);
  assert.equal(isCalendarDate("2026-02-30"), false);
  assert.equal(isCalendarDate("2025-02-29"), false);
  assert.equal(isCalendarDate("2026-13-40"), false);
  assert.equal(isCalendarDate(""), false);
  assert.equal(isCalendarDate("2026-2-3"), false);
  assert.equal(isCalendarDate("abc"), false);
  assert.equal(isCalendarDate("2026-02-28T00:00"), false);
});

test("applyOrdersDateWindow applies only the ends that exist on a shared query builder", () => {
  type Call = { method: "gte" | "lte"; column: string; value: string };
  function fakeQuery() {
    const calls: Call[] = [];
    const query = {
      calls,
      gte(column: "created_at", value: string) {
        calls.push({ method: "gte", column, value });
        return query;
      },
      lte(column: "created_at", value: string) {
        calls.push({ method: "lte", column, value });
        return query;
      },
    };
    return query;
  }

  const fromOnly = fakeQuery();
  applyOrdersDateWindow(fromOnly, { from: "2026-12-02" });
  assert.deepEqual(fromOnly.calls, [
    { method: "gte", column: "created_at", value: "2026-12-02T00:00:00.000Z" },
  ]);

  const toOnly = fakeQuery();
  applyOrdersDateWindow(toOnly, { to: "2026-12-02" });
  assert.deepEqual(toOnly.calls, [
    { method: "lte", column: "created_at", value: "2026-12-02T23:59:59.999Z" },
  ]);

  const blank = fakeQuery();
  const blankResult = applyOrdersDateWindow(blank, null);
  assert.equal(blankResult, blank);
  assert.deepEqual(blank.calls, []);

  const both = fakeQuery();
  applyOrdersDateWindow(both, { from: "2026-12-01", to: "2026-12-02" });
  assert.deepEqual(both.calls, [
    { method: "gte", column: "created_at", value: "2026-12-01T00:00:00.000Z" },
    { method: "lte", column: "created_at", value: "2026-12-02T23:59:59.999Z" },
  ]);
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
      email: "ada@example.com",
      phone: "9876543210",
      line1: '12 "Herb" Lane',
      city: "Panaji",
      region: "Goa",
      postal_code: "403001",
      items: "Mindful Herbal Tea × 2",
      total_cents: 4500,
      payment_status: "unpaid",
      status: "placed",
      awb: null,
    },
    {
      created_at: "2026-12-03T10:00:00.000Z",
      full_name: "Bea",
      email: "bea@example.com",
      phone: null,
      line1: "1 Quiet Road",
      city: "Mapusa",
      region: "Goa",
      postal_code: "403507",
      items: "Oil × 1",
      total_cents: 19900,
      payment_status: "paid",
      status: "fulfilled",
      awb: "AWB123",
    },
  ]);
  assert.ok(csv.startsWith(`${packCsvHeader}\n`));
  assert.ok(csv.includes("unpaid"));
  assert.ok(csv.includes('"Ada, Botanist"'));
  assert.ok(csv.includes('"12 ""Herb"" Lane"'));
  assert.ok(csv.includes("ada@example.com"));
  assert.ok(csv.includes("45.00"));
  assert.ok(csv.includes("199.00"));
  assert.ok(csv.includes("AWB123"));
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

test("orders CSV includes Email, Street and Postal code and excludes user_id, payment_id and idempotency", () => {
  const csv = ordersCsv([
    {
      created_at: "2026-12-02T10:00:00.000Z",
      full_name: "Ada",
      email: "ada@example.com",
      phone: "9876543210",
      line1: "12 Spice Lane",
      city: "Kochi",
      region: "Kerala",
      postal_code: "682001",
      items: "Tea × 1",
      total_cents: 3200,
      payment_status: "unpaid",
      status: "placed",
      awb: null,
    },
  ]);
  const header = csv.split("\n")[0];
  assert.equal(header, packCsvHeader);
  assert.ok(csv.includes("Email"));
  assert.ok(csv.includes("Street"));
  assert.ok(csv.includes("Postal code"));
  assert.ok(csv.includes("ada@example.com"));
  assert.ok(csv.includes("12 Spice Lane"));
  assert.equal(csv.includes("user_id"), false);
  assert.equal(csv.includes("payment_id"), false);
  assert.equal(csv.includes("idempotency"), false);
});

test("fetchAllRows pages past the PostgREST max_rows cap", async () => {
  assert.equal(DESK_PAGE_SIZE, 1000);
  assert.deepEqual(chunkIds(["a", "b", "c"], 2), [["a", "b"], ["c"]]);
  assert.deepEqual(chunkIds([]), []);

  const pages: Array<{ from: number; to: number }> = [];
  const { data, error } = await fetchAllRows<{ id: number }>(async (from, to) => {
    pages.push({ from, to });
    if (from === 0) {
      return { data: Array.from({ length: DESK_PAGE_SIZE }, (_, index) => ({ id: index })), error: null };
    }
    return { data: [{ id: DESK_PAGE_SIZE }], error: null };
  });
  assert.equal(error, null);
  assert.equal(data.length, DESK_PAGE_SIZE + 1);
  assert.deepEqual(pages, [
    { from: 0, to: DESK_PAGE_SIZE - 1 },
    { from: DESK_PAGE_SIZE, to: DESK_PAGE_SIZE * 2 - 1 },
  ]);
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
