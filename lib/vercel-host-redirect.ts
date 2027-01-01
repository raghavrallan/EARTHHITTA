/**
 * Production-only next.config redirects: any Host matching *.vercel.app
 * permanently 308s to https://www.earthhitta.com (same path + query).
 *
 * Gated on VERCEL_ENV === "production" at build time so Preview
 * deployments (also *.vercel.app) keep working. Excludes /api and /_next
 * so cron/webhook callers and Next internals are not redirected.
 */

export const CANONICAL_SITE_ORIGIN = "https://www.earthhitta.com";

/** Host `has.value` — Next anchors with ^…$ (see matchHas). */
export const VERCEL_APP_HOST_PATTERN = ".*\\.vercel\\.app";

/**
 * Path source that matches every route except `/api` (+ nested) and
 * `/_next` (+ nested). Named `:path` is reused in the destination.
 */
export const VERCEL_APP_REDIRECT_SOURCE =
  "/:path((?!api(?:/|$)|_next(?:/|$)).*)";

export type VercelAppHostRedirect = {
  source: string;
  has: Array<{ type: "host"; value: string }>;
  destination: string;
  permanent: true;
};

/**
 * Redirect rules for next.config `redirects()`. Empty unless
 * `vercelEnv === "production"`.
 */
export function vercelAppHostRedirects(
  vercelEnv: string | undefined = process.env.VERCEL_ENV,
): VercelAppHostRedirect[] {
  if (vercelEnv !== "production") {
    return [];
  }

  return [
    {
      source: VERCEL_APP_REDIRECT_SOURCE,
      has: [{ type: "host", value: VERCEL_APP_HOST_PATTERN }],
      destination: `${CANONICAL_SITE_ORIGIN}/:path`,
      permanent: true,
    },
  ];
}
