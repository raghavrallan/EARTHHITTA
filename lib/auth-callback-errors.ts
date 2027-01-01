/**
 * Maps Auth provider `error` / `error_description` query values to a fixed
 * storefront query token. Never returns or echoes provider text.
 *
 * Allowlist outcomes:
 * - `denied` — access cancelled/denied
 * - `link` — any other provider error (expired/invalid/generic fallback)
 * - `null` — no provider error present
 */
export type AuthCallbackErrorToken = "link" | "denied";

const DENIED_CODES = new Set(["access_denied"]);

function normalizeToken(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

/**
 * Classify IdP error query params into a safe, allowlisted token for `/login?error=`.
 * Reads description only to classify known codes — never returns raw description.
 */
export function mapAuthCallbackError(
  error: string | null | undefined,
  errorDescription: string | null | undefined,
): AuthCallbackErrorToken | null {
  const code = normalizeToken(error);
  const description = normalizeToken(errorDescription);
  if (!code && !description) {
    return null;
  }

  if (DENIED_CODES.has(code) || DENIED_CODES.has(description)) {
    return "denied";
  }

  return "link";
}
