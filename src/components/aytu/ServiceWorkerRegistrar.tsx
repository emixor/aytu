"use client";

import { useEffect, useState } from "react";

/**
 * Registers the AYTU+ service worker (offline support) and exposes the
 * online/offline state. Rendered once from the root layout.
 */
export function ServiceWorkerRegistrar() {
  const [offline, setOffline] = useState(false);
  const [ready, setReady] = useState(false);
  // mount-gated: server and first client render both produce null (prevents
  // hydration mismatches — the badge only appears after mount)
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // deferred mount (lint-safe): server and first client render both null
    const m = setTimeout(() => setMounted(true), 0);
    if (typeof window === "undefined") return m;
    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    // defer the initial state read to avoid a synchronous setState in the effect
    const init = () => setOffline(!navigator.onLine);
    const t = setTimeout(init, 0);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then(() => setReady(true))
        .catch(() => setReady(false));
    }
    return () => {
      clearTimeout(m);
      clearTimeout(t);
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  if (!mounted) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-2 left-2 z-40 flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium shadow-sm transition-opacity"
      style={{
        background: offline ? "var(--destructive)" : "var(--background)",
        color: offline ? "var(--destructive-foreground)" : "var(--muted-foreground)",
        borderColor: offline ? "transparent" : "var(--border)",
        opacity: offline || ready ? 1 : 0,
        pointerEvents: "none",
      }}
    >
      <span aria-hidden="true">{offline ? "⚡" : "✓"}</span>
      <span className="sr-only">{offline ? "Оффлайн режим" : "Автономды режим дайын"}</span>
      {offline ? "Оффлайн" : ready ? "Offline-ready" : ""}
    </div>
  );
}
