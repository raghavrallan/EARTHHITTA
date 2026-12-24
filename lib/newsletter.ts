import { createHmac, timingSafeEqual } from "node:crypto";
import { absoluteUrl } from "@/lib/seo";

/** Env var **name** for HMAC signing of unsubscribe tokens. Never log or commit its value. */
export const NEWSLETTER_UNSUBSCRIBE_SECRET_ENV = "NEWSLETTER_UNSUBSCRIBE_SECRET";

export type NewsletterStatusFilter = "all" | "active" | "unsubscribed";

export type NewsletterSubscriberStatus = "active" | "unsubscribed";

export interface NewsletterCsvRow {
  email: string;
  created_at: string;
  unsubscribed_at: string | null;
}

const statusFilterSchema = new Set<NewsletterStatusFilter>(["all", "active", "unsubscribed"]);

/** Leading characters that spreadsheets may treat as formulas (RFC 4180 + injection guard). */
const csvFormulaRiskPattern = /^[=+\-@\t\r]/;

/**
 * Normalize an email the same way subscribe does: trim + lowercase.
 * Does not validate shape — callers that insert should still use emailSchema.
 */
export function normalizeNewsletterEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Read the signing secret; empty / unset → null (fail closed). */
export function getNewsletterUnsubscribeSecret(
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const value = env[NEWSLETTER_UNSUBSCRIBE_SECRET_ENV]?.trim();
  return value ? value : null;
}

function hmacBase64Url(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message, "utf8").digest("base64url");
}

function buffersEqual(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

/**
 * Build a signed unsubscribe token: base64url(email).base64url(HMAC-SHA256(secret, email)).
 * Email is normalized (lowercased) before signing.
 */
export function signNewsletterUnsubscribeToken(email: string, secret: string): string {
  const normalized = normalizeNewsletterEmail(email);
  if (!normalized || !secret) {
    throw new Error("Cannot sign a newsletter unsubscribe token without an email and secret.");
  }
  const payload = Buffer.from(normalized, "utf8").toString("base64url");
  const signature = hmacBase64Url(secret, normalized);
  return `${payload}.${signature}`;
}

/**
 * Verify a signed token. Returns the normalized email on success, otherwise null.
 * Fail closed when the secret is missing/empty or the token is missing/malformed/tampered.
 */
export function verifyNewsletterUnsubscribeToken(
  token: string | null | undefined,
  secret: string | null | undefined,
): string | null {
  if (!token || !secret) {
    return null;
  }
  const trimmed = token.trim();
  if (!trimmed) {
    return null;
  }
  const dot = trimmed.indexOf(".");
  if (dot <= 0 || dot === trimmed.length - 1) {
    return null;
  }
  // Exactly one separator: payload.signature
  if (trimmed.indexOf(".", dot + 1) !== -1) {
    return null;
  }
  const payload = trimmed.slice(0, dot);
  const signature = trimmed.slice(dot + 1);
  if (!payload || !signature) {
    return null;
  }

  let email: string;
  try {
    email = Buffer.from(payload, "base64url").toString("utf8");
  } catch {
    return null;
  }
  const normalized = normalizeNewsletterEmail(email);
  if (!normalized || normalized !== email) {
    // Payload must already be the normalized form used at signing time.
    return null;
  }

  const expected = hmacBase64Url(secret, normalized);
  if (!buffersEqual(Buffer.from(signature), Buffer.from(expected))) {
    return null;
  }
  return normalized;
}

/**
 * Absolute unsubscribe URL using NEXT_PUBLIC_SITE_URL / siteOrigin via absoluteUrl.
 * Path: /api/newsletter/unsubscribe?token=...
 */
export function buildNewsletterUnsubscribeUrl(email: string, secret: string): string {
  const token = signNewsletterUnsubscribeToken(email, secret);
  return absoluteUrl(`/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}`);
}

export function parseNewsletterStatusFilter(
  value: string | null | undefined,
): NewsletterStatusFilter {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (statusFilterSchema.has(raw as NewsletterStatusFilter)) {
    return raw as NewsletterStatusFilter;
  }
  return "all";
}

export function newsletterSubscriberStatus(
  unsubscribedAt: string | null | undefined,
): NewsletterSubscriberStatus {
  return unsubscribedAt ? "unsubscribed" : "active";
}

export function newsletterStatusLabel(status: NewsletterSubscriberStatus): string {
  return status === "unsubscribed" ? "Unsubscribed" : "Active";
}

/** Escape one CSV cell: neutralize formula injection, then RFC 4180 quote when needed. */
export function newsletterCsvEscape(value: string): string {
  let cell = value;
  const formulaRisk = csvFormulaRiskPattern.test(cell);
  if (formulaRisk) {
    cell = `'${cell}`;
  }
  if (formulaRisk || /[",\n\r]/.test(cell)) {
    return `"${cell.replaceAll('"', '""')}"`;
  }
  return cell;
}

const newsletterCsvHeader = ["Email", "Subscribed at", "Status", "Unsubscribed at"] as const;

/** Build a UTF-8 CSV of newsletter subscribers (PII — admin export only). */
export function buildNewsletterCsv(rows: NewsletterCsvRow[]): string {
  const lines = [newsletterCsvHeader.join(",")];
  for (const row of rows) {
    const status = newsletterSubscriberStatus(row.unsubscribed_at);
    lines.push(
      [
        row.email,
        row.created_at,
        newsletterStatusLabel(status),
        row.unsubscribed_at ?? "",
      ]
        .map((field) => newsletterCsvEscape(field))
        .join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}
