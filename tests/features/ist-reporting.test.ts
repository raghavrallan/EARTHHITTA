// feature: ist-reporting
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  applyOrdersDateWindow,
  customerOrderStats,
  dashboardRange,
  DESK_REPORTING_TIME_ZONE,
  isPaidRevenueOrder,
  istCalendarDay,
  istDayEndIso,
  istDayStartIso,
  IST_OFFSET_MS,
  ordersCsv,
  ordersDateIsoBounds,
  ordersDateWindow,
  parseOrdersDeskQuery,
  previousWindow,
  shiftDay,
  windowBounds,
} from "../../app/admin/desk.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

/** Mirrors /admin/orders and CSV export: parse → optional status.eq → IST date window. */
function applyOrdersDeskFilters<
  T extends {
    eq: (column: "status", value: string) => T;
    gte: (column: "created_at", value: string) => T;
    lte: (column: "created_at", value: string) => T;
  },
>(
  request: T,
  input: { q?: string | null; status?: string | null; from?: string | null; to?: string | null },
) {
  const { status, from, to } = parseOrdersDeskQuery(input);
  let next: T = request;
  if (status) {
    next = next.eq("status", status);
  }
  return applyOrdersDateWindow(next, ordersDateWindow({ from, to }));
}

test("IST constants pin Asia/Kolkata fixed +05:30 offset", () => {
  assert.equal(IST_OFFSET_MS, 5.5 * 60 * 60 * 1000);
  assert.equal(DESK_REPORTING_TIME_ZONE, "Asia/Kolkata");
});

test("istCalendarDay maps early-IST orders onto the IST civil day, not the prior UTC day", () => {
  // 00:00:00.000 IST = 18:30:00.000Z prior UTC day
  assert.equal(istCalendarDay("2026-12-09T18:30:00.000Z"), "2026-12-10");
  assert.equal(istCalendarDay(new Date("2026-12-09T18:30:00.000Z")), "2026-12-10");
  // 01:00:00.000 IST = 19:30:00.000Z prior UTC day
  assert.equal(istCalendarDay("2026-12-09T19:30:00.000Z"), "2026-12-10");
  assert.equal(istCalendarDay(new Date("2026-12-09T19:30:00.000Z")), "2026-12-10");
  // Must not report the prior UTC calendar day
  assert.notEqual(istCalendarDay("2026-12-09T19:30:00.000Z"), "2026-12-09");
});

test("istCalendarDay rolls at the IST midnight boundary (18:30Z)", () => {
  // 23:59:59.999 IST = 18:29:59.999Z same UTC day
  assert.equal(istCalendarDay("2026-12-10T18:29:59.999Z"), "2026-12-10");
  // 1ms later = 00:00:00.000 IST next day
  assert.equal(istCalendarDay("2026-12-10T18:30:00.000Z"), "2026-12-11");
});

test("istCalendarDay handles month-end, year-end, and leap-day IST rollovers", () => {
  assert.equal(istCalendarDay("2026-11-30T18:30:00.000Z"), "2026-12-01");
  assert.equal(istCalendarDay("2026-12-31T19:00:00.000Z"), "2027-01-01");
  assert.equal(istCalendarDay("2024-02-28T18:30:00.000Z"), "2024-02-29");
  assert.equal(istCalendarDay("2024-02-29T18:30:00.000Z"), "2024-03-01");
});

test("istCalendarDay accepts Date and ISO string; invalid input returns empty without throwing", () => {
  assert.equal(istCalendarDay(new Date("2026-06-15T12:00:00.000Z")), "2026-06-15");
  assert.equal(istCalendarDay("2026-06-15T12:00:00.000Z"), "2026-06-15");
  assert.doesNotThrow(() => istCalendarDay("not-a-date"));
  assert.equal(istCalendarDay("not-a-date"), "");
  assert.doesNotThrow(() => istCalendarDay(new Date(Number.NaN)));
  assert.equal(istCalendarDay(new Date(Number.NaN)), "");
});

test("istDayStartIso and istDayEndIso emit exact UTC ISO bounds for IST civil days", () => {
  assert.equal(istDayStartIso("2026-12-10"), "2026-12-09T18:30:00.000Z");
  assert.equal(istDayEndIso("2026-12-10"), "2026-12-10T18:29:59.999Z");
  // Jan 1 year rollover
  assert.equal(istDayStartIso("2026-01-01"), "2025-12-31T18:30:00.000Z");
  assert.equal(istDayEndIso("2026-01-01"), "2026-01-01T18:29:59.999Z");
  // Leap-year rollover into March
  assert.equal(istDayStartIso("2024-03-01"), "2024-02-29T18:30:00.000Z");
  assert.equal(istDayEndIso("2024-03-01"), "2024-03-01T18:29:59.999Z");
});

test("shiftDay moves civil YYYY-MM-DD by whole Gregorian days including month/year/leap crossings", () => {
  assert.equal(shiftDay("2026-12-10", 1), "2026-12-11");
  assert.equal(shiftDay("2026-12-10", -1), "2026-12-09");
  assert.equal(shiftDay("2026-12-10", 0), "2026-12-10");
  assert.equal(shiftDay("2026-01-31", 1), "2026-02-01");
  assert.equal(shiftDay("2026-01-01", -1), "2025-12-31");
  assert.equal(shiftDay("2024-02-28", 1), "2024-02-29");
  assert.equal(shiftDay("2024-02-29", 1), "2024-03-01");
  assert.equal(shiftDay("2025-02-28", 1), "2025-03-01");
});

test("dashboardRange defaults to 30 inclusive IST days ending on the IST calendar day of today", () => {
  // 2026-12-10T19:30:00.000Z = 01:00 IST on 2026-12-11
  const today = new Date("2026-12-10T19:30:00.000Z");
  assert.deepEqual(dashboardRange({}, today), { from: "2026-11-12", to: "2026-12-11" });
  // Must not default to the prior UTC calendar day
  assert.notDeepEqual(dashboardRange({}, today), { from: "2026-11-11", to: "2026-12-10" });
  assert.notEqual(dashboardRange({}, today).to, "2026-12-10");
});

test("dashboardRange falls back to IST defaults for invalid or impossible date params", () => {
  const today = new Date("2026-12-10T19:30:00.000Z");
  const defaults = dashboardRange({}, today);
  assert.deepEqual(defaults, { from: "2026-11-12", to: "2026-12-11" });

  assert.doesNotThrow(() => dashboardRange({ from: "2026-02-30", to: "not-a-day" }, today));
  assert.deepEqual(dashboardRange({ from: "2026-02-30", to: "not-a-day" }, today), defaults);
  assert.deepEqual(dashboardRange({ from: "2026-13-40" }, today), defaults);
  assert.deepEqual(dashboardRange({ to: "2026-02-30" }, today), defaults);
  assert.deepEqual(dashboardRange({ from: "nope", to: "2026-12-01" }, today), {
    from: defaults.from,
    to: "2026-12-01",
  });
  assert.deepEqual(dashboardRange({ from: "2026-12-01", to: "bad" }, today), {
    from: "2026-12-01",
    to: defaults.to,
  });
});

test("windowBounds and ordersDateIsoBounds produce identical IST ISO bounds for every window shape", () => {
  const both = { from: "2026-12-01", to: "2026-12-03" };
  assert.deepEqual(windowBounds(both.from, both.to), {
    start: "2026-11-30T18:30:00.000Z",
    end: "2026-12-03T18:29:59.999Z",
  });
  assert.deepEqual(ordersDateIsoBounds(both), windowBounds(both.from, both.to));

  const fromOnly = { from: "2026-12-02" };
  assert.deepEqual(ordersDateIsoBounds(fromOnly), {
    start: "2026-12-01T18:30:00.000Z",
  });
  assert.equal(ordersDateIsoBounds(fromOnly).start, istDayStartIso("2026-12-02"));
  assert.equal(ordersDateIsoBounds(fromOnly).end, undefined);

  const toOnly = { to: "2026-12-02" };
  assert.deepEqual(ordersDateIsoBounds(toOnly), {
    end: "2026-12-02T18:29:59.999Z",
  });
  assert.equal(ordersDateIsoBounds(toOnly).end, istDayEndIso("2026-12-02"));
  assert.equal(ordersDateIsoBounds(toOnly).start, undefined);

  assert.deepEqual(ordersDateIsoBounds({}), {});
  assert.equal(ordersDateWindow({}), null);
  assert.equal(ordersDateWindow({ from: "", to: "" }), null);
});

test("an order at 01:00 IST is inside that IST day window and outside the prior IST day", () => {
  // 2026-12-09T19:30:00.000Z = 01:00 IST on 2026-12-10
  const orderAt = "2026-12-09T19:30:00.000Z";
  assert.equal(istCalendarDay(orderAt), "2026-12-10");

  const onDay = windowBounds("2026-12-10", "2026-12-10");
  assert.equal(orderAt >= onDay.start && orderAt <= onDay.end, true);

  const priorDay = windowBounds("2026-12-09", "2026-12-09");
  assert.equal(orderAt >= priorDay.start && orderAt <= priorDay.end, false);

  const onDayIso = ordersDateIsoBounds({ from: "2026-12-10", to: "2026-12-10" });
  assert.deepEqual(onDayIso, onDay);
});

test("previousWindow stays aligned with IST civil day lengths", () => {
  assert.deepEqual(previousWindow("2026-12-01", "2026-12-03"), {
    from: "2026-11-28",
    to: "2026-11-30",
  });
  assert.deepEqual(previousWindow("2026-12-11", "2026-12-11"), {
    from: "2026-12-10",
    to: "2026-12-10",
  });
  // 30 inclusive days ending 2026-12-11 → previous 30 ending 2026-12-10
  assert.deepEqual(previousWindow("2026-11-12", "2026-12-11"), {
    from: "2026-10-13",
    to: "2026-11-11",
  });
  assert.equal(previousWindow("2026-12-11", "2026-12-01"), null);
  assert.equal(previousWindow("bad", "2026-12-01"), null);
});

test("applyOrdersDateWindow and applyOrdersDeskFilters emit IST created_at bounds", () => {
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

  const both = fakeQuery();
  applyOrdersDateWindow(both, { from: "2026-12-10", to: "2026-12-10" });
  assert.deepEqual(both.calls, [
    { method: "gte", column: "created_at", value: "2026-12-09T18:30:00.000Z" },
    { method: "lte", column: "created_at", value: "2026-12-10T18:29:59.999Z" },
  ]);

  const desk = fakeQuery();
  applyOrdersDeskFilters(desk, {
    status: "placed",
    from: "2026-12-10",
    to: "2026-12-10",
  });
  assert.deepEqual(desk.calls, [
    { method: "eq", column: "status", value: "placed" },
    { method: "gte", column: "created_at", value: "2026-12-09T18:30:00.000Z" },
    { method: "lte", column: "created_at", value: "2026-12-10T18:29:59.999Z" },
  ]);

  const fromOnly = fakeQuery();
  applyOrdersDeskFilters(fromOnly, { from: "2026-12-10", to: "" });
  assert.deepEqual(fromOnly.calls, [
    { method: "gte", column: "created_at", value: "2026-12-09T18:30:00.000Z" },
  ]);

  const blank = fakeQuery();
  applyOrdersDeskFilters(blank, { from: "not-a-day", to: "2026-02-30" });
  assert.deepEqual(blank.calls, []);
});

test("ordersCsv Date column uses the IST calendar day for a 01:00 IST order", () => {
  // 2026-12-09T19:30:00.000Z = 01:00 IST on 2026-12-10
  const createdAt = "2026-12-09T19:30:00.000Z";
  assert.equal(istCalendarDay(createdAt), "2026-12-10");
  const csv = ordersCsv([
    {
      created_at: createdAt,
      full_name: "Ada",
      email: "ada@example.com",
      phone: "9876543210",
      line1: "12 Spice Lane",
      city: "Kochi",
      region: "Kerala",
      postal_code: "682001",
      items: "Tea × 1",
      total_cents: 3200,
      payment_status: "paid",
      status: "placed",
      awb: null,
    },
  ]);
  const dataLine = csv.split("\n")[1] ?? "";
  assert.ok(dataLine.startsWith("2026-12-10,"), `expected IST date prefix, got ${JSON.stringify(dataLine)}`);
  assert.equal(dataLine.startsWith("2026-12-09,"), false);
  assert.match(csv, /^2026-12-10,/m);
  assert.doesNotMatch(csv, /^2026-12-09,/m);

  // Malformed timestamp: istCalendarDay returns "" and CSV falls back to created_at.slice(0, 10)
  assert.equal(istCalendarDay("not-a-timestamp"), "");
  const fallbackCsv = ordersCsv([
    {
      created_at: "not-a-timestamp",
      full_name: "Bea",
      email: "bea@example.com",
      phone: null,
      line1: "1 Quiet Road",
      city: "Mapusa",
      region: "Goa",
      postal_code: "403507",
      items: "Oil × 1",
      total_cents: 1000,
      payment_status: "unpaid",
      status: "placed",
      awb: null,
    },
  ]);
  assert.ok(
    (fallbackCsv.split("\n")[1] ?? "").startsWith("not-a-time,"),
    `expected slice(0, 10) fallback for malformed created_at, got ${JSON.stringify(fallbackCsv.split("\n")[1])}`,
  );
});

test("customerOrderStats lastOrder uses istCalendarDay for a 01:00 IST order", () => {
  const createdAt = "2026-12-09T19:30:00.000Z";
  assert.equal(istCalendarDay(createdAt), "2026-12-10");
  const stats = customerOrderStats([
    {
      user_id: "buyer",
      phone: "9000000001",
      created_at: createdAt,
      status: "placed",
      total_cents: 4000,
      payment_status: "paid",
      returned_at: null,
    },
  ]);
  assert.equal(stats.get("buyer")?.lastOrder, "2026-12-10");
  assert.notEqual(stats.get("buyer")?.lastOrder, "2026-12-09");

  // Malformed timestamp: istCalendarDay returns "" and lastOrder falls back to created_at.slice(0, 10)
  assert.equal(istCalendarDay("not-a-timestamp"), "");
  const fallbackStats = customerOrderStats([
    {
      user_id: "fallback",
      phone: "9000000002",
      created_at: "not-a-timestamp",
      status: "placed",
      total_cents: 1000,
      payment_status: "paid",
      returned_at: null,
    },
  ]);
  assert.equal(fallbackStats.get("fallback")?.lastOrder, "not-a-time");
});

test("dashboard, orders list, CSV export, and customer detail wire IST helpers (no UTC day bucketing)", () => {
  const dashboard = readRepo("app/admin/page.tsx");
  const ordersPage = readRepo("app/admin/orders/page.tsx");
  const exportRoute = readRepo("app/admin/orders/export/route.ts");
  const customerDetail = readRepo("app/admin/customers/[id]/page.tsx");
  const desk = readRepo("app/admin/desk.ts");

  assert.match(dashboard, /\bistCalendarDay\b/);
  assert.match(dashboard, /\bwindowBounds\b/);
  assert.match(dashboard, /\bdashboardRange\b/);
  assert.match(dashboard, /\bisPaidRevenueOrder\b/);
  assert.match(dashboard, /From \(IST\)/);
  assert.match(dashboard, /To \(IST\)/);
  // Daily bars must not bucket with UTC calendar slices
  assert.doesNotMatch(dashboard, /toISOString\(\)\.slice\(0,\s*10\)/);

  assert.match(ordersPage, /\bparseOrdersDeskQuery\b/);
  assert.match(ordersPage, /\bordersDateWindow\b/);
  assert.match(ordersPage, /\bapplyOrdersDateWindow\b/);
  assert.match(ordersPage, /From \(IST\)/);
  assert.match(ordersPage, /To \(IST\)/);
  assert.match(ordersPage, /istCalendarDay\(order\.created_at\)/);
  // Date cell must not be a bare UTC prefix slice
  assert.doesNotMatch(ordersPage, /\{order\.created_at\.slice\(0,\s*10\)\}/);
  assert.doesNotMatch(ordersPage, /toISOString\(\)\.slice\(0,\s*10\)/);
  assert.doesNotMatch(ordersPage, /\bwindowBounds\b/);

  assert.match(exportRoute, /\bparseOrdersDeskQuery\b/);
  assert.match(exportRoute, /\bordersDateWindow\b/);
  assert.match(exportRoute, /\bapplyOrdersDateWindow\b/);
  assert.doesNotMatch(exportRoute, /toISOString\(\)\.slice\(0,\s*10\)/);

  assert.match(customerDetail, /\bistCalendarDay\b/);
  assert.match(customerDetail, /istCalendarDay\(orders\[0\]\.created_at\)/);
  // lastOrder must not remain a bare UTC created_at prefix
  assert.doesNotMatch(customerDetail, /orders\[0\]\?\.created_at\.slice\(0,\s*10\)/);
  assert.doesNotMatch(customerDetail, /lastOrder:\s*orders\[0\]\?\.created_at\.slice/);

  // Shared helpers: ISO bounds + display dates use IST
  assert.match(desk, /\bordersDateIsoBounds\b/);
  assert.match(desk, /ordersDateIsoBounds\(window\)/);
  assert.match(desk, /istDayStartIso/);
  assert.match(desk, /istDayEndIso/);
  assert.match(desk, /istCalendarDay\(row\.created_at\)/);
  assert.match(desk, /istCalendarDay\(order\.created_at\)/);
});

test("revenue eligibility is unchanged across IST boundaries: paid, non-cancelled, non-returned", () => {
  // Same instant as 01:00 IST — eligibility must not depend on the civil-day shift.
  const atIstOneAm = "2026-12-09T19:30:00.000Z";
  assert.equal(istCalendarDay(atIstOneAm), "2026-12-10");

  assert.equal(
    isPaidRevenueOrder({
      status: "placed",
      payment_status: "paid",
      returned_at: null,
    }),
    true,
  );
  assert.equal(
    isPaidRevenueOrder({
      status: "fulfilled",
      payment_status: "paid",
      returned_at: null,
    }),
    true,
  );
  assert.equal(
    isPaidRevenueOrder({
      status: "cancelled",
      payment_status: "paid",
      returned_at: null,
    }),
    false,
  );
  assert.equal(
    isPaidRevenueOrder({
      status: "placed",
      payment_status: "unpaid",
      returned_at: null,
    }),
    false,
  );
  assert.equal(
    isPaidRevenueOrder({
      status: "placed",
      payment_status: "paid",
      returned_at: atIstOneAm,
    }),
    false,
  );

  // Bucket only paid revenue into IST days; cancelled / unpaid / returned stay out.
  const paid = [
    {
      status: "placed",
      payment_status: "paid",
      returned_at: null,
      total_cents: 5000,
      created_at: atIstOneAm,
    },
  ];
  const excluded = [
    {
      status: "cancelled",
      payment_status: "paid",
      returned_at: null,
      total_cents: 9000,
      created_at: atIstOneAm,
    },
    {
      status: "placed",
      payment_status: "unpaid",
      returned_at: null,
      total_cents: 7000,
      created_at: atIstOneAm,
    },
    {
      status: "fulfilled",
      payment_status: "paid",
      returned_at: atIstOneAm,
      total_cents: 3000,
      created_at: atIstOneAm,
    },
  ];
  const byDay = new Map<string, number>();
  for (const order of [...paid, ...excluded]) {
    if (!isPaidRevenueOrder(order)) {
      continue;
    }
    const day = istCalendarDay(order.created_at);
    byDay.set(day, (byDay.get(day) ?? 0) + order.total_cents);
  }
  assert.deepEqual([...byDay.entries()], [["2026-12-10", 5000]]);
});
