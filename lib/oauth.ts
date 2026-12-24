import { z } from "zod";
import { loginPath } from "@/lib/navigation";

/** Max length for an OAuth authorization_id (UUID or URL-safe token). */
export const AUTHORIZATION_ID_MAX_LENGTH = 128;

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/**
 * Non-empty UUID or URL-safe token (RFC 3986 unreserved). Rejects whitespace,
 * control characters, empty, overlong, and other malformed values.
 */
export const authorizationIdSchema = z
  .string()
  .min(1)
  .max(AUTHORIZATION_ID_MAX_LENGTH)
  .refine((value) => !/\s/.test(value) && !CONTROL_CHARS.test(value), {
    message: "authorization_id must not contain whitespace or control characters",
  })
  .refine((value) => /^[A-Za-z0-9][A-Za-z0-9._~-]*$/.test(value), {
    message: "authorization_id must be a UUID or URL-safe token",
  });

export function isValidAuthorizationId(value: unknown): value is string {
  return authorizationIdSchema.safeParse(value).success;
}

/** Returns a validated authorization_id or null. */
export function parseAuthorizationId(value: unknown): string | null {
  const parsed = authorizationIdSchema.safeParse(
    typeof value === "string" ? value.trim() : value,
  );
  return parsed.success ? parsed.data : null;
}

/** In-app consent path with a validated authorization_id query. */
export function buildOAuthConsentPath(authorizationId: string): string {
  const id = parseAuthorizationId(authorizationId);
  if (!id) {
    return "/oauth/consent";
  }
  return `/oauth/consent?authorization_id=${encodeURIComponent(id)}`;
}

/** Login redirect that returns to the consent page after sign-in. */
export function buildOAuthLoginRedirect(authorizationId: string): string {
  return loginPath(buildOAuthConsentPath(authorizationId));
}

const OAUTH_SCOPE_LABELS: Record<string, string> = {
  openid: "Sign you in (OpenID)",
  profile: "View your profile name and picture",
  email: "View your email address",
  phone: "View your phone number",
  offline_access: "Stay connected when you are offline",
};

/** Split a space-separated OIDC scope string into unique non-empty tokens. */
export function parseOAuthScopes(scope: unknown): string[] {
  if (typeof scope !== "string" || !scope.trim()) {
    return [];
  }
  const seen = new Set<string>();
  const scopes: string[] = [];
  for (const part of scope.trim().split(/\s+/)) {
    if (!part || seen.has(part)) {
      continue;
    }
    seen.add(part);
    scopes.push(part);
  }
  return scopes;
}

/** Human-readable label for one OIDC scope token. */
export function formatOAuthScopeLabel(scope: string): string {
  const key = scope.trim().toLowerCase();
  if (!key) {
    return "Additional access";
  }
  const known = OAUTH_SCOPE_LABELS[key];
  if (known) {
    return known;
  }
  const cleaned = key.replace(/[_-]+/g, " ").trim();
  if (!cleaned) {
    return "Additional access";
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Accept https: URLs and local-dev http://localhost / http://127.0.0.1.
 * Reject javascript:, data:, vbscript:, non-local http:, relatives, and junk.
 */
export function isValidOAuthRedirectUrl(url: unknown): boolean {
  if (typeof url !== "string" || url.length === 0 || url.length > 2048) {
    return false;
  }
  if (CONTROL_CHARS.test(url)) {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol === "https:") {
    return Boolean(parsed.hostname);
  }
  if (parsed.protocol === "http:") {
    const host = parsed.hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1";
  }
  return false;
}
