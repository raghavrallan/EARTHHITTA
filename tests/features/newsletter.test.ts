// feature: newsletter
import assert from "node:assert/strict";
import { test } from "node:test";
import { dbMessage, newsletterResult } from "../../lib/errors.ts";
import { emailSchema } from "../../lib/validation.ts";

test("the harvest form lowercases the email and treats a duplicate as already joined", () => {
  const parsed = emailSchema.safeParse("Buyer@Example.com");
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data, "buyer@example.com");
  }
  assert.equal(emailSchema.safeParse("  Buyer@Example.com ").success, false);
  assert.equal(emailSchema.safeParse("not-an-email").success, false);
  assert.equal(newsletterResult(undefined), "joined");
  assert.equal(newsletterResult("23505"), "already");
  assert.equal(newsletterResult("42501"), "failed");
  assert.equal(dbMessage({ code: "23505", message: "duplicate key" }), "That record already exists.");
});
