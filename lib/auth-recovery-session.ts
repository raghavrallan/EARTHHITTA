import { cache } from "react";
import { getValidatedAuthAccess } from "@/lib/auth-access";
import type { User } from "@supabase/supabase-js";

/** Recovery AMR must be this recent (seconds). Named once for page + action. */
export const RECOVERY_AMR_MAX_AGE_SECONDS = 15 * 60;

type AmrEntry = { method?: unknown; timestamp?: unknown };

/**
 * Decode a JWT payload without verifying the signature. Call only after
 * `getUser(accessToken)` has already validated that same access token string
 * with the Auth server. Never log the token or payload.
 */
function decodeJwtPayload(accessToken: string): Record<string, unknown> | null {
  const parts = accessToken.split(".");
  if (parts.length < 2 || !parts[1]) {
    return null;
  }
  try {
    const json = Buffer.from(parts[1], "base64url").toString("utf8");
    const payload = JSON.parse(json) as unknown;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return null;
    }
    return payload as Record<string, unknown>;
  } catch {
    return null;
  }
}

function asAmrEntries(value: unknown): AmrEntry[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((entry): entry is AmrEntry => Boolean(entry) && typeof entry === "object");
}

function recoveryAmrIsRecent(amr: unknown, nowSeconds: number): boolean {
  for (const entry of asAmrEntries(amr)) {
    // Recovery-only by design: accept method "recovery" only. amr "otp"
    // (e.g. verifyOtp type=recovery, or signup-confirm) is always rejected.
    // An HMAC recovery marker for otp is backlog — not implemented here.
    if (entry.method !== "recovery") {
      continue;
    }
    const timestamp = typeof entry.timestamp === "number" ? entry.timestamp : Number(entry.timestamp);
    if (!Number.isFinite(timestamp)) {
      continue;
    }
    const age = nowSeconds - timestamp;
    // Allow small clock skew; reject stale recovery AMR.
    if (age >= -60 && age <= RECOVERY_AMR_MAX_AGE_SECONDS) {
      return true;
    }
  }
  return false;
}

export type RecoverySession = {
  user: User;
};

/**
 * True recovery session for password reset.
 * 1. `getValidatedAuthAccess()` reads the cookie token locally, then
 *    `getUser(accessToken)` server-validates that exact JWT (`getClaims` off).
 * 2. Read `amr` from that same `accessToken` string (not a second getSession parse).
 * 3. Require method `recovery` within RECOVERY_AMR_MAX_AGE_SECONDS
 *    (otp is always rejected — recovery-only by design).
 * Password / OTP sessions fail this check. React `cache()` shares the one
 * getUser with getAuthUser / SessionChrome for the request.
 */
export const getRecoverySession = cache(async (): Promise<RecoverySession | null> => {
  const access = await getValidatedAuthAccess();
  if (!access?.accessToken) {
    return null;
  }

  const payload = decodeJwtPayload(access.accessToken);
  if (!payload || payload.sub !== access.user.id) {
    return null;
  }

  if (!recoveryAmrIsRecent(payload.amr, Math.floor(Date.now() / 1000))) {
    return null;
  }

  return { user: access.user };
});
