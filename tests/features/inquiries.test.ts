// feature: inquiries
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  INQUIRY_STATUSES,
  buildInquiryRateKey,
  inquiryInputSchema,
  inquiryOrderNumberLooksLikeUuid,
  inquiryStatusFilterToDb,
  inquiryStatusLabel,
  isInquiryRateLimitError,
  normalizeInquiryClientIp,
  parseInquiryStatusFilter,
} from "../../lib/inquiries.ts";

const validInput = {
  name: "Buyer Test",
  email: "buyer@example.com",
  orderNumber: "",
  message: "I have a question about the Kumkumadi ritual oil.",
};

test("inquiryInputSchema accepts valid inputs and trims/normalizes fields", () => {
  const accepted = inquiryInputSchema.safeParse({
    name: "  Buyer Test  ",
    email: "Buyer@Example.com",
    orderNumber: "  ORD-123  ",
    message: "  Please advise on shelf life for the oil.  ",
  });
  assert.equal(accepted.success, true);
  if (accepted.success) {
    assert.equal(accepted.data.name, "Buyer Test");
    assert.equal(accepted.data.email, "buyer@example.com");
    assert.equal(accepted.data.orderNumber, "ORD-123");
    assert.equal(accepted.data.message, "Please advise on shelf life for the oil.");
  }

  const withoutOrder = inquiryInputSchema.safeParse(validInput);
  assert.equal(withoutOrder.success, true);
  if (withoutOrder.success) {
    assert.equal(withoutOrder.data.orderNumber, undefined);
  }

  const whitespaceOrder = inquiryInputSchema.safeParse({
    ...validInput,
    orderNumber: "   ",
  });
  assert.equal(whitespaceOrder.success, true);
  if (whitespaceOrder.success) {
    assert.equal(whitespaceOrder.data.orderNumber, undefined);
  }
});

test("inquiryInputSchema rejects missing invalid and out-of-bounds fields", () => {
  assert.equal(inquiryInputSchema.safeParse({}).success, false);
  assert.equal(
    inquiryInputSchema.safeParse({
      ...validInput,
      name: "A",
    }).success,
    false,
  );
  assert.equal(
    inquiryInputSchema.safeParse({
      ...validInput,
      name: "x".repeat(81),
    }).success,
    false,
  );
  assert.equal(
    inquiryInputSchema.safeParse({
      ...validInput,
      email: "not-an-email",
    }).success,
    false,
  );
  assert.equal(
    inquiryInputSchema.safeParse({
      ...validInput,
      email: "  Buyer@Example.com ",
    }).success,
    false,
  );
  assert.equal(
    inquiryInputSchema.safeParse({
      ...validInput,
      orderNumber: "x".repeat(65),
    }).success,
    false,
  );
  assert.equal(
    inquiryInputSchema.safeParse({
      ...validInput,
      message: "too short",
    }).success,
    false,
  );
  assert.equal(
    inquiryInputSchema.safeParse({
      ...validInput,
      message: "x".repeat(2001),
    }).success,
    false,
  );
  assert.equal(
    inquiryInputSchema.safeParse({
      ...validInput,
      name: "  A  ",
    }).success,
    false,
  );
  assert.equal(
    inquiryInputSchema.safeParse({
      ...validInput,
      message: "  short  ",
    }).success,
    false,
  );

  const boundaryOk = inquiryInputSchema.safeParse({
    name: "Ab",
    email: "a@b.co",
    orderNumber: "x".repeat(64),
    message: "x".repeat(10),
  });
  assert.equal(boundaryOk.success, true);

  const maxMessage = inquiryInputSchema.safeParse({
    ...validInput,
    message: "x".repeat(2000),
  });
  assert.equal(maxMessage.success, true);

  const maxName = inquiryInputSchema.safeParse({
    ...validInput,
    name: "x".repeat(80),
  });
  assert.equal(maxName.success, true);
});

test("INQUIRY_STATUSES lists open and resolved only", () => {
  assert.deepEqual([...INQUIRY_STATUSES], ["open", "resolved"]);
});

test("parseInquiryStatusFilter maps known values and blanks unknowns to all", () => {
  assert.equal(parseInquiryStatusFilter("all"), "all");
  assert.equal(parseInquiryStatusFilter("open"), "open");
  assert.equal(parseInquiryStatusFilter("resolved"), "resolved");
  assert.equal(parseInquiryStatusFilter(" OPEN "), "open");
  assert.equal(parseInquiryStatusFilter("Resolved"), "resolved");
  assert.equal(parseInquiryStatusFilter(""), "all");
  assert.equal(parseInquiryStatusFilter("   "), "all");
  assert.equal(parseInquiryStatusFilter(null), "all");
  assert.equal(parseInquiryStatusFilter(undefined), "all");
  assert.equal(parseInquiryStatusFilter("closed"), "all");
  assert.equal(parseInquiryStatusFilter("pending"), "all");
});

test("inquiryStatusFilterToDb returns null for all and the status otherwise", () => {
  assert.equal(inquiryStatusFilterToDb("all"), null);
  assert.equal(inquiryStatusFilterToDb("open"), "open");
  assert.equal(inquiryStatusFilterToDb("resolved"), "resolved");
});

test("inquiryStatusLabel titles known statuses and passes through unknowns", () => {
  assert.equal(inquiryStatusLabel("open"), "Open");
  assert.equal(inquiryStatusLabel("resolved"), "Resolved");
  assert.equal(inquiryStatusLabel("weird"), "weird");
  assert.equal(inquiryStatusLabel(""), "");
});

test("isInquiryRateLimitError detects the Postgres rate-limit raise", () => {
  assert.equal(
    isInquiryRateLimitError("Too many inquiries. Please wait before trying again."),
    true,
  );
  assert.equal(isInquiryRateLimitError("too many inquiries from this key"), true);
  assert.equal(isInquiryRateLimitError("Enter your name."), false);
  assert.equal(isInquiryRateLimitError(""), false);
  assert.equal(isInquiryRateLimitError(null), false);
  assert.equal(isInquiryRateLimitError(undefined), false);
});

test("normalizeInquiryClientIp takes the first hop and rejects messy values", () => {
  assert.equal(normalizeInquiryClientIp("203.0.113.10"), "203.0.113.10");
  assert.equal(normalizeInquiryClientIp("  203.0.113.10  "), "203.0.113.10");
  assert.equal(normalizeInquiryClientIp("203.0.113.10, 198.51.100.1"), "203.0.113.10");
  assert.equal(normalizeInquiryClientIp("2001:DB8::1"), "2001:db8::1");
  assert.equal(normalizeInquiryClientIp(null), null);
  assert.equal(normalizeInquiryClientIp(undefined), null);
  assert.equal(normalizeInquiryClientIp(""), null);
  assert.equal(normalizeInquiryClientIp("   "), null);
  assert.equal(normalizeInquiryClientIp("not an ip"), null);
  assert.equal(normalizeInquiryClientIp("203.0.113.10;drop"), null);
  assert.equal(normalizeInquiryClientIp("x".repeat(65)), null);
});

test("buildInquiryRateKey prefers IP and falls back to email", () => {
  // SQL submit_inquiry ignores p_rate_key and derives ip:/email: keys itself.
  assert.equal(
    buildInquiryRateKey({ ip: "203.0.113.10", email: "Buyer@Example.com" }),
    "ip:203.0.113.10",
  );
  assert.equal(
    buildInquiryRateKey({ ip: "203.0.113.10, 198.51.100.1", email: "buyer@example.com" }),
    "ip:203.0.113.10",
  );
  assert.equal(
    buildInquiryRateKey({ ip: null, email: "  Buyer@Example.com  " }),
    "email:buyer@example.com",
  );
  assert.equal(
    buildInquiryRateKey({ ip: "not-an-ip", email: "Buyer@Example.com" }),
    "email:buyer@example.com",
  );
  assert.equal(
    buildInquiryRateKey({ email: "Buyer@Example.com" }),
    "email:buyer@example.com",
  );

  const longEmail = `${"a".repeat(200)}@example.com`;
  const emailKey = buildInquiryRateKey({ email: longEmail });
  assert.equal(emailKey.startsWith("email:"), true);
  assert.equal(emailKey.length, "email:".length + 180);
});

test("inquiryOrderNumberLooksLikeUuid accepts UUID-shaped references only", () => {
  assert.equal(
    inquiryOrderNumberLooksLikeUuid("11111111-1111-4111-8111-111111111111"),
    true,
  );
  assert.equal(
    inquiryOrderNumberLooksLikeUuid("  11111111-1111-4111-8111-111111111111  "),
    true,
  );
  assert.equal(inquiryOrderNumberLooksLikeUuid("ORD-123"), false);
  assert.equal(inquiryOrderNumberLooksLikeUuid(""), false);
  assert.equal(inquiryOrderNumberLooksLikeUuid(null), false);
  assert.equal(inquiryOrderNumberLooksLikeUuid(undefined), false);
  assert.equal(inquiryOrderNumberLooksLikeUuid("not-a-uuid"), false);
});
