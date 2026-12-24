/**
 * Pure stock-ledger helpers (Phase 3 Wave 3E PR 3E.1).
 * Reason labels, delta math, and formatting — unit-testable without DB.
 */

export const STOCK_LEDGER_REASONS = [
  "place",
  "cancel",
  "expire",
  "return",
  "adjust",
  "bulk",
] as const;

export type StockLedgerReason = (typeof STOCK_LEDGER_REASONS)[number];

export function isStockLedgerReason(value: unknown): value is StockLedgerReason {
  return (
    typeof value === "string" &&
    (STOCK_LEDGER_REASONS as readonly string[]).includes(value)
  );
}

/** True when both values are non-negative safe integers and differ. */
export function shouldRecordStockDelta(
  previousStock: unknown,
  nextStock: unknown,
): boolean {
  if (!isNonNegativeInt(previousStock) || !isNonNegativeInt(nextStock)) {
    return false;
  }
  return previousStock !== nextStock;
}

/**
 * Signed stock change for a desk adjust.
 * Throws when either value is not a non-negative integer.
 */
export function computeStockDelta(previousStock: unknown, nextStock: unknown): number {
  if (!isNonNegativeInt(previousStock) || !isNonNegativeInt(nextStock)) {
    throw new Error("Stock values must be non-negative integers.");
  }
  return nextStock - previousStock;
}

/** Human-readable signed delta (`+3`, `-1`, `0`). */
export function formatStockDelta(delta: number): string {
  if (!Number.isSafeInteger(delta)) {
    throw new Error("Delta must be a safe integer.");
  }
  if (delta > 0) {
    return `+${delta}`;
  }
  return String(delta);
}

export function stockLedgerReasonLabel(reason: string): string {
  switch (reason) {
    case "place":
      return "Order placed";
    case "cancel":
      return "Order cancelled";
    case "expire":
      return "Order expired";
    case "return":
      return "Order returned";
    case "adjust":
      return "Manual adjust";
    case "bulk":
      return "Bulk adjust";
    default:
      return reason;
  }
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
