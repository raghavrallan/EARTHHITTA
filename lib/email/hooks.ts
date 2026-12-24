/**
 * Payment / expiry transactional email hooks (Phase 3 Wave 3B PR 3B.4).
 * Pure key/payload builders + best-effort enqueue so webhook and expiry paths
 * never fail when the outbox write fails. Never logs recipients, payloads, or secrets.
 */

// Relative import so feature-test stubs for `@/lib/email/outbox` (ops/email route)
// do not replace this module's enqueue helper when the Razorpay webhook loads hooks.
import {
  enqueueEmailOutbox,
  sanitizeEmailOutboxError,
  type EnqueueEmailOutboxInput,
  type EnqueueEmailOutboxResult,
} from "./outbox.ts";

export type OrderEmailKind = "confirmation" | "failed" | "expired";

export type OrderEmailOrderFields = {
  id: string;
  email: string;
  full_name?: string | null;
  id_text?: string | null;
};

export type EmailHookLogger = {
  error: (message: string, meta?: Record<string, unknown>) => void;
};

export type EnqueueEmailOutboxBestEffortDeps = {
  enqueue?: (input: EnqueueEmailOutboxInput) => Promise<EnqueueEmailOutboxResult>;
  logger?: EmailHookLogger;
};

const defaultHookLogger: EmailHookLogger = {
  error: (message, meta) => {
    if (meta) {
      console.error(message, meta);
      return;
    }
    console.error(message);
  },
};

/**
 * Idempotency keys for payment/expiry hooks:
 * `order:{id}:confirmation` | `order:{id}:failed` | `order:{id}:expired`.
 */
export function orderEmailIdempotencyKey(orderId: string, kind: OrderEmailKind): string {
  return `order:${orderId}:${kind}`;
}

/** Template name for a payment/expiry hook kind. */
export function orderEmailTemplate(kind: OrderEmailKind): "order_confirmation" | "payment_failed" | "order_expired" {
  switch (kind) {
    case "confirmation":
      return "order_confirmation";
    case "failed":
      return "payment_failed";
    case "expired":
      return "order_expired";
  }
}

/**
 * Payload for order confirmation / payment-failed / expired templates.
 * Keys match `lib/email/templates.ts` (`orderId`, `orderIdText`, `fullName`).
 */
export function buildOrderEmailPayload(
  order: Pick<OrderEmailOrderFields, "id" | "full_name" | "id_text">,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    orderId: order.id,
  };
  const idText = typeof order.id_text === "string" ? order.id_text.trim() : "";
  if (idText) {
    payload.orderIdText = idText;
  }
  const fullName = typeof order.full_name === "string" ? order.full_name.trim() : "";
  if (fullName) {
    payload.fullName = fullName;
  }
  return payload;
}

/** Build a validated enqueue input for one payment/expiry hook. */
export function buildOrderEmailEnqueueInput(
  order: OrderEmailOrderFields,
  kind: OrderEmailKind,
): EnqueueEmailOutboxInput {
  return {
    template: orderEmailTemplate(kind),
    toEmail: order.email,
    idempotencyKey: orderEmailIdempotencyKey(order.id, kind),
    orderId: order.id,
    payload: buildOrderEmailPayload(order),
  };
}

/**
 * Best-effort outbox enqueue: catches all errors, logs template + orderId +
 * sanitized message only (never to_email, payload, or secrets), returns null on failure.
 */
export async function enqueueEmailOutboxBestEffort(
  input: EnqueueEmailOutboxInput,
  deps: EnqueueEmailOutboxBestEffortDeps = {},
): Promise<EnqueueEmailOutboxResult | null> {
  const enqueue = deps.enqueue ?? enqueueEmailOutbox;
  const logger = deps.logger ?? defaultHookLogger;
  try {
    return await enqueue(input);
  } catch (caught) {
    logger.error("[email] outbox enqueue failed", {
      template: typeof input.template === "string" ? input.template : null,
      orderId: input.orderId ?? null,
      error: sanitizeEmailOutboxError(caught),
    });
    return null;
  }
}

/** Enqueue order confirmation (`order:{id}:confirmation`) best-effort. */
export async function enqueueOrderConfirmationEmail(
  order: OrderEmailOrderFields,
  deps: EnqueueEmailOutboxBestEffortDeps = {},
): Promise<EnqueueEmailOutboxResult | null> {
  return enqueueEmailOutboxBestEffort(buildOrderEmailEnqueueInput(order, "confirmation"), deps);
}

/** Enqueue payment-failed (`order:{id}:failed`) best-effort. */
export async function enqueueOrderPaymentFailedEmail(
  order: OrderEmailOrderFields,
  deps: EnqueueEmailOutboxBestEffortDeps = {},
): Promise<EnqueueEmailOutboxResult | null> {
  return enqueueEmailOutboxBestEffort(buildOrderEmailEnqueueInput(order, "failed"), deps);
}

/** Enqueue order-expired (`order:{id}:expired`) best-effort (TS callers / tests). */
export async function enqueueOrderExpiredEmail(
  order: OrderEmailOrderFields,
  deps: EnqueueEmailOutboxBestEffortDeps = {},
): Promise<EnqueueEmailOutboxResult | null> {
  return enqueueEmailOutboxBestEffort(buildOrderEmailEnqueueInput(order, "expired"), deps);
}
