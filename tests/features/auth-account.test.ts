// feature: auth-account
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  awaitingPayment,
  canCancelAccountOrder,
  keptFormulations,
  latestDeliveryOrder,
  orderFigures,
  orderIsPlaced,
  orderStatusLabel,
  paymentLabel,
  shipmentBlocksCancel,
  shownPhone,
} from "../../lib/account.ts";
import {
  adminEntry,
  adminPath,
  assignedRole,
  loginPath,
  profileEntry,
  requiresSession,
  roleMayEnterDesk,
  safeNext,
} from "../../lib/navigation.ts";
import { changePasswordSchema, loginSchema, passwordSchema, registerSchema } from "../../lib/validation.ts";

test("safeNext allows an in-app path and refuses an open redirect", () => {
  assert.equal(safeNext(undefined), "/account");
  assert.equal(safeNext("/cart"), "/cart");
  assert.equal(safeNext("/account/orders"), "/account/orders");
  assert.equal(safeNext("//evil.example"), "/account");
  assert.equal(safeNext("https://evil.example"), "/account");
  assert.equal(safeNext("/\\evil.example"), "/account");
  assert.equal(safeNext(undefined, "/reset-password"), "/reset-password");
  assert.equal(safeNext("/reset-password", "/account"), "/reset-password");
});

test("account, checkout, cart, and the desk require a session, and only an admin enters the desk", () => {
  for (const path of ["/account", "/account/orders", "/checkout", "/cart", "/admin", "/admin/orders"]) {
    assert.equal(requiresSession(path), true, path);
  }
  for (const path of ["/", "/shop", "/login", "/journal", "/pages/shipping"]) {
    assert.equal(requiresSession(path), false, path);
  }
  assert.equal(adminPath("/admin"), true);
  assert.equal(adminPath("/admin/orders"), true);
  assert.equal(adminPath("/admin/reviews"), true);
  assert.equal(adminPath("/admin/orders/export"), true);
  assert.equal(adminPath("/account"), false);
  assert.equal(requiresSession("/admin/reviews"), true);
  assert.equal(requiresSession("/admin/orders/export"), true);

  assert.equal(loginPath("/checkout"), "/login?next=%2Fcheckout");
  assert.equal(profileEntry(null, "/account/orders"), "/login?next=%2Faccount%2Forders");
  assert.equal(profileEntry({ role: "customer" }, "/account"), null);
  assert.equal(adminEntry(null), "/login?next=/admin");
  assert.equal(adminEntry({ role: "customer" }), "/account");
  assert.equal(adminEntry({ role: "admin" }), null);
  assert.equal(adminEntry({ role: "customer" }), "/account", "non-admin is refused the desk, reviews desk, and CSV export gate");
  assert.equal(roleMayEnterDesk("admin"), true);
  assert.equal(roleMayEnterDesk("customer"), false);
  assert.equal(roleMayEnterDesk(undefined), false);
  assert.equal(assignedRole("admin"), "admin");
  assert.equal(assignedRole("customer"), "customer");
  assert.equal(assignedRole("Admin"), "customer");
  assert.equal(assignedRole(null), "customer");
});

test("sign-in, registration, and a password change follow the field rules", () => {
  const signedIn = loginSchema.safeParse({ email: "Buyer@Example.com", password: "x" });
  assert.equal(signedIn.success, true);
  if (signedIn.success) {
    assert.equal(signedIn.data.email, "buyer@example.com");
  }
  assert.equal(loginSchema.safeParse({ email: "  Buyer@Example.com ", password: "x" }).success, false);
  assert.equal(loginSchema.safeParse({ email: "buyer@example.com", password: "" }).success, false);

  assert.equal(registerSchema.safeParse({ fullName: "A", email: "buyer@example.com", password: "abcdefgh" }).success, false);
  const registered = registerSchema.safeParse({
    fullName: " Buyer ",
    email: "Buyer@Example.com",
    password: "abcdefgh",
  });
  assert.equal(registered.success, true);
  if (registered.success) {
    assert.equal(registered.data.fullName, "Buyer");
    assert.equal(registered.data.email, "buyer@example.com");
  }
  assert.equal(passwordSchema.safeParse("abcdefg").success, false);
  assert.equal(passwordSchema.safeParse("a".repeat(8)).success, true);
  assert.equal(passwordSchema.safeParse("a".repeat(72)).success, true);
  assert.equal(passwordSchema.safeParse("a".repeat(73)).success, false);

  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: "abcdefgh",
      password: "abcdefghi",
      confirmPassword: "mismatch",
    }).success,
    false,
  );
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: "abcdefgh",
      password: "abcdefgh",
      confirmPassword: "abcdefgh",
    }).success,
    false,
  );
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: "abcdefgh",
      password: "abcdefghi",
      confirmPassword: "abcdefghi",
    }).success,
    true,
  );
});

test("account totals skip cancelled orders, and a blank phone stays blank", () => {
  const orders = [
    { id: "1", status: "cancelled", totalCents: 5000, items: [{ slug: "tea", name: "Tea" }] },
    { id: "2", status: "placed", totalCents: 4000, items: [{ slug: "tea", name: "Tea" }, { slug: null, name: "Oil" }] },
    { id: "3", status: "fulfilled", totalCents: 2600, items: [{ slug: "tea", name: "Tea" }] },
  ];
  assert.deepEqual(orderFigures(orders), { count: 3, open: 1, spentCents: 6600 });
  assert.equal(latestDeliveryOrder(orders)?.id, "2");
  assert.equal(latestDeliveryOrder([{ id: "9", status: "cancelled", totalCents: 1, items: [] }])?.id, "9");
  assert.deepEqual(
    keptFormulations(orders).map((item) => item.name),
    ["Tea", "Oil"],
  );
  assert.equal(orderIsPlaced("placed"), true);
  assert.equal(orderIsPlaced("fulfilled"), false);
  assert.equal(orderIsPlaced("cancelled"), false);
  assert.equal(shownPhone(null), "No phone");
  assert.equal(shownPhone("   "), "No phone");
  assert.equal(shownPhone(" 9000000001 "), " 9000000001 ");
  assert.equal(awaitingPayment("unpaid", "order_1"), true);
  assert.equal(awaitingPayment("unpaid", null), false);
  assert.equal(awaitingPayment("paid", "order_1"), false);
  assert.equal(paymentLabel({ paymentStatus: "paid", awaitingRazorpay: false }), "Paid");
  assert.equal(paymentLabel({ paymentStatus: "failed", awaitingRazorpay: false }), "Failed");
  assert.equal(paymentLabel({ paymentStatus: "unpaid", awaitingRazorpay: true }), "Unpaid, waiting for Razorpay");
  assert.equal(paymentLabel({ paymentStatus: "unpaid", awaitingRazorpay: false }), "Unpaid");
});

test("orderStatusLabel maps expired to Expired, and cards keep status · payment", () => {
  assert.equal(orderStatusLabel("expired"), "Expired");
  assert.equal(orderStatusLabel("placed"), "Placed");
  assert.equal(orderStatusLabel("fulfilled"), "Fulfilled");
  assert.equal(orderStatusLabel("cancelled"), "Cancelled");
  assert.equal(
    `${orderStatusLabel("expired")} · ${paymentLabel({ paymentStatus: "failed", awaitingRazorpay: false })}`,
    "Expired · Failed",
  );
  assert.equal(
    `${orderStatusLabel("placed")} · ${paymentLabel({ paymentStatus: "unpaid", awaitingRazorpay: false })}`,
    "Placed · Unpaid",
  );
});

test("shipmentBlocksCancel and canCancelAccountOrder match cancel_order visibility", () => {
  assert.equal(shipmentBlocksCancel(null), false);
  assert.equal(shipmentBlocksCancel(undefined), false);
  assert.equal(shipmentBlocksCancel({ status: "queued", courier: null, awb: null }), false);
  assert.equal(shipmentBlocksCancel({ status: "failed", courier: null, awb: null }), false);
  assert.equal(shipmentBlocksCancel({ status: "queued", courier: null, awb: "AWB1" }), true);
  assert.equal(shipmentBlocksCancel({ status: "failed", courier: null, awb: "  AWB2  " }), true);
  assert.equal(shipmentBlocksCancel({ status: "booked", courier: null, awb: null }), true);
  assert.equal(shipmentBlocksCancel({ status: "shipped", courier: null, awb: null }), true);
  assert.equal(shipmentBlocksCancel({ status: "in_transit", courier: "BlueDart", awb: null }), true);
  assert.equal(shipmentBlocksCancel({ status: "delivered", courier: null, awb: null }), true);

  assert.equal(canCancelAccountOrder({ status: "placed", paymentStatus: "unpaid" }, null), true);
  assert.equal(
    canCancelAccountOrder({ status: "placed", paymentStatus: "unpaid" }, { status: "queued", courier: null, awb: null }),
    true,
  );
  assert.equal(
    canCancelAccountOrder({ status: "placed", paymentStatus: "unpaid" }, { status: "failed", courier: null, awb: null }),
    true,
  );
  assert.equal(
    canCancelAccountOrder({ status: "placed", paymentStatus: "failed" }, { status: "failed", courier: null, awb: null }),
    true,
  );

  assert.equal(canCancelAccountOrder({ status: "placed", paymentStatus: "paid" }, null), false);
  assert.equal(
    canCancelAccountOrder(
      { status: "placed", paymentStatus: "paid" },
      { status: "queued", courier: null, awb: null },
    ),
    false,
  );
  assert.equal(
    canCancelAccountOrder(
      { status: "placed", paymentStatus: "unpaid" },
      { status: "queued", courier: null, awb: "AWB1" },
    ),
    false,
  );
  assert.equal(
    canCancelAccountOrder(
      { status: "placed", paymentStatus: "unpaid" },
      { status: "booked", courier: null, awb: null },
    ),
    false,
  );
  assert.equal(
    canCancelAccountOrder(
      { status: "placed", paymentStatus: "unpaid" },
      { status: "shipped", courier: null, awb: null },
    ),
    false,
  );
  for (const status of ["expired", "cancelled", "fulfilled", "shipped", "delivered"]) {
    assert.equal(
      canCancelAccountOrder({ status, paymentStatus: "unpaid" }, null),
      false,
      `Cancel must stay hidden for status ${status}`,
    );
  }
});
