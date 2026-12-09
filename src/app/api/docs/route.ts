import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/docs — interactive public API documentation (Swagger UI).
 * Loads swagger-ui-dist from CDN and renders the spec served at /api/openapi.
 * Works on every deployment (Vercel, Render, Fly.io, self-host).
 */
export async function GET() {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>AYTU+ API — Docs</title>
<link rel="icon" href="/favicon.ico" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui.css" />
<style>
  html { box-sizing: border-box; overflow: -moz-scrollbars-vertical; overflow-y: scroll; }
  *, *:before, *:after { box-sizing: inherit; }
  body { margin: 0; background: #fafaf9; }
  .topbar { display: none; }
  #aytu-header { font-family: ui-sans-serif, system-ui, sans-serif; background: #1c1917; color: #fff; padding: 14px 20px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; }
  #aytu-header h1 { font-size: 17px; font-weight: 800; margin: 0; letter-spacing: -0.01em; }
  #aytu-header .hl { color: #10b981; }
  #aytu-header nav { margin-left: auto; display: flex; gap: 14px; font-size: 12.5px; font-weight: 600; }
  #aytu-header a { color: #d6d3d1; text-decoration: none; }
  #aytu-header a:hover { color: #10b981; }
  #swagger { max-width: 1280px; margin: 0 auto; padding: 0 12px 48px; }
  #fallback { display: none; font-family: ui-monospace, monospace; padding: 16px; color: #555; }
</style>
</head>
<body>
<header id="aytu-header">
  <h1>AYTU<span class="hl">+</span> · Public API</h1>
  <span style="font-size:12px;color:#a8a29e">Kazakh · Russian · Uzbek speech for every child</span>
  <nav>
    <a href="/" rel="noopener">App</a>
    <a href="/api/openapi" rel="noopener">openapi.json</a>
    <a href="https://github.com/emixor/aytu" target="_blank" rel="noopener">GitHub</a>
  </nav>
</header>
<div id="swagger"></div>
<noscript><div id="fallback">Enable JavaScript to view the interactive docs, or fetch the raw spec at <a href="/api/openapi">/api/openapi</a>.</div></noscript>
<script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui-bundle.js" crossorigin></script>
<script>
  (function () {
    if (!window.SwaggerUIBundle) { document.getElementById('fallback').style.display = 'block'; return; }
    window.SwaggerUIBundle({
      url: '/api/openapi',
      dom_id: '#swagger',
      deepLinking: true,
      docExpansion: 'list',
      defaultModelsExpandDepth: 0,
      tryItOutEnabled: true,
      persistAuthorization: false,
    });
  })();
</script>
</body>
</html>`;
  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
