import type { NextConfig } from "next";

function getImageRemotePatterns() {
  const patterns = [
    {
      protocol: "https" as const,
      hostname: "lh3.googleusercontent.com",
    },
    {
      protocol: "https" as const,
      hostname: "yagjnglohlhdazcabxvv.supabase.co",
      pathname: "/storage/v1/object/public/**",
    },
  ];

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (supabaseUrl) {
    try {
      const parsed = new URL(supabaseUrl);
      patterns.push({
        protocol: "https" as const,
        hostname: parsed.hostname,
      });
    } catch {
      // Invalid URL, skip
    }
  }

  return patterns;
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: getImageRemotePatterns(),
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
