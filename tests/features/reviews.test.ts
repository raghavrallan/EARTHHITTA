// feature: reviews
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  reviewDeleteConfirm,
  reviewExcerpt,
  reviewsDeskPath,
} from "../../app/admin/desk.ts";
import { averageRating } from "../../lib/catalog.ts";
import { reviewAllowed, reviewDeleteSchema, reviewSchema } from "../../lib/validation.ts";

const productId = "11111111-1111-4111-8111-111111111111";
const reviewId = "22222222-2222-4222-8222-222222222222";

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

test("desk review delete requires a review id", () => {
  const accepted = reviewDeleteSchema.safeParse({ reviewId });
  assert.equal(accepted.success, true);
  if (accepted.success) {
    assert.equal(accepted.data.reviewId, reviewId);
  }
  assert.equal(reviewDeleteSchema.safeParse({ reviewId: "" }).success, false);
  assert.equal(reviewDeleteSchema.safeParse({ reviewId: "not-a-uuid" }).success, false);
  assert.equal(reviewDeleteSchema.safeParse({}).success, false);
});

test("desk review helpers name the product and reviewer, and point at /admin/reviews", () => {
  assert.equal(reviewsDeskPath(), "/admin/reviews");
  assert.equal(
    reviewDeleteConfirm("Mindful Herbal Tea", "Buyer Test"),
    "Remove the review of Mindful Herbal Tea by Buyer Test?",
  );
  assert.equal(reviewDeleteConfirm("  ", "  "), "Remove the review of this formulation by this reviewer?");
  assert.equal(reviewExcerpt("short"), "short");
  assert.equal(reviewExcerpt("x".repeat(121)).endsWith("…"), true);
  assert.equal(reviewExcerpt("x".repeat(121)).length, 121);
});

test("storefront average rating drops when a moderated review is removed from the rating rows", () => {
  const before = [{ rating: 5 }, { rating: 3 }];
  assert.equal(averageRating(before), 4);
  const afterDelete = before.filter((_, index) => index !== 0);
  assert.equal(averageRating(afterDelete), 3);
  assert.equal(averageRating([]), null);
});
