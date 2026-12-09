import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Ship the SQLite db file into the serverless bundle (Vercel /tmp bootstrap)
  outputFileTracingIncludes: {
    "/**": ["./db/**"],
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // Keep Turbopack's in-memory caches bounded in constrained environments
  // (4GB sandbox) — trims caches instead of growing until OOM.
  experimental: {
    turbopackMemoryLimit: 1536,
  },
};

export default nextConfig;
