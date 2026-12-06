import path from "node:path";
import type { NextConfig } from "next";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : undefined;

const nextConfig: NextConfig = {
  // A stray package-lock.json in a parent folder confuses root detection.
  turbopack: { root: path.resolve(__dirname) },
  // Every page here is per-user (session cookies), so Cache Components buys
  // little and complicates auth. Pages render dynamically per request.
  experimental: {
    serverActions: {
      // Question images are uploaded through a Server Action. Vercel caps
      // request bodies at 4.5 MB.
      bodySizeLimit: "4mb",
    },
  },
  images: {
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
};

export default nextConfig;
