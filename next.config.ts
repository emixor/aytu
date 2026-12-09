import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Ship the SQLite db file + the voice manifest + the wasm runtime into the
  // server bundle (Vercel /tmp bootstrap, node TTS engine)
  outputFileTracingIncludes: {
    "/**": ["./db/**"],
    "/api/tts": ["./mini-services/aytu-tts/voices.json", "./node_modules/onnxruntime-web/**"],
    "/api/voices": ["./mini-services/aytu-tts/voices.json", "./node_modules/onnxruntime-web/**"],
  },
  // wasm/native packages must NOT be bundled — resolve from node_modules at
  // runtime (otherwise Turbopack/webpack break the ort loader paths)
  serverExternalPackages: ["onnxruntime-web", "onnxruntime-node"],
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
