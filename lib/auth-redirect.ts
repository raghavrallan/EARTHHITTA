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

function trimOrigin(value: string | null | undefined): string | null {
  const trimmed = value?.trim().replace(/\/$/, "") ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Canonical storefront origin for Auth email links and /auth/callback redirects.
 * Production always uses NEXT_PUBLIC_SITE_URL when set, else the production site
 * origin — never the request Host (which can be a *.vercel.app deployment URL).
 * Local / non-production may fall back to requestOrigin (e.g. localhost).
 */
export function authRedirectOrigin(opts: AuthCallbackUrlOptions = {}): string {
  const siteUrl = trimOrigin(
    opts.siteUrl !== undefined ? opts.siteUrl : process.env.NEXT_PUBLIC_SITE_URL,
  );
  if (siteUrl) {
    return siteUrl;
  }

  const vercelEnv =
    opts.vercelEnv !== undefined ? opts.vercelEnv : process.env.VERCEL_ENV;
  if (vercelEnv === "production") {
    return (
      trimOrigin(opts.productionOrigin) ?? PRODUCTION_SITE_ORIGIN.replace(/\/$/, "")
    );
  }

  const requestOrigin = trimOrigin(opts.requestOrigin);
  if (requestOrigin) {
    return requestOrigin;
  }

  return PRODUCTION_SITE_ORIGIN.replace(/\/$/, "");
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
