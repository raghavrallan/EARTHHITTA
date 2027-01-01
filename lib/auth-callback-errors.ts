/**
 * Maps Auth provider `error` / `error_description` query values to a fixed
 * storefront query token. Never returns or echoes provider text.
 *
 * Allowlist outcomes:
 * - `denied` — access cancelled/denied
 * - `link` — expired/invalid OTP or any other provider error (generic fallback)
 * - `null` — no provider error present
 */
export type AuthCallbackErrorToken = "link" | "denied";

const DENIED_CODES = new Set(["access_denied"]);
const EXPIRED_CODES = new Set(["otp_expired", "expired_token", "flow_state_expired"]);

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

  if (
    EXPIRED_CODES.has(code) ||
    EXPIRED_CODES.has(description) ||
    description.includes("otp_expired") ||
    description.includes("expired")
  ) {
    return "link";
  }

  return "link";
}
