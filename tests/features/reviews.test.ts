// feature: reviews
import assert from "node:assert/strict";
import { test } from "node:test";
import { reviewAllowed, reviewSchema } from "../../lib/validation.ts";

const productId = "11111111-1111-4111-8111-111111111111";

test("a review needs a rating from 1 to 5 and at least 20 characters", () => {
  const accepted = reviewSchema.safeParse({
    productId,
    rating: "5",
    body: "  This cup was calm and short.  ",
    location: "  Kochi  ",
  });
  assert.equal(accepted.success, true);
  if (accepted.success) {
    assert.equal(accepted.data.rating, 5);
    assert.equal(accepted.data.body, "This cup was calm and short.");
    assert.equal(accepted.data.location, "Kochi");
  }

  const omitted = reviewSchema.safeParse({ productId, rating: 1, body: "x".repeat(20) });
  assert.equal(omitted.success, true);
  if (omitted.success) {
    assert.equal(omitted.data.location, "");
  }

  assert.equal(reviewSchema.safeParse({ productId, rating: 0, body: "x".repeat(20) }).success, false);
  assert.equal(reviewSchema.safeParse({ productId, rating: 6, body: "x".repeat(20) }).success, false);
  assert.equal(reviewSchema.safeParse({ productId, rating: 4, body: "x".repeat(19) }).success, false);
  assert.equal(reviewSchema.safeParse({ productId, rating: 4, body: "x".repeat(1200) }).success, true);
  assert.equal(reviewSchema.safeParse({ productId, rating: 4, body: "x".repeat(1201) }).success, false);
  assert.equal(reviewSchema.safeParse({ productId: "not-a-uuid", rating: 4, body: "x".repeat(20) }).success, false);
});

test("a review opens after the formulation was ordered, and only once", () => {
  assert.equal(reviewAllowed(true, false), true);
  assert.equal(reviewAllowed(false, false), false);
  assert.equal(reviewAllowed(true, true), false);
  assert.equal(reviewAllowed(false, true), false);
});
