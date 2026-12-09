/**
 * AYTU voice-model mirror — a tiny Cloudflare Worker in front of the R2
 * bucket "aytu" (public read access, zero egress cost, no r2.dev needed).
 *
 *   GET /                              -> service info
 *   GET /kk/kk_KZ-issai-high.onnx      -> object (R2 layout, as in the manifest)
 *   GET /kk_KZ-issai-high.onnx         -> object (flat GH-release-style name too)
 *   GET /voices.json                   -> manifest copy
 *
 * Deploy (from deploy/r2-mirror):
 *   CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… npx wrangler deploy
 */

const DIRS = ["", "kk/", "ru/", "uz/", "custom/"];

const worker = {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET") return new Response("GET only", { status: 405, headers: cors });

    const url = new URL(request.url);
    let key = decodeURIComponent(url.pathname.replace(/^\/+/, ""));

    if (!key) {
      return Response.json(
        {
          ok: true,
          service: "aytu-r2-mirror",
          bucket: "aytu",
          note: "AYTU+ voice model mirror (R2). Path layout: kk/, ru/, uz/, plus flat names.",
        },
        { headers: cors }
      );
    }

    // try path-style first, then flat-name mapping (kk/, ru/, uz/, custom/)
    let obj = null;
    for (const dir of DIRS) {
      const candidate = dir + key;
      obj = await env.AYTU.get(candidate);
      if (obj) break;
    }
    if (!obj) return new Response("not found", { status: 404, headers: cors });

    const type = key.endsWith(".json")
      ? "application/json"
      : key.endsWith(".txt")
        ? "text/plain; charset=utf-8"
        : "application/octet-stream";
    return new Response(obj.body, {
      headers: {
        "Content-Type": type,
        "Content-Length": String(obj.size),
        "Cache-Control": "public, max-age=3600",
        ETag: obj.etag,
        ...cors,
      },
    });
  },
};

export default worker;
