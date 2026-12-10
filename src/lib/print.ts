"use client";

/**
 * Print helper — per-feature @page orientation + body scoping class.
 * The AR cards need A4 landscape, the portfolio/emergency sheet A4 portrait;
 * @page cannot be scoped by CSS class, so we inject it just-in-time.
 *
 * The print scope is ALSO mirrored into the URL hash (#print-portfolio etc.)
 * and applied on page load by page.tsx — this makes the print state survive
 * any renderer that re-navigates (Playwright pdf, some mobile WebViews).
 */

export type PrintScope = "aytu-printing-ar" | "aytu-printing-portfolio" | "aytu-printing-emergency";

const SCOPES: PrintScope[] = ["aytu-printing-ar", "aytu-printing-portfolio", "aytu-printing-emergency"];
const HASH_OF: Record<PrintScope, string> = {
  "aytu-printing-ar": "#print-ar",
  "aytu-printing-portfolio": "#print-portfolio",
  "aytu-printing-emergency": "#print-emergency",
};

export function applyPrintScope(scope: PrintScope | null) {
  for (const s of SCOPES) document.body.classList.toggle(s, s === scope);
}

export function printPage(orientation: "portrait" | "landscape", scope?: PrintScope, margin = "0") {
  const styleId = "aytu-page-style";
  document.getElementById(styleId)?.remove();
  const style = document.createElement("style");
  style.id = styleId;
  style.textContent = `@page { size: A4 ${orientation}; margin: ${margin}; }`;
  document.head.appendChild(style);

  const cleanup = () => {
    applyPrintScope(null);
    if (window.location.hash.startsWith("#print-")) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    document.getElementById(styleId)?.remove();
    window.removeEventListener("afterprint", cleanup);
  };

  if (scope) {
    applyPrintScope(scope);
    // mirror into the hash so the scope survives renderer re-navigation
    try {
      history.replaceState(null, "", window.location.pathname + window.location.search + HASH_OF[scope]);
    } catch {
      // ignore
    }
  }
  window.addEventListener("afterprint", cleanup);

  // one frame for the browser to apply print CSS
  window.setTimeout(() => {
    window.print();
    // safety cleanup if afterprint never fires (cancelled preview)
    window.setTimeout(cleanup, 1500);
  }, 80);
}
