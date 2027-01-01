import { cache } from "react";
import { getAuthUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { User } from "@supabase/supabase-js";

/** Recovery AMR must be this recent (seconds). Named once for page + action. */
export const RECOVERY_AMR_MAX_AGE_SECONDS = 15 * 60;

type AmrEntry = { method?: unknown; timestamp?: unknown };

/**
 * Decode a JWT payload without verifying the signature. Call only after
 * `getAuthUser()` / `auth.getUser()` has already validated the same access
 * token with the Auth server. Never log the token or payload.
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
 * 1. `getAuthUser()` server-validates the JWT (`getClaims` stays off).
 * 2. Read `amr` from that same session access token (`getSession` is local).
 * 3. Require method `recovery` within RECOVERY_AMR_MAX_AGE_SECONDS.
 * Password / OTP sessions fail this check. React `cache()` shares one
 * getUser + one local getSession with the rest of the render.
 */
export const getRecoverySession = cache(async (): Promise<RecoverySession | null> => {
  const user = await getAuthUser();
  if (!user) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const accessToken = session?.access_token;
  if (!accessToken || session?.user?.id !== user.id) {
    return null;
  }

  const payload = decodeJwtPayload(accessToken);
  if (!payload || payload.sub !== user.id) {
    return null;
  }

  if (!recoveryAmrIsRecent(payload.amr, Math.floor(Date.now() / 1000))) {
    return null;
  }

  return { user };
});
