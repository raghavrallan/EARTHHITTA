/**
 * Resend email provider adapter (Phase 3 Wave 3B PR 3B.2).
 * Env var names only: EMAIL_PROVIDER, RESEND_API_KEY, EMAIL_FROM, EMAIL_DRY_RUN.
 * Never logs recipients, secrets, API keys, or full email bodies.
 */

const RESEND_EMAILS_URL = "https://api.resend.com/emails";

export type EmailProviderName = "resend";

export type EmailEnv = {
  EMAIL_PROVIDER?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL_DRY_RUN?: string;
  VERCEL_ENV?: string;
};

export type EmailProviderConfig = {
  provider: EmailProviderName;
  /** False when EMAIL_PROVIDER is set to a value other than `resend`. */
  supported: boolean;
  apiKey: string | null;
  from: string | null;
  dryRun: boolean;
};

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
};

export type SendEmailResult =
  | { ok: true; dryRun: true; providerMessageId: null }
  | { ok: true; dryRun: false; providerMessageId: string | null }
  | { ok: false; dryRun: false; error: string };

export type EmailLogger = {
  info: (message: string, meta?: Record<string, unknown>) => void;
  error: (message: string, meta?: Record<string, unknown>) => void;
};

export type SendEmailDeps = {
  env?: EmailEnv;
  fetch?: typeof fetch;
  logger?: EmailLogger;
  /** Outbox row id for dry-run logs (never log recipient/PII). */
  outboxId?: string;
  /** Template name for dry-run logs. */
  template?: string;
};

const defaultLogger: EmailLogger = {
  info: (message, meta) => {
    if (meta) {
      console.info(message, meta);
      return;
    }
    console.info(message);
  },
  error: (message, meta) => {
    if (meta) {
      console.error(message, meta);
      return;
    }
    console.error(message);
  },
};

function readEnv(env: EmailEnv | NodeJS.ProcessEnv, key: keyof EmailEnv): string | undefined {
  const value = env[key];
  return typeof value === "string" ? value : undefined;
}

/**
 * Dry-run is active when the API key is unset/blank, EMAIL_DRY_RUN is 'true',
 * or this is a Vercel preview and EMAIL_DRY_RUN is not explicitly 'false'.
 */
export function isEmailDryRun(env: EmailEnv | NodeJS.ProcessEnv = process.env): boolean {
  const apiKey = readEnv(env, "RESEND_API_KEY")?.trim() ?? "";
  if (!apiKey) return true;
  if (readEnv(env, "EMAIL_DRY_RUN") === "true") return true;
  if (readEnv(env, "VERCEL_ENV") === "preview" && readEnv(env, "EMAIL_DRY_RUN") !== "false") {
    return true;
  }
  return false;
}

export function parseEmailProviderConfig(
  env: EmailEnv | NodeJS.ProcessEnv = process.env,
): EmailProviderConfig {
  const rawProvider = (readEnv(env, "EMAIL_PROVIDER") ?? "").trim().toLowerCase();
  const provider: EmailProviderName = "resend";
  const supported = rawProvider === "" || rawProvider === "resend";
  const apiKey = readEnv(env, "RESEND_API_KEY")?.trim() || null;
  const from = readEnv(env, "EMAIL_FROM")?.trim() || null;
  return {
    provider,
    supported,
    apiKey,
    from,
    dryRun: isEmailDryRun(env),
  };
}

/** Short sanitized error for storage/logs — never include secrets, PII, or bodies. */
export function sanitizeProviderError(raw: unknown, status?: number): string {
  if (typeof status === "number" && (status < 200 || status >= 300)) {
    return `Email provider returned HTTP ${status}.`;
  }
  if (raw instanceof Error) {
    const message = raw.message.replace(/\s+/g, " ").trim().slice(0, 160);
    if (!message) return "Email provider request failed.";
    // Strip anything that looks like a bearer token or key fragment.
    const scrubbed = message
      .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
      .replace(/re_[A-Za-z0-9_]+/g, "[redacted]")
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted]");
    return scrubbed.slice(0, 160);
  }
  return "Email provider request failed.";
}

/**
 * Send one transactional email via Resend, or dry-run (zero HTTP) when configured.
 * Logs only template + outbox id in dry-run — never recipient, secrets, or bodies.
 */
export async function sendEmail(
  input: SendEmailInput,
  deps: SendEmailDeps = {},
): Promise<SendEmailResult> {
  const env = deps.env ?? process.env;
  const logger = deps.logger ?? defaultLogger;
  const config = parseEmailProviderConfig(env);

  if (!config.supported) {
    return { ok: false, dryRun: false, error: "Unsupported email provider." };
  }

  if (config.dryRun) {
    logger.info("email dry-run", {
      template: deps.template ?? null,
      outboxId: deps.outboxId ?? null,
    });
    return { ok: true, dryRun: true, providerMessageId: null };
  }

  if (!config.apiKey) {
    return { ok: false, dryRun: false, error: "Email provider is not configured." };
  }
  if (!config.from) {
    return { ok: false, dryRun: false, error: "Email from address is not configured." };
  }

  const doFetch = deps.fetch ?? fetch;

  try {
    const response = await doFetch(RESEND_EMAILS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": input.idempotencyKey,
      },
      body: JSON.stringify({
        from: config.from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });

    if (!response.ok) {
      return {
        ok: false,
        dryRun: false,
        error: sanitizeProviderError(undefined, response.status),
      };
    }

    let providerMessageId: string | null = null;
    try {
      const body = (await response.json()) as { id?: unknown };
      if (typeof body.id === "string" && body.id.trim()) {
        providerMessageId = body.id.trim();
      }
    } catch {
      providerMessageId = null;
    }

    return { ok: true, dryRun: false, providerMessageId };
  } catch (caught) {
    return {
      ok: false,
      dryRun: false,
      error: sanitizeProviderError(caught),
    };
  }
}
