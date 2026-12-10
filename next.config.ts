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
  // NOTE (session 12): the experimental turbopackMemoryLimit was REMOVED —
  // it aborted the dev worker mid-compile (requests reset at ~29s) whenever
  // a cold compile crossed 1536MB, which prevented the persistent cache from
  // ever flushing (the next request then restarted the whole compile → OOM
  // loop). A single cold compile peaks ~2.3GB and fits the 4GB sandbox;
  // once flushed to .next/dev/cache, subsequent boots are warm (82ms /).
};

export default nextConfig;
