import { safeNext } from "@/lib/navigation";
import { PRODUCTION_SITE_ORIGIN } from "@/lib/seo";

export type AuthCallbackUrlOptions = {
  /** Request Host origin (e.g. http://localhost:3000). Used only when not production and NEXT_PUBLIC_SITE_URL is unset. */
  requestOrigin?: string | null;
  /** Injectable stand-in for NEXT_PUBLIC_SITE_URL. */
  siteUrl?: string | null;
  /** Injectable stand-in for VERCEL_ENV. */
  vercelEnv?: string | null;
  /** Injectable stand-in for PRODUCTION_SITE_ORIGIN when site URL is unset in production. */
  productionOrigin?: string | null;
};

/**
 * Accept only an absolute http(s) origin. Strips trailing slashes and any path
 * so a misconfigured NEXT_PUBLIC_SITE_URL cannot produce a broken callback URL
 * or throw inside `new URL(path, origin)`.
 */
function parseHttpOrigin(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Canonical storefront origin for Auth email links and /auth/callback redirects.
 * Production always uses NEXT_PUBLIC_SITE_URL when set, else the production site
 * origin — never the request Host (which can be a *.vercel.app deployment URL).
 * Local / non-production may fall back to requestOrigin (e.g. localhost).
 */
export function authRedirectOrigin(opts: AuthCallbackUrlOptions = {}): string {
  const siteUrl = parseHttpOrigin(
    opts.siteUrl !== undefined ? opts.siteUrl : process.env.NEXT_PUBLIC_SITE_URL,
  );
  if (siteUrl) {
    return siteUrl;
  }

  const vercelEnv =
    opts.vercelEnv !== undefined ? opts.vercelEnv : process.env.VERCEL_ENV;
  if (vercelEnv === "production") {
    return parseHttpOrigin(opts.productionOrigin) ?? PRODUCTION_SITE_ORIGIN;
  }

  const requestOrigin = parseHttpOrigin(opts.requestOrigin);
  if (requestOrigin) {
    return requestOrigin;
  }

  return PRODUCTION_SITE_ORIGIN;
}

/**
 * Absolute Auth callback URL with a sanitized, URL-encoded `next` query.
 * Defaults `next` to `/account` when missing or unsafe.
 */
export function authCallbackUrl(
  nextPath?: string | null,
  opts: AuthCallbackUrlOptions = {},
): string {
  const next = safeNext(nextPath);
  const origin = authRedirectOrigin(opts);
  return `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
}
