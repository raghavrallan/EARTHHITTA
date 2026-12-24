import { z } from "zod";
import { createServiceClient } from "@/lib/supabase/service";

/** Outbox row lifecycle used by enqueue (3B.1), send (3B.2), and claim/retry (3B.3). */
export type EmailOutboxStatus = "queued" | "processing" | "sent" | "failed";

export type EmailOutboxRow = {
  id: string;
  template: string;
  to_email: string;
  order_id: string | null;
  payload: Record<string, unknown>;
  status: EmailOutboxStatus;
  attempts: number;
  idempotency_key: string;
  last_error: string | null;
  run_after: string;
  created_at: string;
};

export const enqueueEmailOutboxSchema = z.object({
  template: z.string().trim().min(1, "template is required.").max(120),
  toEmail: z.string().trim().toLowerCase().pipe(z.email()),
  idempotencyKey: z.string().trim().min(1, "idempotencyKey is required.").max(240),
  orderId: z.uuid().nullable().optional(),
  payload: z.record(z.string(), z.unknown()).optional().default({}),
  runAfter: z.union([z.iso.datetime(), z.date()]).optional(),
});

export type EnqueueEmailOutboxInput = z.input<typeof enqueueEmailOutboxSchema>;
export type EnqueueEmailOutboxParsed = z.output<typeof enqueueEmailOutboxSchema>;

export type EnqueueEmailOutboxResult = {
  id: string;
};

/**
 * Enqueue a transactional email via service-role `enqueue_email_outbox`.
 * Duplicate `idempotencyKey` returns the existing row id (no second insert).
 * Never logs recipient addresses, payloads, or secrets.
 */
export async function enqueueEmailOutbox(
  input: EnqueueEmailOutboxInput,
): Promise<EnqueueEmailOutboxResult> {
  const parsed = enqueueEmailOutboxSchema.parse(input);
  const supabase = createServiceClient();

  const runAfter =
    parsed.runAfter === undefined
      ? undefined
      : parsed.runAfter instanceof Date
        ? parsed.runAfter.toISOString()
        : parsed.runAfter;

  const { data, error } = await supabase.rpc("enqueue_email_outbox", {
    p_template: parsed.template,
    p_to_email: parsed.toEmail,
    p_idempotency_key: parsed.idempotencyKey,
    p_order_id: parsed.orderId ?? null,
    p_payload: parsed.payload,
    ...(runAfter !== undefined ? { p_run_after: runAfter } : {}),
  });

  if (error) {
    throw new Error("Failed to enqueue email outbox row.");
  }

  if (typeof data !== "string" || !data) {
    throw new Error("Failed to enqueue email outbox row.");
  }

  return { id: data };
}
