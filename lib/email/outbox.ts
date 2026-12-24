import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { sendEmail, type EmailEnv, type EmailLogger, type SendEmailDeps } from "@/lib/email/provider";
import { renderEmailTemplate } from "@/lib/email/templates";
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

/** Match ops_jobs: five attempts, then stay failed; one-minute backoff between retries. */
export const EMAIL_OUTBOX_MAX_ATTEMPTS = 5;
export const EMAIL_OUTBOX_RETRY_MS = 60_000;
/** Vercel Hobby timeout budget: claim/run at most 10 rows per cron tick. */
export const EMAIL_OUTBOX_BATCH_MAX = 10;
export const EMAIL_OUTBOX_BATCH_DEFAULT = 10;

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

export type SendOutboxRowResult =
  | { outcome: "sent"; dryRun: boolean }
  | { outcome: "failed"; dryRun: false; lastError: string; status: "queued" | "failed" }
  | { outcome: "skipped"; reason: "already_terminal" | "not_claimable" };

export type SendOutboxRowDeps = {
  env?: EmailEnv;
  fetch?: typeof fetch;
  logger?: EmailLogger;
  /** Override service client for tests (service-role update). */
  supabase?: ReturnType<typeof createServiceClient>;
  now?: () => number;
};

/** Counts from one cron/desk runner pass — never includes PII, bodies, or secrets. */
export type EmailOutboxBatchSummary = {
  claimed: number;
  sent: number;
  retried: number;
  failed: number;
  skipped: number;
};

export type RunEmailOutboxBatchDeps = SendOutboxRowDeps;

/**
 * Clamp a requested batch size to 1..EMAIL_OUTBOX_BATCH_MAX (default 10).
 * Matches `claim_email_outbox` SQL limits for Vercel Hobby.
 */
export function clampEmailOutboxBatchSize(
  batchSize: number | undefined = EMAIL_OUTBOX_BATCH_DEFAULT,
): number {
  const raw =
    typeof batchSize === "number" && Number.isFinite(batchSize)
      ? Math.trunc(batchSize)
      : EMAIL_OUTBOX_BATCH_DEFAULT;
  return Math.max(1, Math.min(EMAIL_OUTBOX_BATCH_MAX, raw));
}

/**
 * Constant-time Bearer check for `/api/ops/email` against `CRON_SECRET`.
 * Missing/blank secret or header → false. Never logs the secret.
 */
export function isEmailOutboxCronAuthorized(
  authorizationHeader: string | null,
  cronSecret: string | undefined = process.env.CRON_SECRET,
): boolean {
  if (!authorizationHeader || !cronSecret) return false;
  const received = Buffer.from(authorizationHeader);
  const expected = Buffer.from(`Bearer ${cronSecret}`);
  if (expected.length !== received.length) return false;
  return timingSafeEqual(expected, received);
}

function emptyBatchSummary(): EmailOutboxBatchSummary {
  return { claimed: 0, sent: 0, retried: 0, failed: 0, skipped: 0 };
}

/**
 * After a claimed `processing` row throws mid-send/update, re-queue or fail it
 * with the same 5-attempt / 60s contract so later claimed rows in the batch can run.
 * Never increments `attempts` again. Never logs PII.
 */
async function recoverClaimedOutboxRow(
  row: EmailOutboxRow,
  supabase: ReturnType<typeof createServiceClient>,
  nowMs: number,
  lastError: string,
): Promise<"queued" | "failed"> {
  const attempts = workingEmailOutboxAttempts(row);
  const failure = nextEmailOutboxAfterFailure(attempts, lastError, nowMs);
  const { error } = await supabase
    .from("email_outbox")
    .update({
      status: failure.status,
      last_error: failure.last_error,
      run_after: failure.run_after,
      attempts,
    })
    .eq("id", row.id);
  if (error) {
    throw new Error("Failed to update email outbox row.");
  }
  return failure.status;
}

function mapClaimedOutboxRow(raw: Record<string, unknown>): EmailOutboxRow {
  const payload = raw.payload;
  return {
    id: String(raw.id),
    template: String(raw.template),
    to_email: String(raw.to_email),
    order_id: raw.order_id == null ? null : String(raw.order_id),
    payload:
      payload && typeof payload === "object" && !Array.isArray(payload)
        ? (payload as Record<string, unknown>)
        : {},
    status: raw.status as EmailOutboxStatus,
    attempts: typeof raw.attempts === "number" ? raw.attempts : Number(raw.attempts ?? 0),
    idempotency_key: String(raw.idempotency_key),
    last_error: raw.last_error == null ? null : String(raw.last_error),
    run_after: String(raw.run_after),
    created_at: String(raw.created_at),
  };
}

/**
 * Sanitize an error for `email_outbox.last_error` / logs.
 * Never include recipients, secrets, auth headers, or full email bodies.
 */
export function sanitizeEmailOutboxError(raw: unknown): string {
  if (typeof raw === "string") {
    return scrubErrorText(raw);
  }
  if (raw instanceof Error) {
    return scrubErrorText(raw.message || "Email send failed.");
  }
  return "Email send failed.";
}

function scrubErrorText(message: string): string {
  const cleaned = message
    .replace(/\s+/g, " ")
    .trim()
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/re_[A-Za-z0-9_]+/g, "[redacted]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted]")
    .slice(0, 200);
  return cleaned || "Email send failed.";
}

/**
 * Pure next-status helper aligned with `runOpsJobs` / `ops_jobs`:
 * after a failed send, `attempts` is the post-claim count; when `attempts >= 5`
 * the row stays `failed`, otherwise it returns to `queued` with a 60s backoff.
 */
export function nextEmailOutboxAfterFailure(
  attempts: number,
  lastError: string,
  nowMs: number = Date.now(),
): {
  status: "queued" | "failed";
  last_error: string;
  run_after: string;
} {
  const failed = attempts >= EMAIL_OUTBOX_MAX_ATTEMPTS;
  return {
    status: failed ? "failed" : "queued",
    last_error: sanitizeEmailOutboxError(lastError),
    run_after: new Date(nowMs + EMAIL_OUTBOX_RETRY_MS).toISOString(),
  };
}

/**
 * Attempt count used for the failure cap.
 * Claim runner (3B.3) increments before send (`processing`); a direct send on
 * `queued` bumps locally so the first live failure does not leave attempts at 0.
 */
export function workingEmailOutboxAttempts(row: Pick<EmailOutboxRow, "status" | "attempts">): number {
  if (row.status === "processing") {
    return row.attempts;
  }
  return row.attempts + 1;
}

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

/**
 * Send one outbox row (dry-run or live Resend).
 * Dry-run: zero HTTP, mark `sent`, clear `last_error`, log template + row id only.
 * Live success: mark `sent`, clear `last_error`.
 * Live failure: sanitized `last_error`; re-queue with 60s backoff or `failed` at 5 attempts.
 * Keeps enqueue exports intact; never logs recipients, secrets, or full bodies.
 */
export async function sendOutboxRow(
  row: EmailOutboxRow,
  deps: SendOutboxRowDeps = {},
): Promise<SendOutboxRowResult> {
  if (row.status === "sent" || row.status === "failed") {
    return { outcome: "skipped", reason: "already_terminal" };
  }
  if (row.status !== "queued" && row.status !== "processing") {
    return { outcome: "skipped", reason: "not_claimable" };
  }

  const supabase = deps.supabase ?? createServiceClient();
  const nowMs = deps.now?.() ?? Date.now();

  let rendered;
  try {
    rendered = renderEmailTemplate(row.template, row.payload ?? {});
  } catch (caught) {
    const attempts = workingEmailOutboxAttempts(row);
    const failure = nextEmailOutboxAfterFailure(attempts, sanitizeEmailOutboxError(caught), nowMs);
    const { error } = await supabase
      .from("email_outbox")
      .update({
        status: failure.status,
        last_error: failure.last_error,
        run_after: failure.run_after,
        attempts,
      })
      .eq("id", row.id);
    if (error) {
      throw new Error("Failed to update email outbox row.");
    }
    return {
      outcome: "failed",
      dryRun: false,
      lastError: failure.last_error,
      status: failure.status,
    };
  }

  const sendDeps: SendEmailDeps = {
    env: deps.env,
    fetch: deps.fetch,
    logger: deps.logger,
    outboxId: row.id,
    template: row.template,
  };

  const result = await sendEmail(
    {
      to: row.to_email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      idempotencyKey: row.idempotency_key,
    },
    sendDeps,
  );

  if (result.ok) {
    const { error } = await supabase
      .from("email_outbox")
      .update({
        status: "sent",
        last_error: null,
      })
      .eq("id", row.id);
    if (error) {
      throw new Error("Failed to update email outbox row.");
    }
    return { outcome: "sent", dryRun: result.dryRun };
  }

  const attempts = workingEmailOutboxAttempts(row);
  const failure = nextEmailOutboxAfterFailure(attempts, result.error, nowMs);
  const { error } = await supabase
    .from("email_outbox")
    .update({
      status: failure.status,
      last_error: failure.last_error,
      run_after: failure.run_after,
      attempts,
    })
    .eq("id", row.id);
  if (error) {
    throw new Error("Failed to update email outbox row.");
  }

  return {
    outcome: "failed",
    dryRun: false,
    lastError: failure.last_error,
    status: failure.status,
  };
}

/**
 * Claim up to `batchSize` due queued rows via `claim_email_outbox` and send each.
 *
 * Attempt contract with the claim RPC:
 * - RPC sets `status = 'processing'` and increments `attempts` once.
 * - `sendOutboxRow` uses `workingEmailOutboxAttempts` so processing rows are
 *   not bumped again; 5th failure stays `failed`, else re-queues with 60s backoff.
 *
 * Returns counts only — never recipients, payloads, bodies, or secrets.
 * A throw on one claimed row is recovered (re-queue or fail) so remaining
 * rows in the same batch still run.
 */
export async function runEmailOutboxBatch(
  batchSize: number = EMAIL_OUTBOX_BATCH_DEFAULT,
  deps: RunEmailOutboxBatchDeps = {},
): Promise<EmailOutboxBatchSummary> {
  const limit = clampEmailOutboxBatchSize(batchSize);
  const supabase = deps.supabase ?? createServiceClient();
  const { data, error } = await supabase.rpc("claim_email_outbox", {
    p_batch_size: limit,
  });
  if (error) {
    throw new Error("Failed to claim email outbox rows.");
  }

  const rows = Array.isArray(data)
    ? (data as Record<string, unknown>[]).map(mapClaimedOutboxRow)
    : [];
  const summary = emptyBatchSummary();
  summary.claimed = rows.length;
  const nowMs = deps.now?.() ?? Date.now();

  for (const row of rows) {
    try {
      const result = await sendOutboxRow(row, { ...deps, supabase });
      if (result.outcome === "sent") {
        summary.sent += 1;
        continue;
      }
      if (result.outcome === "skipped") {
        summary.skipped += 1;
        continue;
      }
      if (result.status === "failed") {
        summary.failed += 1;
      } else {
        summary.retried += 1;
      }
    } catch (caught) {
      const lastError = sanitizeEmailOutboxError(caught);
      try {
        const status = await recoverClaimedOutboxRow(row, supabase, nowMs, lastError);
        if (status === "failed") {
          summary.failed += 1;
        } else {
          summary.retried += 1;
        }
      } catch {
        // Leave the row as claimed; still process the rest of the batch.
        summary.failed += 1;
      }
    }
  }

  return summary;
}
