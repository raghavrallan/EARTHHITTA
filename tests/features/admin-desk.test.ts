// feature: admin-desk
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyOrdersDateWindow,
  atOrUnderStock,
  canCancelOrder,
  canFulfillOrder,
  canQueueShipment,
  chunkIds,
  csvEscape,
  csvNeedsFormulaGuard,
  customerOrderStats,
  customerPhoneLabel,
  dashboardFigures,
  dashboardRange,
  CSV_EXPORT_PAGE_SIZE,
  dayParam,
  fetchAllCsvRows,
  filterByStock,
  isCalendarDate,
  isPaidRevenueOrder,
  journalPublishedAt,
  mapOrderActionError,
  matchesQuery,
  orderActionNotice,
  orderQueryFields,
  orderStatusParam,
  ordersActionReturnQuery,
  ordersCsv,
  ordersDateIsoBounds,
  ordersDateWindow,
  parseDeskSearchQ,
  parseOrdersDeskQuery,
  previousWindow,
  roleChangeAllowed,
  shipmentDeskLabel,
  shipmentIsBlocking,
  stockFilterParam,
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

test("fetchAllCsvRows pages past the PostgREST max_rows cap", async () => {
  // Desk lists page at DESK_PAGE_SIZE 100; CSV export alone uses CSV_EXPORT_PAGE_SIZE 1000.
  assert.equal(DESK_PAGE_SIZE, 100);
  assert.equal(CSV_EXPORT_PAGE_SIZE, 1000);
  assert.deepEqual(chunkIds(["a", "b", "c"], 2), [["a", "b"], ["c"]]);
  assert.deepEqual(chunkIds([]), []);

  const pages: Array<{ from: number; to: number }> = [];
  const { data, error } = await fetchAllCsvRows<{ id: number }>(async (from: number, to: number) => {
    pages.push({ from, to });
    if (from === 0) {
      return { data: Array.from({ length: CSV_EXPORT_PAGE_SIZE }, (_, index) => ({ id: index })), error: null };
    }
    return { data: [{ id: CSV_EXPORT_PAGE_SIZE }], error: null };
  });
  assert.equal(error, null);
  assert.equal(data.length, CSV_EXPORT_PAGE_SIZE + 1);
  assert.deepEqual(pages, [
    { from: 0, to: CSV_EXPORT_PAGE_SIZE - 1 },
    { from: CSV_EXPORT_PAGE_SIZE, to: CSV_EXPORT_PAGE_SIZE * 2 - 1 },
  ]);
});

test("fetchAllCsvRows keeps every order once when created_at ties span a page with id tiebreak", async () => {
  // CSV export orders by created_at then id so range() pages stay stable when many
  // rows share created_at across a CSV page boundary (PostgREST max_rows / CSV_EXPORT_PAGE_SIZE).
  const sharedCreatedAt = "2026-12-02T10:00:00.000Z";
  const olderCreatedAt = "2026-12-01T10:00:00.000Z";
  const tieCount = CSV_EXPORT_PAGE_SIZE + 40;
  const tiedRows = Array.from({ length: tieCount }, (_, index) => ({
    id: `order-${String(index).padStart(4, "0")}`,
    created_at: sharedCreatedAt,
  }));
  const olderRows = Array.from({ length: 3 }, (_, index) => ({
    id: `older-${index}`,
    created_at: olderCreatedAt,
  }));
  const ordered = [...tiedRows, ...olderRows].sort((left, right) => {
    const byCreatedAt = right.created_at.localeCompare(left.created_at);
    if (byCreatedAt !== 0) {
      return byCreatedAt;
    }
    return right.id.localeCompare(left.id);
  });

  const pages: Array<{ from: number; to: number; firstId: string; lastId: string }> = [];
  const { data, error } = await fetchAllCsvRows<(typeof ordered)[number]>(async (from: number, to: number) => {
    const page = ordered.slice(from, to + 1);
    if (page.length > 0) {
      pages.push({ from, to, firstId: page[0].id, lastId: page[page.length - 1].id });
    }
    return { data: page, error: null };
  });

  assert.equal(error, null);
  assert.equal(data.length, ordered.length);
  assert.equal(new Set(data.map((row) => row.id)).size, ordered.length);
  assert.deepEqual(
    data.map((row) => row.id),
    ordered.map((row) => row.id),
  );
  assert.ok(pages.length >= 2, "ties must cross at least one page boundary");
  assert.deepEqual(pages[0], {
    from: 0,
    to: CSV_EXPORT_PAGE_SIZE - 1,
    firstId: ordered[0].id,
    lastId: ordered[CSV_EXPORT_PAGE_SIZE - 1].id,
  });

  // Within the shared created_at block, ids stay descending (the id tiebreak).
  const sameTime = data.filter((row) => row.created_at === sharedCreatedAt);
  assert.equal(sameTime.length, tieCount);
  for (let index = 1; index < sameTime.length; index += 1) {
    assert.ok(
      sameTime[index - 1].id > sameTime[index].id,
      `expected id desc at ${index}: ${sameTime[index - 1].id} then ${sameTime[index].id}`,
    );
    assert.equal(sameTime[index - 1].created_at, sameTime[index].created_at);
  }
});

test("fetchAllCsvRows returns every order_item past 1000 rows", async () => {
  // CSV item readers page with fetchAllCsvRows until a short page, so a chunk with
  // more than PostgREST max_rows still yields every line for the CSV.
  const totalItems = 2500;
  const items = Array.from({ length: totalItems }, (_, index) => ({
    id: `item-${String(index).padStart(4, "0")}`,
    order_id: `order-${String(Math.floor(index / 25)).padStart(3, "0")}`,
    name: `Item ${index}`,
    quantity: 1,
  }));
  // Match export: order_id then id, ascending.
  const ordered = [...items].sort((left, right) => {
    const byOrder = left.order_id.localeCompare(right.order_id);
    if (byOrder !== 0) {
      return byOrder;
    }
    return left.id.localeCompare(right.id);
  });

  const pages: Array<{ from: number; to: number; count: number }> = [];
  const { data, error } = await fetchAllCsvRows<(typeof ordered)[number]>(async (from: number, to: number) => {
    const page = ordered.slice(from, to + 1);
    pages.push({ from, to, count: page.length });
    return { data: page, error: null };
  });

  assert.equal(error, null);
  assert.equal(data.length, totalItems);
  assert.equal(new Set(data.map((row) => row.id)).size, totalItems);
  assert.deepEqual(
    data.map((row) => row.id),
    ordered.map((row) => row.id),
  );
  assert.deepEqual(
    pages.map((page) => page.count),
    [CSV_EXPORT_PAGE_SIZE, CSV_EXPORT_PAGE_SIZE, totalItems - CSV_EXPORT_PAGE_SIZE * 2],
  );
  assert.ok(pages[pages.length - 1].count < CSV_EXPORT_PAGE_SIZE);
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
      { status: "placed", total_cents: 4000, payment_status: "paid" },
      { status: "cancelled", total_cents: 9000, payment_status: "paid" },
      { status: "fulfilled", total_cents: 1000, payment_status: "paid" },
    ]),
    { activeCount: 2, paidCount: 2, revenue: 5000, average: 2500, placed: 1, awaitingPayment: 0 },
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
      { id: "open", status: "placed", payment_status: "paid" },
      { id: "void", status: "cancelled", payment_status: "paid" },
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
      payment_status: "paid",
    },
    {
      user_id: "a",
      phone: "2222222222",
      created_at: "2026-12-08T00:00:00.000Z",
      status: "cancelled",
      total_cents: 8000,
      payment_status: "paid",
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
});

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
  assert.equal(orderStatusParam("expired"), "expired");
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

test("orderStatusParam and parseOrdersDeskQuery accept expired and reject unknown statuses", () => {
  assert.equal(orderStatusParam("expired"), "expired");
  assert.equal(orderStatusParam("placed"), "placed");
  assert.equal(orderStatusParam("fulfilled"), "fulfilled");
  assert.equal(orderStatusParam("cancelled"), "cancelled");

  assert.equal(orderStatusParam(""), "");
  assert.equal(orderStatusParam(undefined), "");
  assert.equal(orderStatusParam("shipped"), "");
  assert.equal(orderStatusParam("Expired"), "");
  assert.equal(orderStatusParam("EXPIRED"), "");
  assert.equal(orderStatusParam("returned"), "");
  assert.equal(orderStatusParam("https://evil.example"), "");
  assert.equal(orderStatusParam("../orders"), "");

  assert.deepEqual(parseOrdersDeskQuery({ status: "expired" }), {
    q: "",
    status: "expired",
    from: undefined,
    to: undefined,
  });
  assert.deepEqual(
    parseOrdersDeskQuery({
      q: "  tea  ",
      status: "expired",
      from: "2026-12-01",
      to: "2026-12-02",
    }),
    {
      q: "tea",
      status: "expired",
      from: "2026-12-01",
      to: "2026-12-02",
    },
  );
  assert.deepEqual(parseOrdersDeskQuery({ status: "shipped", q: null, from: null, to: null }), {
    q: "",
    status: "",
    from: undefined,
    to: undefined,
  });
  assert.deepEqual(parseOrdersDeskQuery({ status: "Expired", q: "a".repeat(500), from: "bad", to: "2026-13-40" }), {
    q: "",
    status: "",
    from: undefined,
    to: undefined,
  });
});

test("orders list and CSV export honor status=expired alongside q, from, and to", () => {
  // Same helpers as /admin/orders and /admin/orders/export: parse → optional status.eq → date window → export href.
  type Call = { method: "eq" | "gte" | "lte"; column: string; value: string };
  function fakeQuery() {
    const calls: Call[] = [];
    const query = {
      calls,
      eq(column: "status", value: string) {
        calls.push({ method: "eq", column, value });
        return query;
      },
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

  function applyOrdersDeskFilters<T extends { eq: (column: "status", value: string) => T } & Parameters<typeof applyOrdersDateWindow>[0]>(
    request: T,
    input: { q?: string | null; status?: string | null; from?: string | null; to?: string | null },
  ) {
    const { status, from, to } = parseOrdersDeskQuery(input);
    let next: T = request;
    if (status) {
      next = next.eq("status", status);
    }
    return {
      parsed: parseOrdersDeskQuery(input),
      query: applyOrdersDateWindow(next, ordersDateWindow({ from, to })),
    };
  }

  const expired = fakeQuery();
  const expiredApplied = applyOrdersDeskFilters(expired, {
    status: "expired",
    q: "  tea  ",
    from: "2026-12-01",
    to: "2026-12-02",
  });
  assert.deepEqual(expiredApplied.parsed, {
    q: "tea",
    status: "expired",
    from: "2026-12-01",
    to: "2026-12-02",
  });
  assert.deepEqual(expired.calls, [
    { method: "eq", column: "status", value: "expired" },
    { method: "gte", column: "created_at", value: "2026-12-01T00:00:00.000Z" },
    { method: "lte", column: "created_at", value: "2026-12-02T23:59:59.999Z" },
  ]);
  assert.equal(
    withQuery("/admin/orders/export", {
      status: expiredApplied.parsed.status || undefined,
      q: expiredApplied.parsed.q || undefined,
      from: expiredApplied.parsed.from,
      to: expiredApplied.parsed.to,
    }),
    "/admin/orders/export?status=expired&q=tea&from=2026-12-01&to=2026-12-02",
  );

  const placedOnly = fakeQuery();
  applyOrdersDeskFilters(placedOnly, { status: "placed", q: "", from: undefined, to: undefined });
  assert.deepEqual(placedOnly.calls, [{ method: "eq", column: "status", value: "placed" }]);

  const unknownStatus = fakeQuery();
  applyOrdersDeskFilters(unknownStatus, { status: "shipped", from: "2026-12-01", to: "" });
  assert.deepEqual(unknownStatus.calls, [
    { method: "gte", column: "created_at", value: "2026-12-01T00:00:00.000Z" },
  ]);

  const csv = ordersCsv([
    {
      created_at: "2026-12-02T10:00:00.000Z",
      full_name: "Ada",
      email: "ada@example.com",
      phone: "9876543210",
      line1: "12 Spice Lane",
      city: "Panaji",
      region: "GA",
      postal_code: "403001",
      items: "Tea × 1",
      total_cents: 2500,
      payment_status: "unpaid",
      status: "expired",
      awb: null,
    },
  ]);
  assert.match(csv, /^Date,Name,Email,Phone,Street,City,Region,Postal code,Items,Total,Payment,Status,Airway bill$/m);
  assert.match(csv, /,unpaid,expired,$/m);
});

test("fulfill and cancel redirects preserve list query params and drop invalid return values", () => {
  const active = new FormData();
  active.set("status", "placed");
  active.set("q", "foo");
  active.set("from", "2026-12-01");
  active.set("to", "2026-12-02");
  active.set("page", "2");
  assert.deepEqual(ordersActionReturnQuery(active), {
    status: "placed",
    q: "foo",
    from: "2026-12-01",
    to: "2026-12-02",
    page: "2",
  });
  assert.equal(
    orderActionNotice("/admin/orders", "Order fulfilled.", ordersActionReturnQuery(active)),
    "/admin/orders?status=placed&q=foo&from=2026-12-01&to=2026-12-02&page=2&notice=Order%20fulfilled.",
  );
  assert.equal(
    orderActionNotice("/admin/orders", "Order cancelled.", ordersActionReturnQuery(active)),
    "/admin/orders?status=placed&q=foo&from=2026-12-01&to=2026-12-02&page=2&notice=Order%20cancelled.",
  );

  const expiredPage = new FormData();
  expiredPage.set("status", "expired");
  expiredPage.set("q", "tea");
  expiredPage.set("from", "2026-11-01");
  expiredPage.set("to", "2026-12-01");
  expiredPage.set("page", "3");
  assert.deepEqual(ordersActionReturnQuery(expiredPage), {
    status: "expired",
    q: "tea",
    from: "2026-11-01",
    to: "2026-12-01",
    page: "3",
  });
  assert.equal(
    orderActionNotice("/admin/orders", "Order cancelled.", ordersActionReturnQuery(expiredPage)),
    "/admin/orders?status=expired&q=tea&from=2026-11-01&to=2026-12-01&page=3&notice=Order%20cancelled.",
  );

  const pageOne = new FormData();
  pageOne.set("status", "fulfilled");
  pageOne.set("page", "1");
  assert.deepEqual(ordersActionReturnQuery(pageOne), {
    status: "fulfilled",
    q: undefined,
    from: undefined,
    to: undefined,
    page: undefined,
  });
  assert.equal(
    orderActionNotice("/admin/orders", "Order fulfilled.", ordersActionReturnQuery(pageOne)),
    "/admin/orders?status=fulfilled&notice=Order%20fulfilled.",
  );

  const blank = new FormData();
  assert.deepEqual(ordersActionReturnQuery(blank), {
    status: undefined,
    q: undefined,
    from: undefined,
    to: undefined,
    page: undefined,
  });
  assert.equal(orderActionNotice("/admin/orders", "Order fulfilled.", ordersActionReturnQuery(blank)), "/admin/orders?notice=Order%20fulfilled.");

  const hostile = new FormData();
  hostile.set("status", "https://evil.example/phish");
  hostile.set("q", "//evil.example");
  hostile.set("from", "not-a-date");
  hostile.set("to", "2026-02-30");
  hostile.set("page", "0");
  hostile.set("next", "https://evil.example");
  hostile.set("returnTo", "https://evil.example");
  const hostileQuery = ordersActionReturnQuery(hostile);
  assert.deepEqual(hostileQuery, {
    status: undefined,
    q: "//evil.example",
    from: undefined,
    to: undefined,
    page: undefined,
  });
  const hostileRedirect = orderActionNotice("/admin/orders", "Order cancelled.", hostileQuery);
  assert.equal(hostileRedirect, "/admin/orders?q=%2F%2Fevil.example&notice=Order%20cancelled.");
  assert.equal(hostileRedirect.startsWith("/admin/orders?"), true);
  assert.equal(hostileRedirect.includes("https://"), false);
  assert.equal(hostileRedirect.includes("evil.example/phish"), false);

  const badPage = new FormData();
  badPage.set("status", "cancelled");
  badPage.set("page", "abc");
  assert.equal(ordersActionReturnQuery(badPage).page, undefined);
  badPage.set("page", "1.5");
  assert.equal(ordersActionReturnQuery(badPage).page, undefined);
  badPage.set("page", "-2");
  assert.equal(ordersActionReturnQuery(badPage).page, undefined);

  const oversized = new FormData();
  oversized.set("status", "placed");
  oversized.set("q", "a".repeat(500));
  assert.deepEqual(ordersActionReturnQuery(oversized), {
    status: "placed",
    q: undefined,
    from: undefined,
    to: undefined,
    page: undefined,
  });
});
