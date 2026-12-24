// feature: reviews
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  reviewDeleteConfirm,
  reviewExcerpt,
  reviewsDeskPath,
} from "../../app/admin/desk.ts";
import { averageRating } from "../../lib/catalog.ts";
import {
  formatReviewOrderStatus,
  formatReviewPaymentStatus,
  isVerifiedBuyerOrder,
  mapListReviewRow,
  pickReviewOrderContext,
  shortOrderId,
  type ReviewOrderSnapshot,
} from "../../lib/reviews.ts";
import { reviewAllowed, reviewDeleteSchema, reviewSchema } from "../../lib/validation.ts";

const productId = "11111111-1111-4111-8111-111111111111";
const otherProductId = "33333333-3333-4333-8333-333333333333";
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

test("isVerifiedBuyerOrder requires paid and non-cancelled", () => {
  assert.equal(isVerifiedBuyerOrder({ status: "placed", payment_status: "paid" }), true);
  assert.equal(isVerifiedBuyerOrder({ status: "fulfilled", payment_status: "paid" }), true);
  assert.equal(isVerifiedBuyerOrder({ status: "expired", payment_status: "paid" }), true);
  assert.equal(isVerifiedBuyerOrder({ status: "cancelled", payment_status: "paid" }), false);
  assert.equal(isVerifiedBuyerOrder({ status: "placed", payment_status: "unpaid" }), false);
  assert.equal(isVerifiedBuyerOrder({ status: "placed", payment_status: "pending" }), false);
  assert.equal(isVerifiedBuyerOrder({ status: "placed", payment_status: "failed" }), false);
  assert.equal(isVerifiedBuyerOrder({ status: "expired", payment_status: "unpaid" }), false);
  assert.equal(isVerifiedBuyerOrder({ status: "cancelled", payment_status: "unpaid" }), false);
  assert.equal(isVerifiedBuyerOrder({ status: "placed", payment_status: "Paid" }), false);
});

test("pickReviewOrderContext prefers a paid non-cancelled order that contains the product", () => {
  const unpaid: ReviewOrderSnapshot = {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    status: "placed",
    payment_status: "unpaid",
    product_ids: [productId],
  };
  const paid: ReviewOrderSnapshot = {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    status: "fulfilled",
    payment_status: "paid",
    product_ids: [productId, otherProductId],
  };
  const paidCancelled: ReviewOrderSnapshot = {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    status: "cancelled",
    payment_status: "paid",
    product_ids: [productId],
  };
  const otherOnly: ReviewOrderSnapshot = {
    id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    status: "placed",
    payment_status: "paid",
    product_ids: [otherProductId],
  };

  assert.equal(pickReviewOrderContext([], productId), null);
  assert.equal(pickReviewOrderContext([otherOnly], productId), null);

  const fromUnpaidOnly = pickReviewOrderContext([unpaid], productId);
  assert.deepEqual(fromUnpaidOnly, {
    orderId: unpaid.id,
    orderStatus: "placed",
    paymentStatus: "unpaid",
    verifiedBuyer: false,
  });

  const prefersPaid = pickReviewOrderContext([unpaid, paidCancelled, paid], productId);
  assert.deepEqual(prefersPaid, {
    orderId: paid.id,
    orderStatus: "fulfilled",
    paymentStatus: "paid",
    verifiedBuyer: true,
  });

  const paidCancelledOnly = pickReviewOrderContext([paidCancelled], productId);
  assert.deepEqual(paidCancelledOnly, {
    orderId: paidCancelled.id,
    orderStatus: "cancelled",
    paymentStatus: "paid",
    verifiedBuyer: false,
  });

  const newestMatchingWhenNoneVerified = pickReviewOrderContext(
    [unpaid, paidCancelled],
    productId,
  );
  assert.deepEqual(newestMatchingWhenNoneVerified, {
    orderId: unpaid.id,
    orderStatus: "placed",
    paymentStatus: "unpaid",
    verifiedBuyer: false,
  });

  const failedThenPending = pickReviewOrderContext(
    [
      {
        id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        status: "placed",
        payment_status: "failed",
        product_ids: [productId],
      },
      {
        id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
        status: "placed",
        payment_status: "pending",
        product_ids: [productId],
      },
    ],
    productId,
  );
  assert.equal(failedThenPending?.verifiedBuyer, false);
  assert.equal(failedThenPending?.orderId, "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee");
});

test("shortOrderId trims and keeps short ids, truncates longer ones", () => {
  assert.equal(shortOrderId(""), "");
  assert.equal(shortOrderId("   "), "");
  assert.equal(shortOrderId("abc"), "abc");
  assert.equal(shortOrderId("12345678"), "12345678");
  assert.equal(shortOrderId(" 12345678 "), "12345678");
  assert.equal(shortOrderId("123456789"), "12345678");
  assert.equal(shortOrderId("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"), "aaaaaaaa");
  assert.equal(shortOrderId("  abcd-efgh-ijkl  "), "abcd-efg");
});

test("formatReviewPaymentStatus and formatReviewOrderStatus capitalize known values and leave blanks empty", () => {
  assert.equal(formatReviewPaymentStatus(""), "");
  assert.equal(formatReviewPaymentStatus("paid"), "Paid");
  assert.equal(formatReviewPaymentStatus("unpaid"), "Unpaid");
  assert.equal(formatReviewPaymentStatus("failed"), "Failed");
  assert.equal(formatReviewPaymentStatus("pending"), "Pending");
  assert.equal(formatReviewPaymentStatus("mystery"), "Mystery");
  assert.equal(formatReviewPaymentStatus("Paid"), "Paid");

  assert.equal(formatReviewOrderStatus(""), "");
  assert.equal(formatReviewOrderStatus("placed"), "Placed");
  assert.equal(formatReviewOrderStatus("fulfilled"), "Fulfilled");
  assert.equal(formatReviewOrderStatus("cancelled"), "Cancelled");
  assert.equal(formatReviewOrderStatus("expired"), "Expired");
  assert.equal(formatReviewOrderStatus("unknown-status"), "Unknown-status");
  assert.equal(formatReviewOrderStatus("Placed"), "Placed");
});

test("mapListReviewRow maps nullish fields and coerces verified_buyer", () => {
  assert.deepEqual(
    mapListReviewRow({
      id: reviewId,
      rating: 5,
      body: "Calm cup.",
      verified_buyer: true,
    }),
    {
      id: reviewId,
      reviewer: "",
      rating: 5,
      location: "",
      body: "Calm cup.",
      verifiedBuyer: true,
    },
  );

  assert.deepEqual(
    mapListReviewRow({
      id: reviewId,
      reviewer: null,
      rating: 4,
      location: null,
      body: "Warm tin.",
      verified_buyer: false,
    }),
    {
      id: reviewId,
      reviewer: "",
      rating: 4,
      location: "",
      body: "Warm tin.",
      verifiedBuyer: false,
    },
  );

  assert.deepEqual(
    mapListReviewRow({
      id: reviewId,
      reviewer: "Buyer Test",
      rating: 3,
      location: "Kochi",
      body: "Short note.",
      verified_buyer: null,
    }),
    {
      id: reviewId,
      reviewer: "Buyer Test",
      rating: 3,
      location: "Kochi",
      body: "Short note.",
      verifiedBuyer: false,
    },
  );

  assert.deepEqual(
    mapListReviewRow({
      id: reviewId,
      reviewer: "Buyer Test",
      rating: 2,
      location: "Goa",
      body: "Seeded row.",
    }),
    {
      id: reviewId,
      reviewer: "Buyer Test",
      rating: 2,
      location: "Goa",
      body: "Seeded row.",
      verifiedBuyer: false,
    },
  );
});
