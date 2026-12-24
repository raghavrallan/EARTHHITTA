/**
 * Pure helpers for HTTP security headers, CSP, safe post-login redirects,
 * and same-origin checks for cookie-authenticated JSON mutations.
 * No secrets. Safe to import from next.config.ts and route handlers.
 */

export type SecurityHeader = { key: string; value: string };

export type BuildSecurityHeadersOptions = {
  /** When true, include Strict-Transport-Security (HTTPS / production hosts). */
  includeHsts?: boolean;
  /** Extra https image hostnames (no scheme), e.g. from images.remotePatterns. */
  imageHosts?: string[];
  /**
   * Prefer enforceable CSP. Report-only is available only if a future directive
   * needs a soft rollout; 3G.1 ships Content-Security-Policy (enforce).
   */
  reportOnly?: boolean;
};

const CONTROL_OR_SPACE = /[\u0000-\u001f\u007f\s]/;

/** Default image hosts mirrored from next.config.ts remotePatterns. */
export const DEFAULT_IMAGE_HOSTS = [
  "lh3.googleusercontent.com",
  "yagjnglohlhdazcabxvv.supabase.co",
] as const;

/**
 * Hostnames allowed for next/image, derived the same way as next.config.ts.
 * Falls back to the known hosted project hostname when the env URL is missing
 * or unparsable. Never logs or embeds secret values.
 */
export function imageHostsFromEnv(
  supabaseUrl: string | undefined = process.env.NEXT_PUBLIC_SUPABASE_URL,
): string[] {
  const hosts = new Set<string>(["lh3.googleusercontent.com"]);
  if (supabaseUrl) {
    try {
      hosts.add(new URL(supabaseUrl).hostname);
      return [...hosts];
    } catch {
      // fall through
    }
  }
  hosts.add("yagjnglohlhdazcabxvv.supabase.co");
  return [...hosts];
}

/**
 * Whether a post-auth `next` / `redirectTo` value is a same-app relative path.
 * Rejects protocol-relative URLs, absolute URLs, backslash tricks, scheme
 * injections, control characters / CR-LF, and encoded variants of the same.
 */
export function isSafeRedirectPath(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) {
    return false;
  }
  if (!value.startsWith("/")) {
    return false;
  }
  if (value.startsWith("//") || value.includes("\\") || value.includes("://")) {
    return false;
  }
  if (CONTROL_OR_SPACE.test(value)) {
    return false;
  }
  // Block scheme-like prefixes after the leading slash (javascript:, data:, …).
  if (/^\/[a-z][a-z0-9+.-]*:/i.test(value)) {
    return false;
  }

  let decoded = value;
  try {
    // Decode once to catch /%2f%2fevil and %0d%0a Location tricks.
    decoded = decodeURIComponent(value);
  } catch {
    return false;
  }
  if (decoded !== value) {
    if (
      !decoded.startsWith("/") ||
      decoded.startsWith("//") ||
      decoded.includes("\\") ||
      decoded.includes("://") ||
      CONTROL_OR_SPACE.test(decoded) ||
      /^\/[a-z][a-z0-9+.-]*:/i.test(decoded)
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Canonical safe-redirect sanitizer. Falls back to a relative in-app default.
 * Prefer this (or `safeNext` in lib/navigation.ts, which delegates here) wherever
 * a `next` / `redirectTo` query or form field is consumed.
 */
export function sanitizeNextPath(value: unknown, fallback = "/account"): string {
  return isSafeRedirectPath(value) ? value : fallback;
}

/**
 * Same-origin gate for browser JSON mutations that rely on session cookies.
 * Requires Origin (preferred) or Referer to match the request Host.
 * Missing both → reject (fail closed). Never logs headers or bodies.
 */
export function isSameOriginMutation(
  request: { headers: { get(name: string): string | null } },
  allowedOrigins: string[] = [],
): boolean {
  const host = request.headers.get("host")?.trim().toLowerCase();
  if (!host) {
    return false;
  }

  const originHeader = request.headers.get("origin")?.trim();
  if (originHeader) {
    return originMatchesHost(originHeader, host, allowedOrigins);
  }

  const referer = request.headers.get("referer")?.trim();
  if (referer) {
    try {
      return originMatchesHost(new URL(referer).origin, host, allowedOrigins);
    } catch {
      return false;
    }
  }

  return false;
}

function originMatchesHost(originValue: string, host: string, allowedOrigins: string[]): boolean {
  try {
    const parsed = new URL(originValue);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    if (parsed.host.toLowerCase() === host) {
      return true;
    }
    const normalized = parsed.origin;
    return allowedOrigins.some((allowed) => {
      try {
        return new URL(allowed).origin === normalized;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

/**
 * Build the Content-Security-Policy value for Next.js 16 + Tailwind 4 +
 * Razorpay Checkout.js + Supabase + allow-listed images + Google icon font +
 * Vercel Analytics / Speed Insights.
 *
 * Uses 'unsafe-inline' for script/style so App Router hydration and Tailwind
 * inline styles keep working. Enforceable (not Report-Only) for 3G.1.
 */
export function buildContentSecurityPolicy(options: BuildSecurityHeadersOptions = {}): string {
  const imageHosts = options.imageHosts?.length
    ? options.imageHosts
    : imageHostsFromEnv();
  const imgHosts = imageHosts.map((host) => `https://${host}`).join(" ");

  const directives = [
    "default-src 'self'",
    // Next hydration + Tailwind inline styles need unsafe-inline.
    "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://va.vercel-scripts.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    `img-src 'self' data: blob: ${imgHosts} https://*.supabase.co`,
    "font-src 'self' data: https://fonts.gstatic.com",
    [
      "connect-src 'self'",
      "https://*.supabase.co",
      "wss://*.supabase.co",
      "https://api.razorpay.com",
      "https://lumberjack.razorpay.com",
      "https://va.vercel-scripts.com",
      "https://vitals.vercel-insights.com",
    ].join(" "),
    "frame-src https://api.razorpay.com https://checkout.razorpay.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];

  if (options.includeHsts) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}

/**
 * Permissions-Policy: lock down sensitive features; keep Payment Request API
 * available for Razorpay Checkout on self + Razorpay hosts.
 */
export function buildPermissionsPolicy(): string {
  return [
    "camera=()",
    "microphone=()",
    "geolocation=()",
    "browsing-topics=()",
    "interest-cohort=()",
    "payment=(self \"https://api.razorpay.com\" \"https://checkout.razorpay.com\")",
    "usb=()",
    "midi=()",
    "magnetometer=()",
    "gyroscope=()",
    "accelerometer=()",
    "display-capture=()",
  ].join(", ");
}

/**
 * Full security header list for next.config.ts `headers()`.
 * HSTS is omitted unless `includeHsts` is true (Vercel / production HTTPS).
 */
export function buildSecurityHeaders(
  options: BuildSecurityHeadersOptions = {},
): SecurityHeader[] {
  const includeHsts =
    options.includeHsts ??
    (process.env.VERCEL === "1" || process.env.NODE_ENV === "production");

  const csp = buildContentSecurityPolicy({
    ...options,
    includeHsts,
  });
  const cspKey = options.reportOnly
    ? "Content-Security-Policy-Report-Only"
    : "Content-Security-Policy";

  const headers: SecurityHeader[] = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: buildPermissionsPolicy() },
    { key: "X-Frame-Options", value: "DENY" },
    { key: cspKey, value: csp },
  ];

  if (includeHsts) {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains",
    });
  }

  return headers;
}

/**
 * next.config.ts header route entry: apply to every path (Vercel Hobby safe).
 */
export function securityHeadersConfig(
  options: BuildSecurityHeadersOptions = {},
): Array<{ source: string; headers: SecurityHeader[] }> {
  return [
    {
      source: "/(.*)",
      headers: buildSecurityHeaders(options),
    },
  ];
}
