/* AYTU+ service worker — full offline support.
 *
 * Strategy:
 *  - app shell ('/' + PWA assets): precache on install
 *  - GET /api/tts?... : cache-first (immutable audio — works offline forever
 *    once a phrase was spoken/preloaded)
 *  - other GET /api/* : network-first, fall back to the last cached response
 *    (fresh data when online, last-known-good offline)
 *  - static assets (_next/static, /symbols, /icons): cache-first
 *  - navigations: network-first, fall back to the cached app shell
 */
const VERSION = "aytu-sw-v1";
const SHELL_CACHE = `${VERSION}-shell`;
const TTS_CACHE = `${VERSION}-tts`;
const DATA_CACHE = `${VERSION}-data`;
const STATIC_CACHE = `${VERSION}-static`;
const TTS_MAX_ENTRIES = 400;

const PRECACHE_URLS = [
  "/",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/logo.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.allSettled(PRECACHE_URLS.map((u) => cache.add(u)));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => !n.startsWith(VERSION)).map((n) => caches.delete(n)));
      await self.clients.claim();
    })()
  );
});

async function trimCache(name, maxEntries) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  if (keys.length > maxEntries) {
    // delete the oldest ~10% (Cache keys are usually insertion-ordered)
    const excess = keys.length - maxEntries;
    await Promise.all(keys.slice(0, excess).map((k) => cache.delete(k)));
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // ---- TTS audio: cache-first (immutable) ----
  if (url.pathname === "/api/tts") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(TTS_CACHE);
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res.ok) {
            await cache.put(req, res.clone());
            trimCache(TTS_CACHE, TTS_MAX_ENTRIES);
          }
          return res;
        } catch (e) {
          return new Response(JSON.stringify({ ok: false, error: "offline: audio not cached" }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          });
        }
      })()
    );
    return;
  }

  // ---- other API data: network-first with stale fallback ----
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(DATA_CACHE);
        try {
          const res = await fetch(req);
          if (res.ok && res.status === 200) await cache.put(req, res.clone());
          return res;
        } catch (e) {
          const hit = await cache.match(req);
          if (hit) return hit;
          return new Response(JSON.stringify({ ok: false, error: "offline" }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          });
        }
      })()
    );
    return;
  }

  // ---- static assets: cache-first ----
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/symbols/") ||
    url.pathname.startsWith("/icons/") ||
    /\.(?:png|svg|jpg|jpeg|webp|woff2?|css|js)$/.test(url.pathname)
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE);
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res.ok) await cache.put(req, res.clone());
          return res;
        } catch (e) {
          return new Response("", { status: 503 });
        }
      })()
    );
    return;
  }

  // ---- navigations: network-first, cached shell offline ----
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          const cache = await caches.open(SHELL_CACHE);
          if (res.ok) await cache.put("/", res.clone());
          return res;
        } catch (e) {
          const cache = await caches.open(SHELL_CACHE);
          const shell = (await cache.match("/")) || (await cache.match(req));
          if (shell) return shell;
          return new Response("AYTU+ offline — app shell not cached yet", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
      })()
    );
  }
});
