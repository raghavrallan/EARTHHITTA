import type { NextConfig } from "next";
import { imageHostsFromEnv, securityHeadersConfig } from "./lib/security-headers";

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

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: getImageRemotePatterns(),
  },
  async headers() {
    return securityHeadersConfig({
      imageHosts: imageHostsFromEnv(),
    });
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
