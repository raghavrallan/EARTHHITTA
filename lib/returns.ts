/**
 * Pure return-request eligibility and admin transition helpers (Phase 3 Wave 3C PR 3C.4).
 * Test monitor can unit-test these without DB. Stock restore stays in mark_order_returned.
 */

import { z } from "zod";

/** Days after shipment delivery (shipments.updated_at when status=delivered) a customer may request a return. */
export const RETURN_WINDOW_DAYS = 7;

export const RETURN_REQUEST_STATUSES = ["open", "approved", "rejected", "completed"] as const;

export type ReturnRequestStatus = (typeof RETURN_REQUEST_STATUSES)[number];

export const returnRequestStatusSchema = z.enum(RETURN_REQUEST_STATUSES);

/** Admin queue filter: all + each status. */
export const returnRequestStatusFilterSchema = z.enum([
  "all",
  "open",
  "approved",
  "rejected",
  "completed",
]);

export type ReturnRequestStatusFilter = z.infer<typeof returnRequestStatusFilterSchema>;

/** Statuses that block a new customer return request on the same order. */
export const BLOCKING_RETURN_STATUSES: readonly ReturnRequestStatus[] = [
  "open",
  "approved",
  "completed",
];

export type ReturnIneligibilityReason =
  | "not_paid"
  | "already_returned"
  | "not_delivered"
  | "outside_window"
  | "already_requested";

export type ReturnEligibilityResult =
  | { eligible: true }
  | { eligible: false; reason: ReturnIneligibilityReason };

/**
 * Parse `?status=` for `/admin/returns`. Unknown / blank → `all`.
 */
export function parseReturnRequestStatusFilter(
  raw: string | null | undefined,
): ReturnRequestStatusFilter {
  const parsed = returnRequestStatusFilterSchema.safeParse(
    typeof raw === "string" ? raw.trim().toLowerCase() : raw,
  );
  return parsed.success ? parsed.data : "all";
}

/** Map UI filter to DB status, or null when `all`. */
export function returnRequestStatusFilterToDb(
  filter: ReturnRequestStatusFilter,
): ReturnRequestStatus | null {
  return filter === "all" ? null : filter;
}

export function returnRequestStatusLabel(status: string): string {
  switch (status) {
    case "open":
      return "Open";
    case "approved":
      return "Approved";
    case "rejected":
      return "Rejected";
    case "completed":
      return "Completed";
    default:
      return status;
  }
}

/**
 * True when `now` is on or before `deliveredAt` + RETURN_WINDOW_DAYS
 * (matches SQL `now() <= shipments.updated_at + interval '7 days'`).
 */
export function isWithinReturnWindow(
  deliveredAt: string | Date,
  now: Date = new Date(),
  windowDays: number = RETURN_WINDOW_DAYS,
): boolean {
  const delivered = deliveredAt instanceof Date ? deliveredAt : new Date(deliveredAt);
  if (Number.isNaN(delivered.getTime())) {
    return false;
  }
  const windowEndMs = delivered.getTime() + windowDays * 24 * 60 * 60 * 1000;
  if (now.getTime() < delivered.getTime()) {
    return false;
  }
  return now.getTime() <= windowEndMs;
}

/** True when any existing request blocks a new intake. */
export function hasBlockingReturnRequest(
  statuses: readonly (ReturnRequestStatus | string)[],
): boolean {
  return statuses.some((status) =>
    (BLOCKING_RETURN_STATUSES as readonly string[]).includes(status),
  );
}

/**
 * Customer return eligibility:
 * paid + shipment delivered + returned_at null + within 7-day window + no open/approved/completed request.
 * Delivery timestamp is shipments.updated_at when status is delivered (repo has no orders.delivered_at).
 */
export function evaluateReturnRequestEligibility(input: {
  paymentStatus: string;
  returnedAt: string | null | undefined;
  shipmentStatus: string | null | undefined;
  deliveredAt: string | Date | null | undefined;
  existingStatuses: readonly (ReturnRequestStatus | string)[];
  now?: Date;
}): ReturnEligibilityResult {
  if (input.paymentStatus !== "paid") {
    return { eligible: false, reason: "not_paid" };
  }
  if (input.returnedAt != null) {
    return { eligible: false, reason: "already_returned" };
  }
  if ((input.shipmentStatus ?? "").trim() !== "delivered") {
    return { eligible: false, reason: "not_delivered" };
  }
  if (!input.deliveredAt || !isWithinReturnWindow(input.deliveredAt, input.now ?? new Date())) {
    return { eligible: false, reason: "outside_window" };
  }
  if (hasBlockingReturnRequest(input.existingStatuses)) {
    return { eligible: false, reason: "already_requested" };
  }
  return { eligible: true };
}

/** User-safe copy for ineligibility (account order page). */
export function returnIneligibilityMessage(reason: ReturnIneligibilityReason): string {
  switch (reason) {
    case "not_paid":
      return "Returns are available only for paid, delivered orders.";
    case "already_returned":
      return "This order was already marked returned.";
    case "not_delivered":
      return "You can request a return after the shipment is delivered.";
    case "outside_window":
      return `The ${RETURN_WINDOW_DAYS}-day return window after delivery has ended.`;
    case "already_requested":
      return "A return request is already open or resolved for this order.";
  }
}

/** Valid admin transitions for pure checks (SQL RPCs enforce the same). */
export function canApproveReturnRequest(status: string): boolean {
  return status === "open";
}

export function canRejectReturnRequest(status: string): boolean {
  return status === "open" || status === "approved";
}

export function canCompleteReturnRequest(status: string): boolean {
  return status === "approved";
}
