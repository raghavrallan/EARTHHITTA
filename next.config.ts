import type { NextConfig } from "next";
import { nextImageOptimizationConfig } from "./lib/cwv-config";
import { imageHostsFromEnv, securityHeadersConfig } from "./lib/security-headers";
import { vercelAppHostRedirects } from "./lib/vercel-host-redirect";

function getImageRemotePatterns() {
  const patterns: Array<{
    protocol: "https";
    hostname: string;
    pathname?: string;
  }> = [
    {
      protocol: "https",
      hostname: "lh3.googleusercontent.com",
    },
  ];

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (supabaseUrl) {
    try {
      const parsed = new URL(supabaseUrl);
      // Add Supabase Storage host (derived from NEXT_PUBLIC_SUPABASE_URL)
      // Hostname only — no wildcard ** host; pathname scoped to public objects.
      patterns.push({
        protocol: "https",
        hostname: parsed.hostname,
        pathname: "/storage/v1/object/public/**",
      });
    } catch {
      // Invalid URL or not set at build time - add fallback for known project
      patterns.push({
        protocol: "https",
        hostname: "yagjnglohlhdazcabxvv.supabase.co",
        pathname: "/storage/v1/object/public/**",
      });
    }
  } else {
    // Fallback when NEXT_PUBLIC_SUPABASE_URL not set at build time
    patterns.push({
      protocol: "https",
      hostname: "yagjnglohlhdazcabxvv.supabase.co",
      pathname: "/storage/v1/object/public/**",
    });
  }

  return patterns;
}

const imageOptimization = nextImageOptimizationConfig();

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: getImageRemotePatterns(),
    formats: [...imageOptimization.formats],
    minimumCacheTTL: imageOptimization.minimumCacheTTL,
  },
  async headers() {
    return securityHeadersConfig({
      imageHosts: imageHostsFromEnv(),
    });
  },
  async redirects() {
    // Production-only *.vercel.app → www.earthhitta.com (308). Preview
    // VERCEL_ENV keeps Preview hosts usable. See lib/vercel-host-redirect.ts.
    return vercelAppHostRedirects();
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
