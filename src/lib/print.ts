"use client";

/**
 * Print helper — per-feature @page orientation + body scoping class.
 *
 * HOW PRINTING WORKS (bulletproof "print only this element"):
 *   1. preparePrint() CLONES the feature's print target (.aytu-portfolio-print,
 *      .aytu-emergency-print, .aytu-qr-print, AR .print-area) into a
 *      #aytu-print-clone container attached to <body>.
 *   2. The scope class on <body> hides the whole app root and shows only the
 *      clone (@media print) — hidden elements take no layout space, so the
 *      printout contains exactly the target and never trailing blank pages.
 *   3. The clone is display:none on screen, so keeping it around is harmless;
 *      cleanupPrint() removes it together with the class/@page style/hash.
 *
 * The scope is ALSO mirrored into the URL hash (#print-portfolio etc.) and
 * re-applied on page load by page.tsx — the print state survives any renderer
 * that re-navigates (Playwright pdf, some mobile WebViews).
 *
 * Triggers covered:
 *   - feature Print buttons  → printPage()  (prepare + window.print)
 *   - native Ctrl+P          → component beforeprint → preparePrint()
 *   - URL hash re-navigation → page.tsx hashchange → preparePrint()
 *
 * IMPORTANT (bugfix): cleanup must NOT fire while the print preview is still
 * open. Chrome's preview is live — JS timers keep running behind it, so an
 * aggressive safety timeout strips the scope mid-preview and the preview
 * re-renders the WHOLE page. Cleanup only runs on real "left print" signals:
 * afterprint + matchMedia('print') change→false (+ long 90s fallback).
 */

export type PrintScope =
  | "aytu-printing-ar"
  | "aytu-printing-portfolio"
  | "aytu-printing-emergency"
  | "aytu-printing-qrview";

const SCOPES: PrintScope[] = [
  "aytu-printing-ar",
  "aytu-printing-portfolio",
  "aytu-printing-emergency",
  "aytu-printing-qrview",
];

const HASH_OF: Record<PrintScope, string> = {
  "aytu-printing-ar": "#print-ar",
  "aytu-printing-portfolio": "#print-portfolio",
  "aytu-printing-emergency": "#print-emergency",
  "aytu-printing-qrview": "#print-qr",
};

/** the element that each scope prints (cloned to #aytu-print-clone) */
const SCOPE_TARGET: Record<PrintScope, string> = {
  "aytu-printing-ar": ".print-area",
  "aytu-printing-portfolio": ".aytu-portfolio-print",
  "aytu-printing-emergency": ".aytu-emergency-print",
  "aytu-printing-qrview": ".aytu-qr-print",
};

const CLONE_ID = "aytu-print-clone";
const STYLE_ID = "aytu-page-style";

export function applyPrintScope(scope: PrintScope | null) {
  for (const s of SCOPES) document.body.classList.toggle(s, s === scope);
}

/** @return the scope encoded in the current URL hash, if any */
export function printScopeFromHash(): PrintScope | null {
  if (typeof window === "undefined") return null;
  const h = window.location.hash;
  for (const s of SCOPES) if (h === HASH_OF[s]) return s;
  return null;
}

/**
 * Prepare the page for printing a scope: body class, @page style, hash mirror
 * and — crucially — the detached clone of the print target (so ONLY the
 * child's information prints, with no blank trailing pages).
 * Idempotent; safe to call from beforeprint (mutations apply to the preview).
 */
export function preparePrint(
  scope: PrintScope,
  orientation: "portrait" | "landscape" = "portrait",
  margin = "10mm"
) {
  applyPrintScope(scope);

  // @page orientation for this feature (injected just-in-time)
  document.getElementById(STYLE_ID)?.remove();
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `@page { size: A4 ${orientation}; margin: ${margin}; }`;
  document.head.appendChild(style);

  // mirror into the hash so the scope survives renderer re-navigation
  try {
    history.replaceState(null, "", window.location.pathname + window.location.search + HASH_OF[scope]);
  } catch {
    // ignore
  }

  // clone the print target to body level — REBUILD when the scope changes
  // (switching #print-portfolio → #print-emergency must not keep the old clone)
  let host = document.getElementById(CLONE_ID);
  if (host && host.dataset.scope !== scope) {
    host.remove();
    host = null; // stale clone detached — force rebuild below for the new scope
  }
  if (!host) {
    const target = document.querySelector(SCOPE_TARGET[scope]);
    if (target) {
      host = document.createElement("div");
      host.id = CLONE_ID;
      host.dataset.scope = scope;
      host.appendChild(target.cloneNode(true));
      document.body.appendChild(host);
    }
  }
}

/** @return true while a print preview / print job is active */
function isPrinting(): boolean {
  return typeof window.matchMedia === "function" ? window.matchMedia("print").matches : false;
}

/** Remove everything preparePrint created (class, @page style, hash, clone). */
export function cleanupPrint() {
  applyPrintScope(null);
  document.getElementById(CLONE_ID)?.remove();
  document.getElementById(STYLE_ID)?.remove();
  if (window.location.hash.startsWith("#print-")) {
    try {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    } catch {
      // ignore
    }
  }
}

export function printPage(orientation: "portrait" | "landscape", scope?: PrintScope, margin = "0") {
  if (scope) preparePrint(scope, orientation, margin);

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    cleanupPrint();
    window.removeEventListener("afterprint", cleanup);
    mq?.removeEventListener?.("change", onMq);
    window.clearTimeout(fallback);
  };

  // modern, reliable "left print" signal (Chrome/Edge/Firefox)
  const mq = typeof window.matchMedia === "function" ? window.matchMedia("print") : null;
  const onMq = (e: MediaQueryListEvent) => {
    if (!e.matches) cleanup();
  };

  window.addEventListener("afterprint", cleanup);
  mq?.addEventListener?.("change", onMq);
  // long fallback only: some embedded WebViews emit neither event; the clone
  // and class are invisible on screen, so a late cleanup is harmless while an
  // early one (the old 1.5s timer) broke the live print preview.
  const fallback = window.setTimeout(cleanup, 90_000);

  // one frame for the browser to apply print CSS
  window.setTimeout(() => {
    window.print();
  }, 80);
}
