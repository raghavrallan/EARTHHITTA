/**
 * Pure pay-again eligibility helpers (Phase 3 Wave 3C PR 3C.5).
 * Test monitor can unit-test these without DB. Resume never calls place_order
 * or changes stock; Razorpay create/stamp lives in checkout actions.
 */

/** 30-minute unpaid/failed placed window before expire_stale_orders. */
export const PAY_AGAIN_WINDOW_MS = 30 * 60 * 1000;

export type PayAgainRefusalReason =
  | "ineligible_status"
  | "paid"
  | "expired"
  | "window_elapsed"
  | "invalid_created_at";

export type PayAgainOrderSnapshot = {
  status: string;
  paymentStatus: string;
  expiredAt: string | Date | null | undefined;
  createdAt: string | Date;
};

export type PayAgainEligibilityResult =
  | { eligible: true }
  | { eligible: false; reason: PayAgainRefusalReason };

function createdAtMs(createdAt: string | Date): number {
  const created = createdAt instanceof Date ? createdAt : new Date(createdAt);
  return created.getTime();
}

function expiredAtPresent(expiredAt: string | Date | null | undefined): boolean {
  if (expiredAt == null || expiredAt === "") {
    return false;
  }
  if (expiredAt instanceof Date) {
    return !Number.isNaN(expiredAt.getTime());
  }
  const parsed = new Date(expiredAt);
  return !Number.isNaN(parsed.getTime());
}

/**
 * Remaining milliseconds in the pay-again window.
 * Returns 0 when createdAt is invalid or the window has elapsed (including exactly 30m).
 */
export function payAgainRemainingMs(
  order: Pick<PayAgainOrderSnapshot, "createdAt">,
  now: Date = new Date(),
): number {
  const createdMs = createdAtMs(order.createdAt);
  if (Number.isNaN(createdMs)) {
    return 0;
  }
  const remaining = PAY_AGAIN_WINDOW_MS - (now.getTime() - createdMs);
  return remaining > 0 ? remaining : 0;
}

/** Whole seconds remaining (floor). 0 when the window has elapsed. */
export function payAgainRemainingSeconds(
  order: Pick<PayAgainOrderSnapshot, "createdAt">,
  now: Date = new Date(),
): number {
  return Math.floor(payAgainRemainingMs(order, now) / 1000);
}

/** Whole minutes remaining (ceil of remaining seconds / 60), or 0 when elapsed. */
export function payAgainRemainingMinutes(
  order: Pick<PayAgainOrderSnapshot, "createdAt">,
  now: Date = new Date(),
): number {
  const seconds = payAgainRemainingSeconds(order, now);
  if (seconds <= 0) {
    return 0;
  }
  return Math.ceil(seconds / 60);
}

/**
 * Refusal reason when pay-again is not allowed.
 * Prefer paid / expired / window / invalid date over a generic status refusal.
 */
export function getPayAgainRefusalReason(
  order: PayAgainOrderSnapshot,
  now: Date = new Date(),
): PayAgainRefusalReason | null {
  if (order.paymentStatus === "paid") {
    return "paid";
  }
  if (expiredAtPresent(order.expiredAt) || order.status === "expired") {
    return "expired";
  }
  const createdMs = createdAtMs(order.createdAt);
  if (Number.isNaN(createdMs)) {
    return "invalid_created_at";
  }
  if (now.getTime() - createdMs >= PAY_AGAIN_WINDOW_MS) {
    return "window_elapsed";
  }
  if (order.status !== "placed") {
    return "ineligible_status";
  }
  if (order.paymentStatus !== "unpaid" && order.paymentStatus !== "failed") {
    return "ineligible_status";
  }
  return null;
}

/**
 * True ONLY when:
 * - status === 'placed'
 * - paymentStatus is unpaid or failed
 * - expiredAt is null/absent
 * - age is strictly under PAY_AGAIN_WINDOW_MS (&lt; 30 minutes)
 */
export function isOrderPayAgainEligible(
  order: PayAgainOrderSnapshot,
  now: Date = new Date(),
): boolean {
  return getPayAgainRefusalReason(order, now) === null;
}

export function evaluatePayAgainEligibility(
  order: PayAgainOrderSnapshot,
  now: Date = new Date(),
): PayAgainEligibilityResult {
  const reason = getPayAgainRefusalReason(order, now);
  if (reason === null) {
    return { eligible: true };
  }
  return { eligible: false, reason };
}

/** User-safe copy for refusal reasons (no DB / Razorpay details). */
export function payAgainRefusalMessage(reason: PayAgainRefusalReason): string {
  switch (reason) {
    case "paid":
      return "This order is already paid.";
    case "expired":
      return "This order has expired. Start a new order from your bag.";
    case "window_elapsed":
      return "The 30-minute payment window has ended. Start a new order from your bag.";
    case "invalid_created_at":
      return "This order cannot be paid again.";
    case "ineligible_status":
    default:
      return "This order cannot be paid again.";
  }
}
